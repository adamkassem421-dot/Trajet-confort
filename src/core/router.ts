/**
 * Route search: Dijkstra on the walking network with the profile's cost model,
 * genuinely distinct alternatives and a detour limit.
 */
import { CostModel, type CostInputs, type EdgeEval } from './cost';
import { edgeId, type Graph } from './graph';
import type { LonLat } from './geo';
import { haversine } from './geo';
import { headlineUp } from './summary';

export type RouteRole = 'best' | 'fastest' | 'alternative';

/**
 * The gentlest route: each metre climbed costs 12 s of walking (twice Naismith's 1 h per 600 m),
 * multiplied by 1 + (grade / 5 %)², so a 10 % street costs five times a flat-equivalent climb and a
 * 15 % street ten times. Model choice, in the Excel « Paramètres et méthodes ».
 */
export const GENTLE_SECONDS_PER_METRE = 12;
export const GENTLE_REFERENCE_GRADE = 0.05;
/** It is offered when its steepest piece of 20 m or more is at least 2 points less steep than every proposed route's, for at most 15 % more climb. */
export const GENTLE_MIN_GRADE_GAIN = 0.02;
export const GENTLE_MIN_PIECE_M = 20;
/** For a strong effort need, the gentle route may exceed the detour limit by up to 2 minutes. */
export const GENTLE_EXTRA_SECONDS = 120;

export interface RawRoute {
  role: RouteRole;
  /** signed edge ids in travel order */
  edges: number[];
  time: number;
  cost: number;
  length: number;
  flags: number;
  /** true when hard constraints force a longer detour than the profile's limit, compared with an unconstrained walk */
  overDetourLimit: boolean;
}

export interface RouteRequest {
  from: LonLat;
  to: LonLat;
}

export type RouteOutcome =
  | {
      ok: true;
      routes: RawRoute[];
      fromNode: number;
      toNode: number;
      snapFrom: number;
      snapTo: number;
      referenceTime: number;
      single?: string;
      /** the start or end was moved off the nearest node because that node is unusable for this profile */
      moved?: { from: boolean; to: boolean };
    }
  | { ok: false; reason: 'outside' | 'same-place' | 'no-route'; message: string };

class MinHeap {
  private keys: number[] = [];
  private vals: number[] = [];
  get size() {
    return this.keys.length;
  }
  push(k: number, v: number) {
    const keys = this.keys;
    const vals = this.vals;
    let i = keys.length;
    keys.push(k);
    vals.push(v);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (keys[p]! <= k) break;
      keys[i] = keys[p]!;
      vals[i] = vals[p]!;
      i = p;
    }
    keys[i] = k;
    vals[i] = v;
  }
  pop(): [number, number] {
    const keys = this.keys;
    const vals = this.vals;
    const top: [number, number] = [keys[0]!, vals[0]!];
    const lk = keys.pop()!;
    const lv = vals.pop()!;
    if (keys.length > 0) {
      let i = 0;
      const n = keys.length;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        let mk = lk;
        if (l < n && keys[l]! < mk) {
          m = l;
          mk = keys[l]!;
        }
        if (r < n && keys[r]! < mk) {
          m = r;
        }
        if (m === i) break;
        keys[i] = keys[m]!;
        vals[i] = vals[m]!;
        i = m;
      }
      keys[i] = lk;
      vals[i] = lv;
    }
    return top;
  }
}

type Evaluator = (e: number, fwd: boolean) => EdgeEval;

function dijkstra(g: Graph, from: number, to: number, evalEdge: Evaluator, extraPenalty?: Map<number, number>) {
  const dist = new Float64Array(g.nodeCount).fill(Infinity);
  const via = new Int32Array(g.nodeCount).fill(0x7fffffff);
  dist[from] = 0;
  const heap = new MinHeap();
  heap.push(0, from);
  while (heap.size) {
    const [d, n] = heap.pop();
    if (d > dist[n]!) continue;
    if (n === to) break;
    for (let k = g.adjStart[n]!; k < g.adjStart[n + 1]!; k++) {
      const signed = g.adjEdge[k]!;
      const ev = evalEdge(edgeId(signed), signed >= 0);
      if (ev.forbidden) continue;
      const pen = extraPenalty?.get(edgeId(signed)) ?? 1;
      const nd = d + ev.cost * pen;
      const m = g.edgeTo(signed);
      if (nd < dist[m]!) {
        dist[m] = nd;
        via[m] = signed;
        heap.push(nd, m);
      }
    }
  }
  if (!Number.isFinite(dist[to]!)) return null;
  const edges: number[] = [];
  let n = to;
  while (n !== from) {
    const signed = via[n]!;
    edges.push(signed);
    n = g.edgeFrom(signed);
  }
  return edges.reverse();
}

