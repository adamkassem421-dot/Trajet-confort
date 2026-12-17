/**
 * Checks made before live GPS guidance starts: is the person near the start of the route,
 * inside the area the app covers, and is it the time the trip was planned for?
 * Pure functions: the page passes the position, the clock and the area.
 */
import { haversine, type LonLat } from './geo';

/** Distance to the start under which guidance starts without a question, before GPS accuracy is added. */
export const NEAR_START_METRES = 100;
/** A GPS fix less precise than this is too vague to say "you are far from the start". */
export const MAX_USEFUL_ACCURACY = 500;
/** Starting earlier or later than planned by more than this asks first. */
export const TIME_TOLERANCE_MS = 5 * 60_000;

export type PositionCheck =
  | { kind: 'near'; distance: number }
  | { kind: 'far'; distance: number }
  | { kind: 'outside'; distance: number }
  | { kind: 'imprecise'; distance: number; accuracy: number };

export function checkPosition(me: LonLat, accuracy: number, start: LonLat, bbox: [number, number, number, number]): PositionCheck {
  const distance = haversine(me, start);
  const [minLon, minLat, maxLon, maxLat] = bbox;
  const inside = me[0] >= minLon && me[0] <= maxLon && me[1] >= minLat && me[1] <= maxLat;
  if (!inside) return { kind: 'outside', distance };
  // the threshold grows with the GPS uncertainty: a 60 m accuracy allows up to 160 m
  if (distance <= NEAR_START_METRES + Math.min(accuracy, MAX_USEFUL_ACCURACY)) return { kind: 'near', distance };
  if (accuracy > MAX_USEFUL_ACCURACY) return { kind: 'imprecise', distance, accuracy };
  return { kind: 'far', distance };
}

export type TimeCheck = { kind: 'on-time' } | { kind: 'early'; minutes: number } | { kind: 'late'; minutes: number };

export function checkTime(planned: Date, now: Date): TimeCheck {
  const diff = planned.getTime() - now.getTime();
  if (Math.abs(diff) <= TIME_TOLERANCE_MS) return { kind: 'on-time' };
  const minutes = Math.round(Math.abs(diff) / 60_000);
  return diff > 0 ? { kind: 'early', minutes } : { kind: 'late', minutes };
}

/** How a guided trip ended. Only an arrival that was detected counts the route as walked. */
export type TripEnd = 'arrived' | 'ended' | 'abandoned';

export interface WalkedSummary {
  /** seconds between the first and the last position on the route */
  duration: number;
  /** metres walked along the route, from the first to the last position on it */
  distance: number;
}

/** What can honestly be said about the walk: nothing without at least two positions on the route. */
export function walkedSummary(first: { at: number; along: number } | null, last: { at: number; along: number } | null): WalkedSummary | null {
  if (!first || !last || last.at <= first.at) return null;
  const distance = Math.max(0, last.along - first.along);
  if (distance < 20) return null;
  return { duration: (last.at - first.at) / 1000, distance };
}

/** Session key where the guidance page leaves how the last trip ended, for the review page. */
export const END_KEY = 'ttc:trip-end';

/** What a recalculated route must keep from the one the person chose. */
export interface ChosenRoute {
  role: string;
  title: string;
  edges: number[];
  duration: number;
}

export interface RouteMatch {
  index: number;
  /** said on screen and by voice: what changed compared with the route the person chose */
  change: string;
}

/**
 * After a recalculation (leave now, from my position, back on track), keep guiding the
 * route of the same kind as the one chosen, never silently the first one (§12).
 * Same title first (« Moins de marches »…), then same role, then the most shared streets.
 */
export function matchRoute(chosen: ChosenRoute, routes: ChosenRoute[]): RouteMatch {
  if (routes.length === 0) return { index: -1, change: '' };
  let index = routes.findIndex((r) => r.title === chosen.title);
  // an alternative is defined by what it does better: another alternative is not the same route
  if (index < 0 && chosen.role !== 'alternative') index = routes.findIndex((r) => r.role === chosen.role);
  if (index < 0) {
    const had = new Set(chosen.edges);
    let best = -1;
    routes.forEach((r, i) => {
      const shared = r.edges.length ? r.edges.filter((e) => had.has(e)).length / r.edges.length : 0;
      if (shared > best) {
        best = shared;
        index = i;
      }
    });
  }
  const same = routes[index]!.title === chosen.title;
  const minutes = (s: number) => Math.max(1, Math.round(s / 60));
  const now = minutes(routes[index]!.duration);
  const before = minutes(chosen.duration);
  const time = now === before ? `environ ${now} min, comme prévu` : `environ ${now} min au lieu de ${before} min`;
  const kind = same ? '' : ` Le trajet « ${chosen.title} » n’est plus proposé : vous suivez « ${routes[index]!.title} ».`;
  return { index, change: `Trajet recalculé : ${time}.${kind}` };
}
