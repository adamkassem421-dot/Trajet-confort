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
import { haversine } from './geo';
import type { ActiveReport, ActiveWork, CostInputs } from './cost';
import type { LonLat } from './geo';
import type { Graph } from './graph';
import type { WorksFile } from './network';
import { hasToday, isUntouchedDefault, NO_CONTEXT, withToday, type LightPhase, type Profile, type TripContext, type WeatherAtTime } from './profiles';
import { findRoutes } from './router';
import { compareRoutes, explainDifference, nameAlternatives, summarize, UNTOUCHED_BEST_TITLE, type RouteSummary } from './summary';
import { parisParts, schedule, type TimeMode } from './time';
import { findTransit, lineMode, type TransitOption } from './transit';

export type WeatherResult = { ok: true; weather: WeatherAtTime } | { ok: false; reason: 'horizon' | 'unavailable'; message: string };

/** Where the planner gets the conditions at a given time. */
export interface Conditions {
  weatherAt(when: Date): Promise<WeatherResult>;
  /** natural light at that time: day, twilight (sunset to civil dusk, civil dawn to sunrise) or night */
  light(when: Date): LightPhase;
}

const DARKNESS: Record<LightPhase, number> = { day: 0, twilight: 1, night: 2 };
const darkest = (a: LightPhase, b: LightPhase): LightPhase => (DARKNESS[a] >= DARKNESS[b] ? a : b);

/** Natural light at the start and at the end of the walk, and the one the routes were planned for. */
export interface LightInfo {
  start: LightPhase;
  end: LightPhase;
  /** the darker of the two: a walk that ends after dark is planned for the dark */
  planned: LightPhase;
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
  /** metres between the requested start / destination and where the usable walk begins / ends */
  startGap: number;
  endGap: number;
  /** a second accessible option on rail (métro, funiculaire, tramway) when the best one is a bus and the rail one is close in time (RTE-006) */
  alternative?: TransitView;
}

export type WalkAnswer =
  | {
      ok: true;
      routes: RouteSummary[];
      reasons: string[][];
      referenceTime: number;
      snapFrom: number;
      snapTo: number;
      single?: string;
      moved?: { from: boolean; to: boolean };
      /** with settings for this trip only: what the best route would be on an ordinary day */
      today?: TodayEffect;
    }
  | { ok: false; reason: string; message: string };

/** What the settings for this trip only changed, against the same request without them. */
export interface TodayEffect {
  /** the best route follows exactly the same streets as without the settings */
  samePath: boolean;
  /** seconds and metres of climb of the best route without the settings */
  durationWithout: number;
  climbWithout: number;
}

export interface TripAnswer {
  walk: WalkAnswer;
  /** accessible TCL: when no walking route fits, or when it saves real time on a long walk */
  transit: TransitView | null;
  transitReason: 'no-walk' | 'faster' | null;
  /** ISO instant the walk starts */
  start: string;
  /** true when the routes were planned for night-time conditions */
  night: boolean;
  light: LightInfo;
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
  // again from the real start. Then check the light at the end of the walk: a walk that
  // ends after sunset or after dusk is planned for the darker of the two.
  let start = req.mode === 'depart' ? instant : new Date(instant.getTime() - 30 * 60_000);
  let weather = await conditions.weatherAt(start);
  let light: LightPhase = conditions.light(start);

  const inputsAt = (when: Date): CostInputs => ({
    profile: withToday(req.profile, req.context),
    context: req.context,
    conditions: { when, night: light === 'night', light, weather: weather.ok ? weather.weather : null },
    works: activeWorks(net.works, when),
    reports,
  });

  let inputs = inputsAt(start);
  let found = findRoutes(graph, { from: req.from, to: req.to }, inputs);
  if (found.ok && req.mode === 'arrive') {
    // plan again at the real start: light, weather and the works day may all differ from the guess
    start = schedule('arrive', instant, found.routes[0]!.time).departure;
    light = conditions.light(start);
    weather = await conditions.weatherAt(start);
    inputs = inputsAt(start);
    found = findRoutes(graph, { from: req.from, to: req.to }, inputs);
    if (found.ok) start = schedule('arrive', instant, found.routes[0]!.time).departure;
  }
  const startLight = conditions.light(start);
  let endLight = startLight;
  if (found.ok) {
    endLight = conditions.light(new Date(start.getTime() + found.routes[0]!.time * 1000));
    const planned = darkest(startLight, endLight);
    if (planned !== light) {
      light = planned;
      inputs = inputsAt(start);
      found = findRoutes(graph, { from: req.from, to: req.to }, inputs);
      if (found.ok) endLight = conditions.light(new Date(start.getTime() + found.routes[0]!.time * 1000));
    }
  }
  const lightInfo: LightInfo = { start: startLight, end: endLight, planned: light };
  const night = light === 'night';

