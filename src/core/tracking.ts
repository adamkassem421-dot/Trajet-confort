/**
 * Follows a walker along a route during guidance: where they are along it, how far they
 * are from it, and which instruction comes next. Pure logic, tested without GPS.
 */
import { LocalProjection, pointSegment, type LonLat } from './geo';

export interface Position {
  /** metres from the start along the route */
  along: number;
  /** metres between the walker and the route */
  offset: number;
}

export const OFF_ROUTE_METRES = 35;
export const OFF_ROUTE_FIXES = 3;

export class RouteTracker {
  private readonly proj: LocalProjection;
  private readonly xy: [number, number][];
  /** cumulative distance at each vertex */
  readonly cumulative: number[];
  readonly length: number;

  constructor(coordinates: LonLat[]) {
    if (coordinates.length < 2) throw new Error('Trajet trop court pour le guidage');
    this.proj = new LocalProjection(coordinates[0]![0], coordinates[0]![1]);
    this.xy = coordinates.map((c) => this.proj.toXY(c));
    this.cumulative = [0];
    for (let i = 1; i < this.xy.length; i++) {
      const [ax, ay] = this.xy[i - 1]!;
      const [bx, by] = this.xy[i]!;
      this.cumulative.push(this.cumulative[i - 1]! + Math.hypot(bx - ax, by - ay));
    }
    this.length = this.cumulative.at(-1)!;
  }

  /**
   * Locate a point on the route. With `previous`, the search favours the part just ahead,
   * so a route that passes twice near the same place does not make the walker jump.
   */
  locate(p: LonLat, previous?: number): Position {
    const [px, py] = this.proj.toXY(p);
    const scan = (lo: number, hi: number): Position => {
      let best: Position = { along: 0, offset: Infinity };
      for (let i = 1; i < this.xy.length; i++) {
        if (this.cumulative[i]! < lo || this.cumulative[i - 1]! > hi) continue;
        const [ax, ay] = this.xy[i - 1]!;
        const [bx, by] = this.xy[i]!;
        const [d, t] = pointSegment(px, py, ax, ay, bx, by);
        if (d < best.offset) best = { offset: d, along: this.cumulative[i - 1]! + t * (this.cumulative[i]! - this.cumulative[i - 1]!) };
      }
      return best;
    };
    if (previous !== undefined) {
      const near = scan(previous - 30, previous + 400);
      if (near.offset <= OFF_ROUTE_METRES) return near;
    }
    return scan(-Infinity, Infinity);
  }

  /** Distance along the route of an arbitrary point (a step or a warning). */
  alongOf(p: LonLat): number {
    return this.locate(p).along;
  }
}

/** Counts consecutive fixes away from the route; true once the walker is clearly off it. */
export class OffRouteDetector {
  private count = 0;
  update(offset: number, accuracy: number): boolean {
    // a fix less precise than the threshold says nothing either way
    if (accuracy > 2 * OFF_ROUTE_METRES) return this.count >= OFF_ROUTE_FIXES;
    this.count = offset > OFF_ROUTE_METRES + Math.min(accuracy, 25) / 2 ? this.count + 1 : 0;
    return this.count >= OFF_ROUTE_FIXES;
  }
  reset() {
    this.count = 0;
  }
}
