/**
 * Public toilets and drinking-water points the walker can actually reach from a route (RTE-001).
 *
 * "Reachable" is read on the walking network, not as the crow flies: an amenity counts when the
 * path it stands on (the nearest walkable edge, at most AMENITY_SNAP metres away) is on the route
 * or starts at one of its crossings, so the detour is one street section at most. A toilet across
 * a river or behind a railway is not reachable, even if it is close on the map.
 *
 * A database entry is not a working tap or an open door: toilets carry wheelchair access and
 * opening hours when the source gives them; fountains are documented as drinking water by their
 * operator, but whether one runs today is unknown.
 */
import { edgeId, type Graph } from './graph';
import type { NetworkFile } from './network';
import { parisParts } from './time';

/** How far an amenity may stand from the path it is reached by. */
export const AMENITY_SNAP = 40;

export interface ToiletInfo {
  accessible: boolean | null;
  /** minutes after midnight, Europe/Paris; null when unknown */
  opens: number | null;
  closes: number | null;
}

export function toiletInfo(pois: NetworkFile['pois'], i: number): ToiletInfo {
  const t = pois.toiletInfo;
  if (!t || t.length < 3 * (i + 1)) return { accessible: null, opens: null, closes: null };
  const a = t[3 * i]!;
  const o = t[3 * i + 1]!;
  const c = t[3 * i + 2]!;
  return { accessible: a < 0 ? null : a === 1, opens: o < 0 ? null : o, closes: c < 0 ? null : c };
}

/** true open, false closed, null hours unknown. Closing after midnight (06:00–02:00) is handled. */
export function openAt(info: ToiletInfo, when: Date): boolean | null {
  if (info.opens === null || info.closes === null) return null;
  const [h, m] = parisParts(when).time.split(':').map(Number) as [number, number];
  const now = h * 60 + m;
  if (info.opens === info.closes) return true;
  return info.opens < info.closes ? now >= info.opens && now < info.closes : now >= info.opens || now < info.closes;
}

export interface AmenityFilter {
  /** wheelchair users: only toilets documented as accessible */
  needAccessible: boolean;
  when: Date;
}

/** May this toilet serve this person at this time? Unknown hours or access do not exclude it. */
export function toiletUsable(info: ToiletInfo, f: AmenityFilter): boolean {
  if (f.needAccessible && info.accessible !== true) return false;
  return openAt(info, f.when) !== false;
}

/** Edges from which each amenity is reached: its own path and the sections meeting at its ends. */
function reachEdges(g: Graph, lon: number, lat: number): number[] {
  const e = g.nearestEdge([lon, lat], AMENITY_SNAP);
  if (e < 0) return [];
  const E = g.net.edges;
  const out = new Set<number>([e]);
  for (const n of [E.a[e]!, E.b[e]!]) for (let k = g.adjStart[n]!; k < g.adjStart[n + 1]!; k++) out.add(edgeId(g.adjEdge[k]!));
  return [...out];
}

export interface AmenityIndex {
  /** the street sections a usable toilet stands on */
  toilet: Set<number>;
  /** the street sections a drinking-water point stands on */
  fountain: Set<number>;
}

/**
 * The street section each usable toilet or drinking-water point stands on, for one person at one
 * time. Only that section pulls the route, so passing by one is rewarded once, not a whole area.
 */
export function amenityIndex(g: Graph, f: AmenityFilter, kinds: { toilets: boolean; fountains: boolean }): AmenityIndex {
  const P = g.net.pois;
  const toilet = new Set<number>();
  const fountain = new Set<number>();
  if (kinds.toilets)
    for (let i = 0; 2 * i + 1 < P.toilets.length; i++) {
      if (!toiletUsable(toiletInfo(P, i), f)) continue;
      const e = g.nearestEdge([P.toilets[2 * i]! / 1e6, P.toilets[2 * i + 1]! / 1e6], AMENITY_SNAP);
      if (e >= 0) toilet.add(e);
    }
  if (kinds.fountains)
    for (let i = 0; 2 * i + 1 < P.fountains.length; i++) {
      const e = g.nearestEdge([P.fountains[2 * i]! / 1e6, P.fountains[2 * i + 1]! / 1e6], AMENITY_SNAP);
      if (e >= 0) fountain.add(e);
    }
  return { toilet, fountain };
}

export interface RouteAmenities {
  toilets: number;
  /** of which documented as wheelchair accessible */
  toiletsAccessible: number;
  /** of which documented open at the time of passing */
  toiletsOpen: number;
  /** of which with no opening hours in the data */
  toiletsHoursUnknown: number;
  fountains: number;
}

/** Toilets and drinking-water points reachable from the route at most one street section away. */
export function routeAmenities(g: Graph, edges: number[], when: Date): RouteAmenities {
  const on = new Set(edges.map(edgeId));
  const P = g.net.pois;
  const out: RouteAmenities = { toilets: 0, toiletsAccessible: 0, toiletsOpen: 0, toiletsHoursUnknown: 0, fountains: 0 };
  // a box around the route, a few hundred metres wide, keeps the search cheap
  let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const e of on)
    for (const [x, y] of g.edgeGeometry(e)) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  const pad = 0.004; // ≈ 300 m
  const reached = (lon: number, lat: number) =>
    lon >= minX - pad && lon <= maxX + pad && lat >= minY - pad && lat <= maxY + pad && reachEdges(g, lon, lat).some((e) => on.has(e));
  for (let i = 0; 2 * i + 1 < P.toilets.length; i++) {
    if (!reached(P.toilets[2 * i]! / 1e6, P.toilets[2 * i + 1]! / 1e6)) continue;
    const info = toiletInfo(P, i);
    out.toilets++;
    if (info.accessible === true) out.toiletsAccessible++;
    const open = openAt(info, when);
    if (open === true) out.toiletsOpen++;
    if (open === null) out.toiletsHoursUnknown++;
  }
  for (let i = 0; 2 * i + 1 < P.fountains.length; i++) if (reached(P.fountains[2 * i]! / 1e6, P.fountains[2 * i + 1]! / 1e6)) out.fountains++;
  return out;
}
