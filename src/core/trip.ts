/**
 * Trip planning: the one module that turns "from here to there, for this person, at this
 * time" into what the interface shows. It resolves the walking time window (leave at / arrive
 * by), asks for the conditions at that time, applies works and street reports, finds and
 * explains the routes, and adds accessible public transport when walking is impossible or
 * much slower.
 *
 * Weather and daylight come through the `Conditions` seam: the app passes Open-Meteo and
 * SunCalc, tests pass fixed values.
 */
import type { ActiveReport, ActiveWork, CostInputs } from './cost';
import type { LonLat } from './geo';
import type { Graph } from './graph';
import type { WorksFile } from './network';
import type { Profile, TripContext, WeatherAtTime } from './profiles';
import { findRoutes } from './router';
import { compareRoutes, explainDifference, summarize, type RouteSummary } from './summary';
import { parisParts, schedule, type TimeMode } from './time';
import { findTransit, type TransitOption } from './transit';

export type WeatherResult = { ok: true; weather: WeatherAtTime } | { ok: false; reason: 'horizon' | 'unavailable'; message: string };

/** Where the planner gets the conditions at a given time. */
export interface Conditions {
  weatherAt(when: Date): Promise<WeatherResult>;
  isNight(when: Date): boolean;
}

export interface TripRequest {
  from: LonLat;
  to: LonLat;
  profile: Profile;
  context: TripContext;
  /** ISO instant: when to leave (mode "depart") or when to arrive (mode "arrive") */
  instant: string;
  mode: TimeMode;
  reports: ActiveReport[];
}

export interface TransitView {
  option: TransitOption;
  walkTo: LonLat[];
  walkFrom: LonLat[];
}

export type WalkAnswer =
  | { ok: true; routes: RouteSummary[]; reasons: string[][]; referenceTime: number; snapFrom: number; snapTo: number }
  | { ok: false; reason: string; message: string };

export interface TripAnswer {
  walk: WalkAnswer;
  /** accessible TCL: when no walking route fits, or when it saves real time on a long walk */
  transit: TransitView | null;
  transitReason: 'no-walk' | 'faster' | null;
  /** ISO instant the walk starts */
  start: string;
  night: boolean;
  weather: WeatherResult;
}

/** A walk longer than this makes the planner look for a faster accessible TCL option. */
export const LONG_WALK_SECONDS = 35 * 60;
/** …which is shown only if it saves at least this much. */
export const TRANSIT_SAVING_SECONDS = 10 * 60;
/** A report is matched to a street segment within this distance of where it was made. */
export const REPORT_SNAP_METRES = 25;

export interface TripNetwork {
  graph: Graph;
  works: WorksFile['works'];
}

/** Works active on the walk's local (Europe/Paris) day. */
export function activeWorks(works: WorksFile['works'], when: Date): ActiveWork[] {
  const day = parisParts(when).date;
  return works.filter((w) => (!w.start || w.start <= day) && (!w.end || w.end >= day));
}

export async function planTrip(net: TripNetwork, req: TripRequest, conditions: Conditions): Promise<TripAnswer> {
  const { graph } = net;
  // reports are found again from where they were made: segment numbers change when the network is rebuilt
  const reports = req.reports
    .map((r) => (r.at ? { ...r, edge: graph.nearestEdge(r.at, REPORT_SNAP_METRES) } : r))
    .filter((r) => r.edge >= 0);

  const instant = new Date(req.instant);
  // leaving at a time: plan for that time. Arriving by a time: plan once with a guess, then
  // again from the real start if that changes day/night.
  let start = req.mode === 'depart' ? instant : new Date(instant.getTime() - 30 * 60_000);
  let weather = await conditions.weatherAt(start);
  let night = conditions.isNight(start);

  const inputsAt = (when: Date): CostInputs => ({
    profile: req.profile,
    context: req.context,
    conditions: { when, night, weather: weather.ok ? weather.weather : null },
    works: activeWorks(net.works, when),
    reports,
  });

  let inputs = inputsAt(start);
  let found = findRoutes(graph, { from: req.from, to: req.to }, inputs);
  if (found.ok && req.mode === 'arrive') {
    // plan again at the real start: night, weather and the works day may all differ from the guess
    start = schedule('arrive', instant, found.routes[0]!.time).departure;
    night = conditions.isNight(start);
    weather = await conditions.weatherAt(start);
    inputs = inputsAt(start);
    found = findRoutes(graph, { from: req.from, to: req.to }, inputs);
    if (found.ok) start = schedule('arrive', instant, found.routes[0]!.time).departure;
  }

  if (!found.ok) {
    const transit = found.reason === 'no-route' ? transitView(graph, req, inputs) : null;
    return { walk: { ok: false, reason: found.reason, message: found.message }, transit, transitReason: transit ? 'no-walk' : null, start: start.toISOString(), night, weather };
  }

  const routes = compareRoutes(found.routes.map((r, i) => summarize(graph, r, inputs, i)));
  const best = routes[0]!;
  const fastest = routes.find((r) => r.role === 'fastest');
  const reasons = routes.map((r) => (r === best ? (fastest ? explainDifference(best, fastest) : []) : explainDifference(r, best)));

  let transit: TransitView | null = null;
  if (best.duration > LONG_WALK_SECONDS) {
    const option = transitView(graph, req, inputs);
    if (option && option.option.total < best.duration - TRANSIT_SAVING_SECONDS) transit = option;
  }

  return {
    walk: { ok: true, routes, reasons, referenceTime: found.referenceTime, snapFrom: found.snapFrom, snapTo: found.snapTo },
    transit,
    transitReason: transit ? 'faster' : null,
    start: start.toISOString(),
    night,
    weather,
  };
}

function transitView(g: Graph, req: TripRequest, inputs: CostInputs): TransitView | null {
  const option = findTransit(g, req.from, req.to, inputs);
  if (!option) return null;
  const line = (edges: number[]) => edges.flatMap((s, i) => (i === 0 ? g.edgeGeometry(s) : g.edgeGeometry(s).slice(1)));
  return { option, walkTo: line(option.walkToStop), walkFrom: line(option.walkFromStop) };
}
