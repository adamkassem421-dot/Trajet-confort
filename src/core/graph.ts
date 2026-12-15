/** In-memory graph built from a NetworkFile: adjacency lists and a nearest-node grid. */
import type { NetworkFile } from './network';
import type { LonLat } from './geo';
import { haversine } from './geo';

/** How far a start or end point may be moved to reach a usable passage, in metres. */
export const SNAP_RADIUS = 150;

export class Graph {
  readonly nodeCount: number;
  readonly edgeCount: number;
  readonly lon: Float64Array;
  readonly lat: Float64Array;
  /** CSR adjacency: for node n, entries adjStart[n]..adjStart[n+1] hold edge ids (signed: ~e = travelled b→a) */
  readonly adjStart: Int32Array;
  readonly adjEdge: Int32Array;
  private grid = new Map<string, number[]>();
  private static CELL = 0.002; // ~ 150-220 m

  constructor(readonly net: NetworkFile) {
    this.nodeCount = net.nodes.length / 2;
    this.edgeCount = net.edges.a.length;
    this.lon = new Float64Array(this.nodeCount);
    this.lat = new Float64Array(this.nodeCount);
    for (let i = 0; i < this.nodeCount; i++) {
      this.lon[i] = net.nodes[2 * i]! / 1e6;
      this.lat[i] = net.nodes[2 * i + 1]! / 1e6;
    }
    const degree = new Int32Array(this.nodeCount + 1);
    for (let e = 0; e < this.edgeCount; e++) {
      degree[net.edges.a[e]!]!++;
      degree[net.edges.b[e]!]!++;
    }
    this.adjStart = new Int32Array(this.nodeCount + 1);
    for (let i = 0; i < this.nodeCount; i++) this.adjStart[i + 1] = this.adjStart[i]! + degree[i]!;
    this.adjEdge = new Int32Array(this.adjStart[this.nodeCount]!);
    const fill = this.adjStart.slice(0, this.nodeCount);
    for (let e = 0; e < this.edgeCount; e++) {
      this.adjEdge[fill[net.edges.a[e]!]!++] = e;
      this.adjEdge[fill[net.edges.b[e]!]!++] = ~e;
    }
    for (let i = 0; i < this.nodeCount; i++) {
      const key = this.cellKey(this.lon[i]!, this.lat[i]!);
      const list = this.grid.get(key);
      if (list) list.push(i);
      else this.grid.set(key, [i]);
    }
  }

  private cellKey(lon: number, lat: number) {
    return `${Math.floor(lon / Graph.CELL)}:${Math.floor(lat / Graph.CELL)}`;
  }

  nodeLonLat(n: number): LonLat {
    return [this.lon[n]!, this.lat[n]!];
  }

  /** Nearest node within `maxDistance` metres, or -1. */
  nearestNode(p: LonLat, maxDistance = 400): number {
    const cx = Math.floor(p[0] / Graph.CELL);
    const cy = Math.floor(p[1] / Graph.CELL);
    let best = -1;
    let bestD = maxDistance;
    for (let dx = -2; dx <= 2; dx++)
      for (let dy = -2; dy <= 2; dy++) {
        for (const n of this.grid.get(`${cx + dx}:${cy + dy}`) ?? []) {
          const d = haversine(p, this.nodeLonLat(n));
          if (d < bestD) {
            bestD = d;
            best = n;
          }
        }
      }
    return best;
  }

  /** Up to `k` nodes within `maxDistance` metres, nearest first. */
  nearestNodes(p: LonLat, k: number, maxDistance: number): number[] {
    const cx = Math.floor(p[0] / Graph.CELL);
    const cy = Math.floor(p[1] / Graph.CELL);
    const found: [number, number][] = [];
    for (let dx = -2; dx <= 2; dx++)
      for (let dy = -2; dy <= 2; dy++)
        for (const n of this.grid.get(`${cx + dx}:${cy + dy}`) ?? []) {
          const d = haversine(p, this.nodeLonLat(n));
          if (d <= maxDistance) found.push([d, n]);
        }
    return found.sort((a, b) => a[0] - b[0]).slice(0, k).map(([, n]) => n);
  }

  /**
   * Start/end candidates for a search: the nearest node first, then other nodes close by, in
   * case the nearest one is cut off for this profile (a short estimated-steep path in a square).
   */
  snapPairs(from: LonLat, to: LonLat, radius = SNAP_RADIUS, k = 4): [number, number][] {
    const a = this.nearestNodes(from, k, radius);
    const b = this.nearestNodes(to, k, radius);
    const pairs: [number, number, number][] = [];
    for (const x of a) for (const y of b) if (x !== y) pairs.push([haversine(from, this.nodeLonLat(x)) + haversine(to, this.nodeLonLat(y)), x, y]);
    return pairs.sort((p, q) => p[0] - q[0]).slice(0, 8).map(([, x, y]) => [x, y]);
  }

  /** Edge closest to a point (searching edges around the nearest nodes), or -1. */
  nearestEdge(p: LonLat, maxDistance = 60): number {
    const n = this.nearestNode(p, maxDistance + 200);
    if (n < 0) return -1;
    const kx = Math.cos((p[1] * Math.PI) / 180) * 111320;
    const ky = 110540;
    let best = -1;
    let bestD = maxDistance;
    const candidates = new Set<number>();
    for (let k = this.adjStart[n]!; k < this.adjStart[n + 1]!; k++) {
      const e = edgeId(this.adjEdge[k]!);
      candidates.add(e);
      const m = this.edgeTo(this.adjEdge[k]!);
      for (let j = this.adjStart[m]!; j < this.adjStart[m + 1]!; j++) candidates.add(edgeId(this.adjEdge[j]!));
    }
    for (const e of candidates) {
      const g = this.edgeGeometry(e);
      for (let i = 1; i < g.length; i++) {
        const ax = (g[i - 1]![0] - p[0]) * kx;
        const ay = (g[i - 1]![1] - p[1]) * ky;
        const bx = (g[i]![0] - p[0]) * kx;
        const by = (g[i]![1] - p[1]) * ky;
        const dx = bx - ax;
        const dy = by - ay;
        const l2 = dx * dx + dy * dy;
        const t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
        const d = Math.hypot(ax + t * dx, ay + t * dy);
        if (d < bestD) {
          bestD = d;
          best = e;
        }
      }
    }
    return best;
  }

  /** Full geometry of an edge in travel direction (signed id). */
  edgeGeometry(signed: number): LonLat[] {
    const e = signed >= 0 ? signed : ~signed;
    const E = this.net.edges;
    const pts: LonLat[] = [this.nodeLonLat(E.a[e]!)];
    for (let k = E.geomStart[e]!; k < E.geomStart[e + 1]!; k++) pts.push([E.geom[2 * k]! / 1e6, E.geom[2 * k + 1]! / 1e6]);
    return signed >= 0 ? pts : pts.reverse();
  }

  edgeTo(signed: number): number {
    return signed >= 0 ? this.net.edges.b[signed]! : this.net.edges.a[~signed]!;
  }

  edgeFrom(signed: number): number {
    return signed >= 0 ? this.net.edges.a[signed]! : this.net.edges.b[~signed]!;
  }
}

export const edgeId = (signed: number) => (signed >= 0 ? signed : ~signed);
export const forward = (signed: number) => signed >= 0;
