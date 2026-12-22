/**
 * Simple public-transport fallback for when no walking route meets the hard constraints:
 * walk (with the same constraints) to an accessible TCL stop, ride one line, walk to the
 * destination. Ride times are estimates (straight-line distance × 1.3 at a typical line
 * speed, plus an average wait); the interface says so.
 */
import { CostModel, type CostInputs } from './cost';
import { edgeId, SNAP_RADIUS, type Graph } from './graph';
import { haversine, type LonLat } from './geo';
import type { NetworkFile } from './network';

type Stop = NetworkFile['pois']['stops'][number];

export interface TransitLeg {
  line: string;
  mode: 'métro' | 'funiculaire' | 'tramway' | 'bus';
  board: Stop;
  alight: Stop;
  rideTime: number; // seconds, estimated
  waitTime: number;
}

export interface TransitOption {
  /** one or two rides; two means one change at an accessible stop */
  legs: TransitLeg[];
  walkToStop: number[]; // signed edges
  walkFromStop: number[];
  walkTime: number; // seconds, both walks (plus the change on foot, if any)
  total: number;
  boardWarnings: string[];
}

const METRO = new Set(['A', 'B', 'C', 'D']);
/** Night-only (Pleine Lune), school (Junior Direct, scolaires) and replacement lines are left out. */
const EXCLUDED_LINES = /^(PL|JD|S\d|BR)/;

export function lineMode(line: string): TransitLeg['mode'] {
  if (METRO.has(line)) return 'métro';
  if (/^F\d$/.test(line)) return 'funiculaire';
  if (/^T\d/.test(line)) return 'tramway';
  return 'bus';
}

const SPEED: Record<TransitLeg['mode'], number> = { métro: 28, funiculaire: 12, tramway: 18, bus: 13 }; // km/h incl. stops
const WAIT: Record<TransitLeg['mode'], number> = { métro: 240, funiculaire: 300, tramway: 360, bus: 480 }; // seconds, half a typical headway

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

/** Time to change lines at the same stop (lifts for underground modes), plus a comfort margin. */
const TRANSFER_TIME = 180;
/** A change is only proposed when it saves more than this over the best direct option. */
const TRANSFER_PENALTY = 300;
export const TRANSFER_RADIUS = 250; // m between two stops of the same name

function rideTime(a: Stop, b: Stop, mode: TransitLeg['mode']): number {
  return (haversine([a.lon, a.lat], [b.lon, b.lat]) * 1.3) / ((SPEED[mode] * 1000) / 3600);
}

interface Best {
  cost: number;
  legs: TransitLeg[];
  nodes: [number, number];
}

