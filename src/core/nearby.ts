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

/** `flat` holds micro-degree pairs, as in the network file. */
function count(flat: number[], proj: LocalProjection, xy: [number, number][], box: [number, number, number, number], radius: number): number {
  let n = 0;
  const [minX, minY, maxX, maxY] = box;
  for (let i = 0; i + 1 < flat.length; i += 2) {
    const [px, py] = proj.toXY([flat[i]! / 1e6, flat[i + 1]! / 1e6]);
    if (px < minX || px > maxX || py < minY || py > maxY) continue;
    for (let k = 1; k < xy.length; k++) {
      const a = xy[k - 1]!;
      const b = xy[k]!;
      if (pointSegment(px, py, a[0], a[1], b[0], b[1])[0] <= radius) {
        n++;
        break;
      }
    }
  }
  return n;
}

export function nearbyAmenities(coords: LonLat[], pois: { benches: number[]; toilets: number[]; fountains: number[] }, radius = NEARBY_METRES): Nearby {
  if (coords.length < 2) return { benches: 0, toilets: 0, fountains: 0 };
  const proj = new LocalProjection(coords[0]![0], coords[0]![1]);
  const xy = coords.map((c) => proj.toXY(c));
  const xs = xy.map((p) => p[0]);
  const ys = xy.map((p) => p[1]);
  const box: [number, number, number, number] = [Math.min(...xs) - radius, Math.min(...ys) - radius, Math.max(...xs) + radius, Math.max(...ys) + radius];
  return {
    benches: count(pois.benches, proj, xy, box, radius),
    toilets: count(pois.toilets, proj, xy, box, radius),
    fountains: count(pois.fountains, proj, xy, box, radius),
  };
}
