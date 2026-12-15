/**
 * Amenities close to a route, for the compact "on the way" line: how many benches, public toilets
 * and drinking-water points lie within a short walk of the path. Counted, never guaranteed to work.
 */
import { LocalProjection, pointSegment, type LonLat } from './geo';

/** About a minute and a half on foot, off the route and back. */
export const NEARBY_METRES = 100;

export interface Nearby {
  benches: number;
  toilets: number;
  fountains: number;
}

type Box = [number, number, number, number];

/** The points of `flat` (micro-degree pairs, as in the network file) within `radius` of the line. */
function near(flat: number[], proj: LocalProjection, xy: [number, number][], box: Box, radius: number): number[] {
  const out: number[] = [];
  const [minX, minY, maxX, maxY] = box;
  for (let i = 0; i + 1 < flat.length; i += 2) {
    const [px, py] = proj.toXY([flat[i]! / 1e6, flat[i + 1]! / 1e6]);
    if (px < minX || px > maxX || py < minY || py > maxY) continue;
    for (let k = 1; k < xy.length; k++) {
      const a = xy[k - 1]!;
      const b = xy[k]!;
      if (pointSegment(px, py, a[0], a[1], b[0], b[1])[0] <= radius) {
        out.push(flat[i]!, flat[i + 1]!);
        break;
      }
    }
  }
  return out;
}

function frame(coords: LonLat[], radius: number) {
  const proj = new LocalProjection(coords[0]![0], coords[0]![1]);
  const xy = coords.map((c) => proj.toXY(c));
  const xs = xy.map((p) => p[0]);
  const ys = xy.map((p) => p[1]);
  const box: Box = [Math.min(...xs) - radius, Math.min(...ys) - radius, Math.max(...xs) + radius, Math.max(...ys) + radius];
  return { proj, xy, box };
}

export function nearbyAmenities(coords: LonLat[], pois: { benches: number[]; toilets: number[]; fountains: number[] }, radius = NEARBY_METRES): Nearby {
  const along = poisAlong(coords, pois, radius);
  return { benches: along.benches.length / 2, toilets: along.toilets.length / 2, fountains: along.fountains.length / 2 };
}

/** Only the benches, toilets and drinking-water points along the route: what guidance shows on its map. */
export function poisAlong(coords: LonLat[], pois: { benches: number[]; toilets: number[]; fountains: number[] }, radius = 40): { benches: number[]; toilets: number[]; fountains: number[] } {
  if (coords.length < 2) return { benches: [], toilets: [], fountains: [] };
  const { proj, xy, box } = frame(coords, radius);
  return {
    benches: near(pois.benches, proj, xy, box, radius),
    toilets: near(pois.toilets, proj, xy, box, radius),
    fountains: near(pois.fountains, proj, xy, box, radius),
  };
}