function measure(g: Graph, edges: number[], evalEdge: Evaluator) {
  let time = 0;
  let cost = 0;
  let length = 0;
  let flags = 0;
  for (const s of edges) {
    const e = edgeId(s);
    const ev = evalEdge(e, s >= 0);
    time += ev.time;
    cost += ev.cost;
    flags |= ev.flags;
    length += g.net.edges.length[e]! / 10;
  }
  return { time, cost, length, flags };
}

/** Share of route a's length that is also in route b. */
export function overlap(g: Graph, a: number[], b: number[]): number {
  const setB = new Set(b.map(edgeId));
  let shared = 0;
  let total = 0;
  for (const s of a) {
    const l = g.net.edges.length[edgeId(s)]!;
    total += l;
    if (setB.has(edgeId(s))) shared += l;
  }
  return total ? shared / total : 1;
}

export const MAX_OVERLAP = 0.7;

/** Furthest an endpoint is moved off an unusable node inside an area that is an island for the profile. */
export const ISLAND_MOVE = 60;

/** Fewer usable nodes than this around a point means it sits in an isolated pocket. */
export const POCKET_SIZE = 30;

/** True when `node` reaches fewer than POCKET_SIZE nodes without breaking a hard constraint. */
export function isPocket(g: Graph, node: number, evalEdge: Evaluator): boolean {
  const seen = new Set([node]);
  const stack = [node];
  while (stack.length) {
    const n = stack.pop()!;
    for (let k = g.adjStart[n]!; k < g.adjStart[n + 1]!; k++) {
      const s = g.adjEdge[k]!;
      const t = g.edgeTo(s);
      if (seen.has(t) || evalEdge(edgeId(s), s >= 0).forbidden) continue;
      seen.add(t);
      if (seen.size >= POCKET_SIZE) return false;
      stack.push(t);
    }
  }
  return true;
}

