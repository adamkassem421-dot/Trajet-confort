/// <reference lib="webworker" />
import { Graph } from '../core/graph';
import type { NetworkFile, WorksFile } from '../core/network';
import { findRoutes } from '../core/router';
import { compareRoutes, explainDifference, summarize } from '../core/summary';
import { findTransit } from '../core/transit';
import type { ActiveReport, CostInputs } from '../core/cost';
import { parisParts } from '../core/time';
import type { InitAnswer, RouteAnswer, RouteQuery, TransitView, WorkerRequest, WorkerResponse } from './messages';

let graph: Graph | null = null;
let works: WorksFile | null = null;

function activeWorks(when: Date) {
  const day = parisParts(when).date; // works dates are local (Europe/Paris) days
  return (works?.works ?? []).filter((w) => (!w.start || w.start <= day) && (!w.end || w.end >= day));
}

function inputsFor(q: RouteQuery): CostInputs {
  const when = new Date(q.when);
  return {
    profile: q.profile,
    context: q.context,
    conditions: { when, night: q.night, weather: q.weather },
    works: activeWorks(when),
    reports: q.reports.map(resnap).filter((r) => r.edge >= 0),
  };
}

function resnap(r: ActiveReport): ActiveReport {
  if (!graph || !r.at) return r;
  const edge = graph.nearestEdge(r.at, 25);
  return { ...r, edge };
}

function transitView(g: Graph, q: RouteQuery): TransitView | null {
  const option = findTransit(g, q.from, q.to, inputsFor(q));
  if (!option) return null;
  const line = (edges: number[]) => edges.flatMap((s, i) => (i === 0 ? g.edgeGeometry(s) : g.edgeGeometry(s).slice(1)));
  return { option, walkTo: line(option.walkToStop), walkFrom: line(option.walkFromStop) };
}

async function handle(req: WorkerRequest): Promise<unknown> {
  switch (req.type) {
    case 'init': {
      const [net, w] = await Promise.all([
        fetch(req.networkUrl).then((r) => {
          if (!r.ok) throw new Error(`Réseau indisponible (${r.status})`);
          return r.json() as Promise<NetworkFile>;
        }),
        fetch(req.worksUrl).then((r) => (r.ok ? (r.json() as Promise<WorksFile>) : { builtAt: '', works: [] })),
      ]);
      graph = new Graph(net);
      works = w;
      const answer: InitAnswer = {
        area: net.area,
        sources: net.sources,
        builtAt: net.builtAt,
        worksBuiltAt: w.builtAt,
        pois: net.pois,
        works: w.works,
        edges: graph.edgeCount,
      };
      return answer;
    }
    case 'route': {
      if (!graph) throw new Error('Réseau non chargé');
      const q = req.query;
      const inputs = inputsFor(q);
      const out = findRoutes(graph, { from: q.from, to: q.to }, inputs);
      if (!out.ok) {
        const answer: RouteAnswer = { ok: false, reason: out.reason, message: out.message, transit: out.reason === 'no-route' ? transitView(graph, q) : null };
        return answer;
      }
      const g = graph;
      const routes = compareRoutes(out.routes.map((r, i) => summarize(g, r, inputs, i)));
      const fastest = routes.find((r) => r.role === 'fastest');
      const best = routes[0]!;
      const reasons = routes.map((r) => (r === best ? (fastest ? explainDifference(best, fastest) : []) : explainDifference(r, best)));
      const answer: RouteAnswer = {
        ok: true,
        routes,
        reasons,
        referenceTime: out.referenceTime,
        snapFrom: out.snapFrom,
        snapTo: out.snapTo,
        activeWorks: inputs.works.length,
      };
      return answer;
    }
    case 'transit': {
      if (!graph) throw new Error('Réseau non chargé');
      return transitView(graph, req.query);
    }
    case 'nearest-edge': {
      if (!graph) throw new Error('Réseau non chargé');
      return graph.nearestEdge(req.point);
    }
  }
}

self.onmessage = async (ev: MessageEvent<WorkerRequest>) => {
  const req = ev.data;
  try {
    const result = await handle(req);
    (self as unknown as Worker).postMessage({ id: req.id, ok: true, result } satisfies WorkerResponse);
  } catch (err) {
    (self as unknown as Worker).postMessage({ id: req.id, ok: false, error: err instanceof Error ? err.message : String(err) } satisfies WorkerResponse);
  }
};
