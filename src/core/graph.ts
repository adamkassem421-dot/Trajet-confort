/** In-memory graph built from a NetworkFile: adjacency lists and a nearest-node grid. */
import type { NetworkFile } from './network';
import type { LonLat } from './geo';
import { haversine } from './geo';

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