export function findRoutes(g: Graph, req: RouteRequest, inputs: CostInputs): RouteOutcome {
  let fromNode = g.nearestNode(req.from);
  let toNode = g.nearestNode(req.to);
  if (fromNode < 0 || toNode < 0)
    return { ok: false, reason: 'outside', message: 'Ce point est en dehors de la zone couverte (Lyon et Villeurbanne pour l’instant).' };
  if (fromNode === toNode || haversine(req.from, req.to) < 15)
    return { ok: false, reason: 'same-place', message: 'Le départ et l’arrivée sont au même endroit.' };

  const model = new CostModel(g, inputs);
  const cache = new Map<number, EdgeEval>();
  const preferenceEval = (scale: number): Evaluator => {
    if (scale === 1) {
      return (e, fwd) => {
        const key = fwd ? e : ~e;
        let v = cache.get(key);
        if (!v) {
          v = model.evaluate(e, fwd, 1);
          cache.set(key, v);
        }
        return v;
      };
    }
    return (e, fwd) => model.evaluate(e, fwd, scale);
  };
  // the fastest route never breaks a hard constraint, but ignores penalties and preferences
  const fastestEval: Evaluator = (e, fwd) => {
    const ev = model.evaluate(e, fwd, 0);
    return ev.forbidden ? ev : { ...ev, cost: ev.time };
  };

  let fastestEdges = dijkstra(g, fromNode, toNode, fastestEval);
  const nearFrom = fromNode;
  const nearTo = toNode;
  if (!fastestEdges && (isPocket(g, fromNode, fastestEval) || isPocket(g, toNode, fastestEval))) {
    // The nearest node is cut off for this profile (an estimated-steep path in the middle of a
    // square, say): move the point to another node close by that opens onto the wider network.
    // Never used when the network around is large, so an obstacle is never jumped over.
    // Second pass (RTE-003): a whole area may be an island for this profile, such as the
    // Fourvière plateau for a wheelchair, reached by funicular; inside it, any usable node
    // close by is accepted, and the move is always said.
    // An endpoint is moved in that pass only off a node with no usable section at all, and by
    // ISLAND_MOVE metres at most from the requested point, so no flight of steps is jumped.
    const isolated = (n: number) => {
      for (let k = g.adjStart[n]!; k < g.adjStart[n + 1]!; k++) {
        const s = g.adjEdge[k]!;
        if (!fastestEval(edgeId(s), s >= 0).forbidden || !fastestEval(edgeId(s), s < 0).forbidden) return false;
      }
      return true;
    };
    const islandOk = (n: number, near: number, p: LonLat) => n === near || (isolated(near) && haversine(p, g.nodeLonLat(n)) <= ISLAND_MOVE);
    for (const allowPocket of [false, true]) {
      for (const [a, b] of g.snapPairs(req.from, req.to)) {
        if (a === fromNode && b === toNode) continue;
        if (!allowPocket && (isPocket(g, a, fastestEval) || isPocket(g, b, fastestEval))) continue;
        if (allowPocket && !(islandOk(a, nearFrom, req.from) && islandOk(b, nearTo, req.to))) continue;
        fastestEdges = dijkstra(g, a, b, fastestEval);
        if (fastestEdges) {
          fromNode = a;
          toNode = b;
          break;
        }
      }
      if (fastestEdges) break;
    }
  }
  if (!fastestEdges) {
    // RTE-004: say when works closed to pedestrians are what leaves no way through
    const ignoringClosures: Evaluator = (e, fwd) => {
      const ev = fastestEval(e, fwd);
      return ev.closedBy ? { ...ev, forbidden: false, cost: ev.time } : ev;
    };
    const through = dijkstra(g, fromNode, toNode, ignoringClosures);
    const closed = through ? [...new Set(through.map((s) => fastestEval(edgeId(s), s >= 0).closedBy).filter((n): n is string => !!n))] : [];
    return {
      ok: false,
      reason: 'no-route',
      message: closed.length
        ? `Aucun trajet à pied possible pour l’instant : le seul passage compatible avec vos contraintes traverse un chantier fermé aux piétons (${closed.slice(0, 2).join(', ')}). Essayez un autre point de départ ou d’arrivée, ou revenez après les travaux.`
        : 'Aucun trajet à pied ne respecte vos contraintes obligatoires entre ces deux points.',
    };
  }
  const fullEval = preferenceEval(1);
  const fastest = measure(g, fastestEdges, fullEval);
  const fastestTime = measure(g, fastestEdges, fastestEval).time;
  // The detour limit is measured from the quickest route that also honours the "à vérifier"
  // penalties of hard constraints: avoiding possible stairs may justify a longer detour, a nicer street may not.
  const hardEval: Evaluator = (e, fwd) => model.evaluate(e, fwd, 0);
  const hardEdges = dijkstra(g, fromNode, toNode, hardEval) ?? fastestEdges;
  const hardTime = measure(g, hardEdges, hardEval).time;
  const { maxRatio, maxExtraMinutes } = inputs.profile.detour;
  const limit = Math.max(hardTime, Math.min(fastestTime * maxRatio, fastestTime + maxExtraMinutes * 60));

  // best route: full preferences, shrunk until it fits the detour limit
  let bestEdges: number[] | null = null;
  for (const scale of [1, 0.5, 0.25, 0.1]) {
    const ev = preferenceEval(scale);
    const edges = dijkstra(g, fromNode, toNode, ev);
    if (!edges) continue;
    if (measure(g, edges, fullEval).time <= limit) {
      bestEdges = edges;
      break;
    }
  }
  if (!bestEdges) bestEdges = hardEdges;
  const best = measure(g, bestEdges, fullEval);

  const routes: RawRoute[] = [{ role: 'best', edges: bestEdges, ...best, overDetourLimit: false }];
  // RTE-002: two proposed routes never share MAX_OVERLAP or more of their length, even when the
  // fastest one saves time; that saving is said instead, so nothing is hidden
  const fastestShared = Math.max(overlap(g, fastestEdges, bestEdges), overlap(g, bestEdges, fastestEdges));
  if (fastestShared < MAX_OVERLAP) routes.push({ role: 'fastest', edges: fastestEdges, ...fastest, overDetourLimit: false });
  const fasterTwin = fastestShared >= MAX_OVERLAP && fastest.time < best.time - 60 ? Math.round((best.time - fastest.time) / 60) : 0;

  // alternative: penalise what is already used and search again
  const penalty = new Map<number, number>();
  for (const r of routes) for (const s of r.edges) penalty.set(edgeId(s), 1.8);
  const altEdges = dijkstra(g, fromNode, toNode, fullEval, penalty);
  if (altEdges) {
    const alt = measure(g, altEdges, fullEval);
    const distinct = routes.every((r) => Math.max(overlap(g, altEdges, r.edges), overlap(g, r.edges, altEdges)) < MAX_OVERLAP);
    if (distinct && alt.time <= limit && routes.length < 3) routes.push({ role: 'alternative', edges: altEdges, ...alt, overDetourLimit: false });
  }

  // the gentlest way is always among the choices when its steepest street is clearly less steep
  // (Adam, 24/12: « moins fatigant ». A parent with a stroller must not lose the gentle route
  // to a shadier or quicker one; on a hill the total climb hardly changes, the steepness does)
  if (inputs.profile.criteria.effort > 0) {
    const climbOf = (e: number, fwd: boolean) => (fwd ? g.net.edges.climbAB[e]! : g.net.edges.climbBA[e]!) / 10;
    // steepness of a street: its average grade, or its steepest stretch when that is known and
    // steeper (what the route card shows as « pente max »; auditeur routage, RTE-013)
    const gradeOf = (e: number, fwd: boolean) =>
      Math.max(climbOf(e, fwd) / Math.max(g.net.edges.length[e]! / 10, 1), (headlineUp(g.net, e, fwd)?.grade ?? 0) / 100);
    const steepest = (edges: number[]) =>
      edges.reduce((m, s) => (g.net.edges.length[edgeId(s)]! / 10 >= GENTLE_MIN_PIECE_M ? Math.max(m, gradeOf(edgeId(s), s >= 0)) : m), 0);
    const totalClimb = (edges: number[]) => edges.reduce((sum, s) => sum + climbOf(edgeId(s), s >= 0), 0);
    const gentleEval: Evaluator = (e, fwd) => {
      const ev = model.evaluate(e, fwd, 0);
      const grade = gradeOf(e, fwd);
      return { ...ev, cost: ev.cost + climbOf(e, fwd) * GENTLE_SECONDS_PER_METRE * (1 + (grade / GENTLE_REFERENCE_GRADE) ** 2) };
    };
    const gentleEdges = dijkstra(g, fromNode, toNode, gentleEval);
    if (gentleEdges) {
      const gentle = measure(g, gentleEdges, fullEval);
      const gentleMax = steepest(gentleEdges);
      const gentlerThanAll = routes.every((r) => steepest(r.edges) - gentleMax >= GENTLE_MIN_GRADE_GAIN && totalClimb(gentleEdges) <= totalClimb(r.edges) * 1.15 + 5);
      // a gentler near-copy of a proposed route takes its place: of two almost identical ways, the
      // gentler one is shown; it replaces the best route only for people who chose effort as a
      // strong need (stroller, low endurance, reduced mobility)
      const twins = routes.map((r, i) => (Math.max(overlap(g, gentleEdges, r.edges), overlap(g, r.edges, gentleEdges)) >= MAX_OVERLAP ? i : -1)).filter((i) => i >= 0);
      const strong = inputs.profile.criteria.effort >= 2;
      if (gentlerThanAll && gentle.time <= limit + (strong ? GENTLE_EXTRA_SECONDS : 0)) {
        const twin = twins.find((i) => routes[i]!.role !== 'best') ?? (strong ? twins[0] : undefined);
        // a slower gentle route never keeps the « fastest » label it replaces
        if (twin !== undefined) routes[twin] = { role: routes[twin]!.role === 'fastest' ? 'alternative' : routes[twin]!.role, edges: gentleEdges, ...gentle, overDetourLimit: false };
        else if (!twins.length) {
          const entry: RawRoute = { role: 'alternative', edges: gentleEdges, ...gentle, overDetourLimit: false };
          const slot = routes.findIndex((r) => r.role === 'alternative');
          if (routes.length < 3) routes.push(entry);
          else if (slot >= 0) routes[slot] = entry;
        }
      }
    }
  }

  // reference: the plain fastest walk with no constraint at all, to say what the constraints cost
  const free: Evaluator = (e, fwd) => {
    const t = model.evaluate(e, fwd, 0).time;
    return { forbidden: false, time: t, cost: t, flags: 0 };
  };
  const freeEdges = dijkstra(g, fromNode, toNode, free);
  const referenceTime = Math.min(fastestTime, freeEdges ? measure(g, freeEdges, free).time : fastestTime);
  // said only when the constraints themselves force it: a gentler or busier way chosen by
  // preference is not « imposed by your constraints » (auditeur routage, iteration-011)
  const referenceCap = Math.min(referenceTime * maxRatio, referenceTime + maxExtraMinutes * 60);
  for (const r of routes) r.overDetourLimit = r.time > referenceCap && hardTime > referenceCap;

  const snapFrom = haversine(req.from, g.nodeLonLat(fromNode));
  const snapTo = haversine(req.to, g.nodeLonLat(toNode));
  let single: string | undefined;
  if (routes.length === 1)
    single = fasterTwin
      ? `Un seul trajet proposé : une variante fait gagner ${fasterTwin} min, mais elle suit presque le même chemin (plus de ${Math.round(MAX_OVERLAP * 100)} % en commun) en passant par des rues moins adaptées à vos réglages.`
      : `Un seul trajet proposé : aucun autre chemin assez différent (moins de ${Math.round(MAX_OVERLAP * 100)} % en commun) ne reste dans la limite de détour.`;
  const moved = fromNode !== nearFrom || toNode !== nearTo ? { from: fromNode !== nearFrom, to: toNode !== nearTo } : undefined;
  return { ok: true, routes, fromNode, toNode, snapFrom, snapTo, referenceTime, ...(single ? { single } : {}), ...(moved ? { moved } : {}) };
}
