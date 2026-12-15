/**
 * Simple public-transport fallback for when no walking route meets the hard constraints:
 * walk (with the same constraints) to an accessible TCL stop, ride one line, walk to the
 * destination. Ride times are estimates (straight-line distance × 1.3 at a typical line
 * speed, plus an average wait); the interface says so.
 */
import { CostModel, type CostInputs } from './cost';
import { edgeId, type Graph } from './graph';
import { haversine, type LonLat } from './geo';
import type { NetworkFile } from './network';

type Stop = NetworkFile['pois']['stops'][number];

export interface TransitOption {
  line: string;
  mode: 'métro' | 'funiculaire' | 'tramway' | 'bus';
  board: Stop;
  alight: Stop;
  walkToStop: number[]; // signed edges
  walkFromStop: number[];
  walkTime: number; // seconds, both walks
  rideTime: number; // seconds, estimated
  waitTime: number;
  total: number;
  boardWarnings: string[];
}

const METRO = new Set(['A', 'B', 'C', 'D']);
/** Night-only (Pleine Lune), school (Junior Direct, scolaires) and replacement lines are left out. */
const EXCLUDED_LINES = /^(PL|JD|S\d|BR)/;

export function lineMode(line: string): TransitOption['mode'] {
  if (METRO.has(line)) return 'métro';
  if (/^F\d$/.test(line)) return 'funiculaire';
  if (/^T\d/.test(line)) return 'tramway';
  return 'bus';
}

const SPEED: Record<TransitOption['mode'], number> = { métro: 28, funiculaire: 12, tramway: 18, bus: 13 }; // km/h incl. stops
const WAIT: Record<TransitOption['mode'], number> = { métro: 240, funiculaire: 300, tramway: 360, bus: 480 }; // seconds, half a typical headway

/** An accessible stop: step-free (pmr), and for underground modes a documented lift. */
export function isAccessibleStop(s: Stop, line: string): boolean {
  if (!s.pmr) return false;
  const mode = lineMode(line);
  if (mode === 'métro' || mode === 'funiculaire') return s.lift;
  return true;
}

/** Single-source search returning cost-to-node and the edge used to reach it. */
function reach(g: Graph, model: CostModel, source: number, maxCost: number) {
  const dist = new Float64Array(g.nodeCount).fill(Infinity);
  const time = new Float64Array(g.nodeCount).fill(Infinity);
  const via = new Int32Array(g.nodeCount).fill(0x7fffffff);
  dist[source] = 0;
  time[source] = 0;
  const heap = new BinaryHeap();
  heap.push(0, source);
  while (heap.size) {
    const [d, n] = heap.pop();
    if (d > dist[n]! || d > maxCost) continue;
    for (let k = g.adjStart[n]!; k < g.adjStart[n + 1]!; k++) {
      const s = g.adjEdge[k]!;
      const ev = model.evaluate(edgeId(s), s >= 0, 1);
      if (ev.forbidden) continue;
      const m = g.edgeTo(s);
      const nd = d + ev.cost;
      if (nd < dist[m]!) {
        dist[m] = nd;
        time[m] = time[n]! + ev.time;
        via[m] = s;
        heap.push(nd, m);
      }
    }
  }
  return { dist, time, via };
}

function path(g: Graph, via: Int32Array, source: number, target: number, reverse: boolean): number[] {
  const edges: number[] = [];
  let n = target;
  while (n !== source) {
    const s = via[n]!;
    if (s === 0x7fffffff) return [];
    edges.push(s);
    n = g.edgeFrom(s);
  }
  edges.reverse();
  // a search run from the destination gives edges pointing away from it: flip them for travel order
  return reverse ? edges.reverse().map((s) => ~s) : edges;
}

export function findTransit(g: Graph, from: LonLat, to: LonLat, inputs: CostInputs): TransitOption | null {
  const model = new CostModel(g, inputs);
  const fromNode = g.nearestNode(from);
  const toNode = g.nearestNode(to);
  if (fromNode < 0 || toNode < 0) return null;
  const MAX_WALK = 25 * 60 * 3; // generous cost bound (~25 min with penalties)
  const A = reach(g, model, fromNode, MAX_WALK);
  const B = reach(g, model, toNode, MAX_WALK);
  const stops = g.net.pois.stops;
  const stopNode = stops.map((s) => g.nearestNode([s.lon, s.lat], 80));

  let best: TransitOption | null = null;
  const byLine = new Map<string, number[]>();
  stops.forEach((s, i) => {
    for (const l of s.lines) {
      const list = byLine.get(l) ?? [];
      list.push(i);
      byLine.set(l, list);
    }
  });
  for (const [line, idxs] of byLine) {
    if (EXCLUDED_LINES.test(line)) continue;
    const mode = lineMode(line);
    const boards = idxs.filter((i) => isAccessibleStop(stops[i]!, line) && stopNode[i]! >= 0 && Number.isFinite(A.time[stopNode[i]!]!));
    const alights = idxs.filter((i) => isAccessibleStop(stops[i]!, line) && stopNode[i]! >= 0 && Number.isFinite(B.time[stopNode[i]!]!));
    for (const bi of boards)
      for (const ai of alights) {
        const b = stops[bi]!;
        const a = stops[ai]!;
        if (b.name === a.name) continue;
        const ride = ((haversine([b.lon, b.lat], [a.lon, a.lat]) * 1.3) / ((SPEED[mode] * 1000) / 3600));
        const walkTime = A.time[stopNode[bi]!]! + B.time[stopNode[ai]!]!;
        const total = walkTime + ride + WAIT[mode];
        if (!best || total < best.total) {
          best = {
            line,
            mode,
            board: b,
            alight: a,
            walkToStop: [],
            walkFromStop: [],
            walkTime,
            rideTime: ride,
            waitTime: WAIT[mode],
            total,
            boardWarnings: [],
          };
          (best as TransitOption & { _n: [number, number] })._n = [stopNode[bi]!, stopNode[ai]!];
        }
      }
  }
  if (!best) return null;
  const [nb, na] = (best as TransitOption & { _n: [number, number] })._n;
  best.walkToStop = path(g, A.via, fromNode, nb, false);
  best.walkFromStop = path(g, B.via, toNode, na, true);
  if (best.mode === 'métro' || best.mode === 'funiculaire')
    best.boardWarnings.push('Vérifiez que les ascenseurs des deux stations fonctionnent avant de partir (tcl.fr).');
  return best;
}

class BinaryHeap {
  private k: number[] = [];
  private v: number[] = [];
  get size() {
    return this.k.length;
  }
  push(key: number, val: number) {
    let i = this.k.length;
    this.k.push(key);
    this.v.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.k[p]! <= key) break;
      this.k[i] = this.k[p]!;
      this.v[i] = this.v[p]!;
      i = p;
    }
    this.k[i] = key;
    this.v[i] = val;
  }
  pop(): [number, number] {
    const top: [number, number] = [this.k[0]!, this.v[0]!];
    const lk = this.k.pop()!;
    const lv = this.v.pop()!;
    const n = this.k.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        let mk = lk;
        if (l < n && this.k[l]! < mk) {
          m = l;
          mk = this.k[l]!;
        }
        if (r < n && this.k[r]! < mk) m = r;
        if (m === i) break;
        this.k[i] = this.k[m]!;
        this.v[i] = this.v[m]!;
        i = m;
      }
      this.k[i] = lk;
      this.v[i] = lv;
    }
    return top;
  }
}
