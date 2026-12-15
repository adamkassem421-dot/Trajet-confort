/// <reference lib="webworker" />
import { Graph } from '../core/graph';
import type { NetworkFile, WorksFile } from '../core/network';
import { PlaceIndex } from '../core/search';
import { planTrip, type Conditions } from '../core/trip';
import { lightPhase } from '../services/daylight';
import { weatherAt } from '../services/weather';
import type { InitAnswer, WorkerRequest, WorkerResponse } from './messages';

let graph: Graph | null = null;
let works: WorksFile | null = null;
let places: PlaceIndex | null = null;

/** Real conditions: Open-Meteo forecast and SunCalc daylight. */
const live: Conditions = { weatherAt: (when) => weatherAt(when), light: (when) => lightPhase(when) };

function loaded(): Graph {
  if (!graph) throw new Error('Réseau non chargé');
  return graph;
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
      places = null;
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
    case 'plan':
      return planTrip({ graph: loaded(), works: works?.works ?? [] }, req.request, live);
    case 'nearest-edge':
      return loaded().nearestEdge(req.point);
    case 'search':
      places ??= new PlaceIndex(loaded());
      return places.search(req.text, req.limit);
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