  if (!found.ok) {
    const transit = found.reason === 'no-route' ? transitView(graph, req, inputs) : null;
    return { walk: { ok: false, reason: found.reason, message: found.message }, transit, transitReason: transit ? 'no-walk' : null, start: start.toISOString(), night, light: lightInfo, weather };
  }

  const routes = compareRoutes(nameAlternatives(found.routes.map((r, i) => summarize(graph, r, inputs, i)), light !== 'day'));
  // nothing personalised: « adapté à vous » would claim a fit nobody asked for (UX-006)
  if (isUntouchedDefault(req.profile, req.context)) for (const r of routes) if (r.role === 'best') r.title = UNTOUCHED_BEST_TITLE;
  const best = routes[0]!;
  const fastest = routes.find((r) => r.role === 'fastest');
  const reasons = routes.map((r) => (r === best ? (fastest ? explainDifference(best, fastest) : []) : explainDifference(r, best)));

  // settings for this trip only (« plus fatigué »…): plan once more without them, so the page can
  // say whether they changed the streets or only the pace, instead of leaving the person to guess
  let today: TodayEffect | undefined;
  if (hasToday(req.context)) {
    const ordinary: CostInputs = { ...inputs, profile: req.profile, context: NO_CONTEXT };
    const without = findRoutes(graph, { from: req.from, to: req.to }, ordinary);
    if (without.ok) {
      const base = summarize(graph, without.routes[0]!, ordinary, 0);
      const same = base.edges.length === best.edges.length && base.edges.every((e, i) => e === best.edges[i]);
      today = { samePath: same, durationWithout: base.duration, climbWithout: base.climb };
    }
  }

  let transit: TransitView | null = null;
  if (best.duration > LONG_WALK_SECONDS) {
    const option = transitView(graph, req, inputs);
    if (option && option.option.total < best.duration - TRANSIT_SAVING_SECONDS) transit = option;
  }

  return {
    walk: { ok: true, routes, reasons, referenceTime: found.referenceTime, snapFrom: found.snapFrom, snapTo: found.snapTo, ...(found.single ? { single: found.single } : {}), ...(found.moved ? { moved: found.moved } : {}), ...(today ? { today } : {}) },
    transit,
    transitReason: transit ? 'faster' : null,
    start: start.toISOString(),
    night,
    light: lightInfo,
    weather,
  };
}

/** A rail option is offered beside a bus option when it takes at most this much longer. */
export const RAIL_ALTERNATIVE_SECONDS = 10 * 60;

function transitView(g: Graph, req: TripRequest, inputs: CostInputs): TransitView | null {
  const view = (option: TransitOption | null): TransitView | null => {
    if (!option) return null;
    const line = (edges: number[]) => edges.flatMap((s, i) => (i === 0 ? g.edgeGeometry(s) : g.edgeGeometry(s).slice(1)));
    const walkTo = line(option.walkToStop);
    const walkFrom = line(option.walkFromStop);
    const startGap = walkTo.length ? haversine(req.from, walkTo[0]!) : 0;
    const endGap = walkFrom.length ? haversine(req.to, walkFrom.at(-1)!) : 0;
    return { option, walkTo, walkFrom, startGap, endGap };
  };
  const best = view(findTransit(g, req.from, req.to, inputs));
  if (!best) return null;
  const rail = (l: string) => lineMode(l) !== 'bus';
  if (!best.option.legs.some((l) => rail(l.line))) {
    const alt = view(findTransit(g, req.from, req.to, inputs, rail));
    if (alt && alt.option.total <= best.option.total + RAIL_ALTERNATIVE_SECONDS) best.alternative = alt;
  }
  return best;
}
