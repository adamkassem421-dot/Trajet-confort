/** Small geometry helpers on WGS84 coordinates, accurate enough at city scale. */

export type LonLat = [number, number];

const R = 6371008.8;
const toRad = Math.PI / 180;

export function haversine(a: LonLat, b: LonLat): number {
  const dLat = (b[1] - a[1]) * toRad;
  const dLon = (b[0] - a[0]) * toRad;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * toRad) * Math.cos(b[1] * toRad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** Local equirectangular projection to metres around a reference latitude. */
export class LocalProjection {
  readonly kx: number;
  readonly ky: number;
  constructor(
    readonly lon0: number,
    readonly lat0: number,
  ) {
    this.kx = Math.cos(lat0 * toRad) * toRad * R;
    this.ky = toRad * R;
  }
  toXY(p: LonLat): [number, number] {
    return [(p[0] - this.lon0) * this.kx, (p[1] - this.lat0) * this.ky];
  }
  toLonLat(x: number, y: number): LonLat {
    return [x / this.kx + this.lon0, y / this.ky + this.lat0];
  }
}

/** Distance from point p to segment ab, all in projected metres. Returns [distance, t along ab]. */
export function pointSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): [number, number] {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return [Math.hypot(px - cx, py - cy), t];
}

export function segmentsIntersect(
  ax: number, ay: number, bx: number, by: number,
  cx: number, cy: number, dx: number, dy: number,
): boolean {
  const d1 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx);
  const d2 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
  const d3 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const d4 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

/** Bearing of segment ab in degrees, folded to [0, 180) so opposite directions compare equal. */
export function axisBearing(ax: number, ay: number, bx: number, by: number): number {
  const deg = (Math.atan2(bx - ax, by - ay) * 180) / Math.PI;
  return ((deg % 180) + 180) % 180;
}

export function axisDiff(a: number, b: number): number {
  const d = Math.abs(a - b) % 180;
  return Math.min(d, 180 - d);
}

/** Ray-casting point-in-polygon on a ring of projected points. */
export function pointInRing(x: number, y: number, ring: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!;
    const [xj, yj] = ring[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Signed turn angle in degrees between incoming direction a→b and outgoing b→c (positive = left). */
export function turnAngle(a: [number, number], b: [number, number], c: [number, number]): number {
  const h1 = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const h2 = Math.atan2(c[1] - b[1], c[0] - b[0]);
  let d = ((h2 - h1) * 180) / Math.PI;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

/** The point at a given share (0 to 1) of a line's length, for showing a place picked on the relief. */
export function alongLine(coords: LonLat[], fraction: number): LonLat | null {
  if (coords.length === 0) return null;
  if (coords.length === 1) return coords[0]!;
  const legs: number[] = [];
  let total = 0;
  for (let i = 1; i < coords.length; i++) {
    const d = haversine(coords[i - 1]!, coords[i]!);
    legs.push(d);
    total += d;
  }
  let left = Math.min(1, Math.max(0, fraction)) * total;
  for (let i = 0; i < legs.length; i++) {
    const leg = legs[i]!;
    if (left <= leg || i === legs.length - 1) {
      const t = leg > 0 ? Math.min(1, left / leg) : 0;
      const a = coords[i]!;
      const b = coords[i + 1]!;
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }
    left -= leg;
  }
  return coords.at(-1)!;
}