/** `allow` keeps only some lines (for example rail only), to offer a second, different option (RTE-006). */
export function findTransit(g: Graph, from: LonLat, to: LonLat, inputs: CostInputs, allow?: (line: string) => boolean): TransitOption | null {
  const model = new CostModel(g, inputs);
  const MAX_WALK = 25 * 60 * 3; // generous cost bound (~25 min with penalties)
  // like the walking search, skip a nearest node that is cut off for this profile
  // RTE-003: when every candidate is in a small area (the Fourvière plateau for a wheelchair,
  // reached by funicular), keep the one that reaches the most, not merely the nearest
  const start = (p: LonLat) => {
    let most: { node: number; r: ReturnType<typeof reach>; n: number } | null = null;
    for (const node of g.nearestNodes(p, 4, SNAP_RADIUS)) {
      const r = reach(g, model, node, MAX_WALK);
      let n = 0;
      for (const t of r.time) if (Number.isFinite(t) && ++n > 30) return { node, r };
      if (!most || n > most.n) most = { node, r, n };
    }
    return most;
  };
  const sa = start(from);
  const sb = start(to);
  if (!sa || !sb) return null;
  const { node: fromNode, r: A } = sa;
  const { node: toNode, r: B } = sb;
  const stops = g.net.pois.stops;
  const stopNode = stops.map((s) => g.nearestNode([s.lon, s.lat], 80));

  const byLine = new Map<string, number[]>();
  stops.forEach((s, i) => {
    for (const l of s.lines) {
      if (EXCLUDED_LINES.test(l) || (allow && !allow(l)) || !isAccessibleStop(s, l) || stopNode[i]! < 0) continue;
      const list = byLine.get(l) ?? [];
      list.push(i);
      byLine.set(l, list);
    }
  });

  // For each line: the cheapest way to be on board at each of its stops (from the origin),
  // and the cheapest way to reach the destination after leaving at each stop.
  type Reach = { cost: number; other: number };
  const onBoard = new Map<string, Map<number, Reach>>();
  const toDest = new Map<string, Map<number, Reach>>();
  for (const [line, idxs] of byLine) {
    const mode = lineMode(line);
    const boards = idxs.filter((i) => Number.isFinite(A.time[stopNode[i]!]!));
    const alights = idxs.filter((i) => Number.isFinite(B.time[stopNode[i]!]!));
    const ob = new Map<number, Reach>();
    const td = new Map<number, Reach>();
    for (const i of idxs) {
      for (const b of boards) {
        if (stops[b]!.name === stops[i]!.name) continue;
        const c = A.time[stopNode[b]!]! + WAIT[mode] + rideTime(stops[b]!, stops[i]!, mode);
        if (c < (ob.get(i)?.cost ?? Infinity)) ob.set(i, { cost: c, other: b });
      }
      for (const a of alights) {
        if (stops[a]!.name === stops[i]!.name) continue;
        const c = rideTime(stops[i]!, stops[a]!, mode) + B.time[stopNode[a]!]!;
        if (c < (td.get(i)?.cost ?? Infinity)) td.set(i, { cost: c, other: a });
      }
    }
    onBoard.set(line, ob);
    toDest.set(line, td);
  }

  const leg = (line: string, board: number, alight: number): TransitLeg => {
    const mode = lineMode(line);
    return { line, mode, board: stops[board]!, alight: stops[alight]!, rideTime: rideTime(stops[board]!, stops[alight]!, mode), waitTime: WAIT[mode] };
  };

  let best: Best | null = null;
  // direct: board somewhere, get off at a stop from which the destination is reachable
  for (const [line, ob] of onBoard) {
    for (const [alight, r] of ob) {
      if (!Number.isFinite(B.time[stopNode[alight]!]!)) continue;
      const cost = r.cost + B.time[stopNode[alight]!]!;
      if (!best || cost < best.cost) best = { cost, legs: [leg(line, r.other, alight)], nodes: [stopNode[r.other]!, stopNode[alight]!] };
    }
  }
  // one change: off line 1 at stop i, on line 2 at stop j of the same name nearby
  const byName = new Map<string, number[]>();
  stops.forEach((s, i) => byName.set(s.name, [...(byName.get(s.name) ?? []), i]));
  let change: Best | null = null;
  for (const [l1, ob] of onBoard) {
    for (const [i, r1] of ob) {
      for (const j of byName.get(stops[i]!.name) ?? []) {
        if (haversine([stops[i]!.lon, stops[i]!.lat], [stops[j]!.lon, stops[j]!.lat]) > TRANSFER_RADIUS) continue;
        for (const l2 of stops[j]!.lines) {
          if (l2 === l1 || (allow && !allow(l2))) continue;
          const r2 = toDest.get(l2)?.get(j);
          if (!r2) continue;
          const cost = r1.cost + TRANSFER_TIME + WAIT[lineMode(l2)] + r2.cost;
          if (!change || cost < change.cost) change = { cost, legs: [leg(l1, r1.other, i), leg(l2, j, r2.other)], nodes: [stopNode[r1.other]!, stopNode[r2.other]!] };
        }
      }
    }
  }
  if (change && (!best || change.cost + TRANSFER_PENALTY < best.cost)) best = change;
  if (!best) return null;
  const [nb, na] = best.nodes;
  const walkTime = A.time[nb]! + B.time[na]! + (best.legs.length > 1 ? TRANSFER_TIME : 0);
  const option: TransitOption = {
    legs: best.legs,
    walkToStop: path(g, A.via, fromNode, nb, false),
    walkFromStop: path(g, B.via, toNode, na, true),
    walkTime,
    total: best.cost,
    boardWarnings: [],
  };
  if (best.legs.some((l) => l.mode === 'métro' || l.mode === 'funiculaire'))
    option.boardWarnings.push('Vérifiez que les ascenseurs des stations fonctionnent avant de partir (tcl.fr).');
  return option;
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
