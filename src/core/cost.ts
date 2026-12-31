/**
 * Edge evaluation: travel time, generalised cost and "à vérifier" flags for one profile,
 * one trip context and the conditions at the planned time.
 *
 * Order of rules (see the Méthode page):
 * 1. Verified conflicts with a hard constraint make the edge unusable.
 * 2. Missing data on a hard constraint keeps the edge usable with a strong penalty and a flag.
 * 3. Preferences add weighted penalties on top of travel time.
 */
import { amenityIndex, type AmenityIndex } from './amenities';
import type { Graph } from './graph';
import { EdgeKind, SlopeSource, StairsInfo, SurfaceClass } from './network';
import type { Conditions, Profile, TripContext, Weight } from './profiles';
import { COLD_APPARENT, HOT_APPARENT, heatEffortFactor, seasonAt, type Season } from './season';
import { parisParts } from './time';

/** Same rule as the night warning in summary.ts. */
export const PASSAGE_NAME = /^(Passage|Traboule|Cour) /i;
/** Ways avoided after dark unless nothing else fits: passages, courtyards and dead-end lanes. */
const NIGHT_AVOID_NAME = /^(Passage|Traboule|Cour|Impasse) /i;

export const enum Flag {
  None = 0,
  StairsToVerify = 1,
  SlopeToVerify = 2,
  WidthToVerify = 4,
  Works = 8, // pedestrian access through the works not documented: « à vérifier »
  Reported = 16,
  SurfaceToVerify = 32,
  ParkAtNight = 64,
}

export interface ActiveWork {
  id: string;
  name: string;
  type: string;
  /** free text from the source (works name, place, internet note), read for pedestrian access */
  detail?: string;
  note?: string;
  edges: number[];
}

/**
 * What a works area means for someone on foot (RTE-004). The Métropole dataset
 * (« chantiers perturbants ») describes road traffic: « Circulation interdite » closes
 * the road to vehicles and says nothing about the footway unless its text does.
 * - closed: the text documents that pedestrians cannot pass → never routed through;
 * - open: the text documents that pedestrians keep a way through;
 * - unknown: road closed, pedestrian access not stated → avoided when a reasonable
 *   alternative exists, flagged « à vérifier » otherwise;
 * - partial: road narrowed, alternated or one-way → footway may be narrowed.
 */
export type WorkAccess = 'closed' | 'open' | 'unknown' | 'partial';
// word edges written out: \b does not see accented letters
const END = '(?![a-zàâçéèêëîïôûùüÿ])';
const PEDESTRIAN_CLOSED = new RegExp(
  `(pi[ée]tons?|trottoirs?)[^.;]{0,40}(interdits?|ferm[ée]e?s?|barr[ée]e?s?|interrompue?s?|supprim[ée]e?s?|d[ée]vi[ée]e?s?)${END}` +
    `|(interdite?s?|ferm[ée]e?s?)[^.;]{0,20}(aux|des) pi[ée]tons`,
  'i',
);
const PEDESTRIAN_OPEN = new RegExp(`(pi[ée]tons?|acc[eè]s pi[ée]tons?)[^.;]{0,40}(maintenue?s?|autoris[ée]e?s?|conserv[ée]e?s?|possibles?)${END}`, 'i');
export function workAccess(w: Pick<ActiveWork, 'type' | 'detail' | 'note' | 'name'>): WorkAccess {
  const text = [w.name, w.detail, w.note].filter(Boolean).join(' ');
  if (PEDESTRIAN_CLOSED.test(text)) return 'closed';
  if (PEDESTRIAN_OPEN.test(text)) return 'open';
  if (/^circulation interdite/i.test(w.type)) return 'unknown';
  return 'partial';
}
/** « Circulation interdite de jour »: only binding in daylight hours. */
export function workBindsNow(w: Pick<ActiveWork, 'type'>, light: 'day' | 'twilight' | 'night'): boolean {
  return !/de jour/i.test(w.type) || light === 'day';
}

export interface ActiveReport {
  id: string;
  category: ReportCategory;
  status: 'new' | 'confirmed';
  edge: number;
  /** where it was reported: the edge is found again from here, since edge numbers change when the network is rebuilt */
  at?: [number, number];
}

export type ReportCategory =
  | 'stairs'
  | 'uneven'
  | 'obstacle'
  | 'narrow'
  | 'works'
  | 'lift'
  | 'dark'
  | 'bench';

export interface CostInputs {
  profile: Profile;
  context: TripContext;
  conditions: Conditions;
  works: ActiveWork[];
  reports: ActiveReport[];
}

export interface EdgeEval {
  forbidden: boolean;
  /** seconds */
  time: number;
  /** generalised cost in seconds-equivalent */
  cost: number;
  flags: number;
  /** set when the only reason the edge is forbidden is a documented pedestrian closure: the works' name */
  closedBy?: string;
}

/** Tobler (1993) hiking function, used as a relative walking-speed factor on slopes. */
export function toblerFactor(grade: number): number {
  const v = (g: number) => 6 * Math.exp(-3.5 * Math.abs(g + 0.05));
  return v(0) / v(grade);
}

const W = (w: Weight) => [0, 0.5, 1, 2][w]!;

/** Penalty multipliers for missing data on hard constraints and for hard "avoid" rules. */
export const PENALTY = {
  toVerify: 1.5, // +150 % of travel time
  toVerifyFixed: 60, // + 60 s
  avoidStairs: 2,
  suspectedStairsForbid: 3,
  estimatedSlopeTolerance: 0.02, // IGN altitudes are ±1.5 m: up to +2 points is "to verify", beyond is a conflict
};

/**
 * Street lighting codes in the network file:
 * 0 unknown, 1 estimated lit (named urban street), 2 estimated unlit (path, track),
 * 3 documented lit (OpenStreetMap lit=yes and similar), 4 documented unlit (lit=no).
 */
export type LitClass = 'lit' | 'unlit' | 'unknown';
export function litClass(code: number): LitClass {
  return code === 1 || code === 3 ? 'lit' : code === 2 || code === 4 ? 'unlit' : 'unknown';
}
export function litDocumented(code: number): boolean {
  return code === 3 || code === 4;
}

const amenityCache = new WeakMap<Graph, Map<string, AmenityIndex>>();

/** Toilet and water edges for one person, cached per quarter hour (opening hours change little). */
function cachedAmenities(g: Graph, inputs: CostInputs): AmenityIndex | null {
  const { extras, mobility } = inputs.profile;
  if (!extras.toilets && !extras.fountains) return null;
  const needAccessible = mobility === 'wheelchair';
  const when = inputs.conditions.when;
  const quarter = Math.floor(when.getTime() / 900_000);
  const key = `${extras.toilets ? 1 : 0}${extras.fountains ? 1 : 0}${needAccessible ? 1 : 0}:${quarter}`;
  let byKey = amenityCache.get(g);
  if (!byKey) amenityCache.set(g, (byKey = new Map()));
  let idx = byKey.get(key);
  if (!idx) {
    if (byKey.size > 8) byKey.clear();
    idx = amenityIndex(g, { needAccessible, when }, { toilets: extras.toilets, fountains: extras.fountains });
    byKey.set(key, idx);
  }
  return idx;
}

export class CostModel {
  private works = new Map<number, ActiveWork>();
  private amenities: AmenityIndex | null;
  private reports = new Map<number, ActiveReport[]>();
  readonly speed: number; // m/s
  /** null when the person turned the season rules off */
  readonly season: Season | null;

  constructor(
    private g: Graph,
    readonly inputs: CostInputs,
  ) {
    for (const w of inputs.works) for (const e of w.edges) this.works.set(e, w);
    for (const r of inputs.reports) {
      const list = this.reports.get(r.edge) ?? [];
      list.push(r);
      this.reports.set(r.edge, list);
    }
    this.amenities = cachedAmenities(g, inputs);
    const tiredFactor = inputs.context.tired ? 0.85 : 1;
    this.speed = (inputs.profile.pace * tiredFactor * 1000) / 3600;
    this.season = inputs.profile.seasonal === false ? null : seasonAt(inputs.conditions.when);
    const [h, m] = parisParts(inputs.conditions.when).time.split(':').map(Number);
    this.hour = (h ?? 12) + (m ?? 0) / 60;
  }
  /** local hour in Lyon, 0-24, for what is open at that time */
  private readonly hour: number;
  /** named passages, traboules, courtyards and dead-end lanes: often empty, sometimes locked at night */
  private static passageCache = new WeakMap<Graph, Uint8Array>();
  private passages(): Uint8Array {
    let p = CostModel.passageCache.get(this.g);
    if (!p) {
      const E = this.g.net.edges;
      p = new Uint8Array(E.a.length);
      for (let e = 0; e < p.length; e++) if (E.name[e] && NIGHT_AVOID_NAME.test(this.g.net.names[E.name[e]!] ?? '')) p[e] = 1;
      CostModel.passageCache.set(this.g, p);
    }
    return p;
  }

  /**
   * How busy a street probably is at this hour, 0-1, from what can be checked on the spot (Adam,
   * 24/12: visible clues, never a list of districts). Main roads keep some traffic; streets lined with
   * shops (PLU-H frontage) are busy while shops open, 7 h-20 h; restaurants and cafés until 23 h;
   * bars until 1 h (closing time of the arrêté préfectoral du Rhône 2022-02-17-00002); places
   * open later from 17 h until 4 h. Places whose opening hours say they close by 20 h are left
   * out at build time; the day of the week is not taken into account. Model choice, in the Excel « Paramètres et méthodes ».
   */
  presence(e: number): number {
    const E = this.g.net.edges;
    const h = this.hour;
    const traffic = E.traffic[e]!;
    let p = traffic >= 3 ? 0.6 : traffic === 2 ? 0.4 : traffic === 1 ? 0.2 : 0;
    if ((E.shops?.[e] ?? 0) > 0 && h >= 7 && h < 20) p += 0.4;
    const venues = E.venues?.[e] ?? 0;
    const bars = E.bars?.[e] ?? 0;
    const late = E.lateVenues?.[e] ?? 0;
    if (venues > 0 && h >= 11 && h < 23) p += Math.min(0.5, 0.25 * venues);
    if (bars > 0 && (h >= 17 || h < 1)) p += Math.min(0.5, 0.25 * bars);
    if (late > 0 && (h >= 17 || h < 4)) p += Math.min(0.6, 0.3 * late);
    return Math.min(1, p);
  }

  workOn(e: number): ActiveWork | undefined {
    return this.works.get(e);
  }

  reportsOn(e: number): ActiveReport[] {
    return this.reports.get(e) ?? [];
  }

  /** Evaluate edge `e` travelled forward (a→b) or backward. `preferenceScale` 0..1 shrinks soft preferences. */
  evaluate(e: number, fwd: boolean, preferenceScale = 1): EdgeEval {
    const E = this.g.net.edges;
    const { profile, context, conditions } = this.inputs;
    const c = profile.constraints;
    const len = E.length[e]! / 10;
    const climb = (fwd ? E.climbAB[e]! : E.climbBA[e]!) / 10;
    const descent = (fwd ? E.climbBA[e]! : E.climbAB[e]!) / 10;
    const kind = E.kind[e]!;
    const stairs = E.stairs[e]!;
    let flags = Flag.None;
    let forbidden = false;

    // travel time
    const netGrade = len > 0 ? (climb - descent) / len : 0;
    let factor = toblerFactor(netGrade);
    if (stairs === StairsInfo.Verified) factor = Math.max(factor, 2);
    const time = (len / this.speed) * factor;

    let hard = 0; // seconds added by hard-constraint handling
    let soft = 0; // seconds added by preferences

    // ---- 1. stairs
    // heat and darkness make every other street weigh more; stairs weigh more too, so a profile
    // that avoids stairs never takes more of them at night or in the heat (auditeur routage, RTE-014)
    const lightNow = conditions.light ?? (conditions.night ? 'night' : 'day');
    const heatEffort = heatEffortFactor(conditions.weather?.apparentTemperature ?? null, lightNow === 'day');
    // by day in the heat the shade preference grows (×4), so stairs must weigh more as well
    const hotDay = lightNow === 'day' && (conditions.weather?.apparentTemperature ?? -99) >= HOT_APPARENT;
    const stairsScale = heatEffort * (lightNow === 'night' ? 2 : lightNow === 'twilight' ? 1.5 : hotDay ? 2 : 1);
    if (stairs === StairsInfo.Verified) {
      if (c.stairs === 'forbid') forbidden = true;
      else if (c.stairs === 'avoid') hard += (time * PENALTY.avoidStairs + 60) * stairsScale;
    } else if (stairs === StairsInfo.Suspected) {
      if (c.stairs === 'forbid') {
        hard += (time * PENALTY.suspectedStairsForbid + 180) * stairsScale;
        flags |= Flag.StairsToVerify;
      } else if (c.stairs === 'avoid') {
        hard += (time * PENALTY.toVerify + PENALTY.toVerifyFixed) * stairsScale;
        flags |= Flag.StairsToVerify;
      }
    }

    // ---- 2. slope: one limit for climbs (both ways when rolling), and an optional separate
    // limit for descents (knees): each judged the same way, measured, estimated or unknown
    if (kind !== EdgeKind.Stairs && (c.maxSlope !== null || (c.maxDown ?? null) !== null)) {
      const src = E.slopeSource[e]!;
      const up = (fwd ? E.maxUpAB[e]! : E.maxUpBA[e]!) / 1000;
      const down = (fwd ? E.maxUpBA[e]! : E.maxUpAB[e]!) / 1000;
      const checks: [number, number][] = [];
      // a wheelchair is limited both ways; walkers and people pushing a load by the climb
      if (c.maxSlope !== null) checks.push([c.maxSlope / 100, profile.mobility === 'wheelchair' ? Math.max(up, down) : up]);
      if (c.maxDown != null) checks.push([c.maxDown / 100, down]);
      let unknownCounted = false;
      for (const [limit, relevant] of checks) {
        if (src === SlopeSource.GrandLyonMeasured) {
          const documented = E.slopeDocumented[e]! / 1000;
          const worst = Math.max(documented, relevant);
          if (worst > limit + 0.005) forbidden = true;
        } else if (src === SlopeSource.IgnElevation) {
          if (relevant > limit + PENALTY.estimatedSlopeTolerance) forbidden = true;
          else if (relevant > limit) {
            hard += time * PENALTY.toVerify + PENALTY.toVerifyFixed;
            flags |= Flag.SlopeToVerify;
          }
        } else if (!unknownCounted) {
          unknownCounted = true;
          hard += time * PENALTY.toVerify + PENALTY.toVerifyFixed;
          flags |= Flag.SlopeToVerify;
        }
      }
    }

    // ---- 3. sidewalk width
    if (c.minSidewalk !== null) {
      const min = c.minSidewalk * 10;
      const widest = E.sidewalkMax[e]!;
      const speedLimit = E.speed[e]!;
      if (widest > 0) {
        // shared spaces (≤ 20 km/h) can be used without a sidewalk
        if (widest < min && !(speedLimit > 0 && speedLimit <= 20)) forbidden = true;
      } else if (kind !== EdgeKind.Virtual) {
        hard += time * PENALTY.toVerify * 0.5 + PENALTY.toVerifyFixed * 0.5;
        flags |= Flag.WidthToVerify;
      }
    }

    // ---- 4. surface
    const surface = E.surface[e]!;
    if (c.avoidRough) {
      if (surface === SurfaceClass.Rough) hard += time * (profile.mobility === 'wheelchair' ? 2 : profile.mobility === 'pushing' ? 1.5 : 1);
      else if (surface === SurfaceClass.Unknown && kind !== EdgeKind.Virtual) {
        hard += time * 0.15;
        flags |= Flag.SurfaceToVerify;
      }
    }

    // ---- 5. works and reports
    const light0 = conditions.light ?? (conditions.night ? 'night' : 'day');
    let closedBy: string | undefined;
    const work = this.works.get(e);
    if (work && workBindsNow(work, light0)) {
      const sensitive = c.stairs === 'forbid' || c.minSidewalk !== null;
      const access = workAccess(work);
      if (access === 'closed') closedBy = work.name || 'chantier'; // never traded against the detour cap
      else if (access === 'unknown') {
        flags |= Flag.Works;
        hard += time * (sensitive ? 4 : 2.5) + (sensitive ? 180 : 120);
      } else if (access === 'partial') {
        flags |= Flag.Works;
        hard += time * (sensitive ? 1.5 : 0.2) + (sensitive ? 90 : 20);
      } else hard += time * 0.1;
    }
    for (const r of this.reports.get(e) ?? []) {
      flags |= Flag.Reported;
      const weight = r.status === 'confirmed' ? 1 : 0.4;
      const relevantToProfile =
        (r.category === 'stairs' && c.stairs !== 'allow') ||
        ((r.category === 'narrow' || r.category === 'obstacle') && c.minSidewalk !== null) ||
        (r.category === 'uneven' && c.avoidRough) ||
        r.category === 'works';
      if (r.category === 'stairs' && c.stairs === 'forbid' && r.status === 'confirmed') forbidden = true;
      hard += weight * (relevantToProfile ? time * 1.5 + 60 : time * 0.1);
    }

    if (forbidden) return { forbidden, time, cost: Infinity, flags };
    if (closedBy) return { forbidden: true, time, cost: Infinity, flags, closedBy };

    // ---- 6. preferences
    const crit = profile.criteria;
    // in the heat a climb tires more, so shade cannot buy a steeper street (persona chaleur, RTE-013)
    const effortWeight = W(crit.effort) * (context.tired ? 2 : 1) * heatEffort;
    if (effortWeight > 0 && len > 0) {
      const effort = (profile.mobility === 'wheelchair' ? (fwd ? E.wheelAB[e]! : E.wheelBA[e]!) : fwd ? E.walkAB[e]! : E.walkBA[e]!) / 10;
      const extra = Math.max(0, effort - len); // flat-equivalent metres above the flat walk
      soft += (extra / this.speed) * effortWeight;
    }
    if (crit.accessibility > 0 && profile.extras.preferAccessPlan && E.accessPlan[e] === 1) soft -= time * 0.1;

    // natural light: twilight counts for half of the night-time lighting rule; shade only matters by day
    const light = conditions.light ?? (conditions.night ? 'night' : 'day');
    const darkness = light === 'night' ? 1 : light === 'twilight' ? 0.5 : 0;
    const safetyWeight = W(crit.safety);
    if (safetyWeight > 0) {
      const traffic = E.traffic[e]!;
      if (darkness < 1) {
        if (traffic === 3) soft += time * 0.4 * safetyWeight * (1 - darkness);
        else if (traffic === 2) soft += time * 0.12 * safetyWeight * (1 - darkness);
      }
      if (darkness > 0) {
        const lit = litClass(E.lit[e]!);
        if (lit === 'unlit') soft += time * 0.8 * safetyWeight * darkness;
        else if (lit === 'unknown') soft += time * 0.25 * safetyWeight * darkness;
        // in the dark, an empty street weighs more than a busy one (visible clues only)
        const empty = 1 - this.presence(e);
        soft += time * 0.5 * safetyWeight * darkness * empty;
        if (context.livelyStreets) soft += time * 0.3 * safetyWeight * darkness * empty;
      }
    }
    // after dark, a passage or traboule may be locked and is often empty: avoided unless nothing
    // else fits, like a park (Adam, 24/12: « sauf si c'est impossible »)
    if (darkness > 0 && this.passages()[e]) {
      hard += (time * 0.6 + 30) * darkness;
    } else if (darkness > 0 && (kind === EdgeKind.Path || kind === EdgeKind.Track)) {
      // footpaths and tracks: rarely anyone there after dark
      hard += time * 0.3 * darkness;
    }
    if (context.livelyStreets && darkness < 1) {
      const traffic = E.traffic[e]!;
      if (traffic <= 0) soft += time * 0.15 * (1 - darkness);
    }

    const envWeight = W(crit.environment);
    const t = conditions.weather?.apparentTemperature ?? null;
    if (envWeight > 0 && light === 'day') {
      const hot = t !== null && t >= HOT_APPARENT;
      // winter: bare deciduous trees give no shade, so tree cover is not sought (season rule)
      const shadeFactor = hot ? 0.6 : this.season === 'winter' ? 0 : 0.15;
      soft += time * (1 - E.shade[e]! / 100) * shadeFactor * envWeight;
      if (hot && E.heat[e]! === 3) soft += time * 0.25 * envWeight;
    }
    // cold (season rule): every minute outside weighs a little more, so the shorter way wins ties
    if (envWeight > 0 && this.season !== null && t !== null && t <= COLD_APPARENT) soft += time * 0.1 * envWeight;
    if (envWeight > 0) {
      const wet = (conditions.weather?.precipitation ?? 0) > 0.2;
      if (wet && surface === SurfaceClass.Rough) soft += time * 0.4 * envWeight;
      if (wet && stairs !== StairsInfo.None) soft += time * 0.3 * envWeight;
    }
    // stairs and the weather, for everyone (Adam, 24/12). Cold: steps may be icy or slippery, so
    // stairs count a little more. Heat: climbing stairs is an intense effort (about 7 to 9 METs
    // against 3 to 4 for level walking, Compendium of Physical Activities), and health advice in a
    // heatwave is to avoid intense effort, above all from 12 h to 18 h (sante.fr)
    // measured temperatures apply even with the season rules off; the winter guess needs them on
    if (stairs !== StairsInfo.None) {
      const cold = t !== null ? t <= COLD_APPARENT : this.season === 'winter';
      if (cold) soft += time * 0.4;
      if (light === 'day' && t !== null && t >= HOT_APPARENT) soft += time * (this.hour >= 12 && this.hour < 18 ? 0.8 : 0.4);
    }

    // green: parks and gardens count fully, street trees for half; parks only by day. In winter
    // (season rule on) only parks and gardens count: most street trees are bare (Adam, 31/12, RTE-016)
    const greenWeight = W(crit.green ?? 0);
    if (greenWeight > 0 && light === 'day') {
      const park = (E.park?.[e] ?? 0) / 100;
      const trees = this.season === 'winter' ? 0 : (E.shade[e]! / 100) * 0.5;
      const green = Math.max(park, trees);
      soft += time * (1 - green) * 0.3 * greenWeight;
    }
    // after dark, a park path may be closed: avoid it unless nothing else fits
    if (light !== 'day' && (E.park?.[e] ?? 0) >= 50) {
      hard += time * 0.6 + 30;
      flags |= Flag.ParkAtNight;
    }
    // discovery: a gentle pull towards streets that pass heritage places
    const discoveryWeight = W(crit.discovery ?? 0);
    if (discoveryWeight > 0) {
      const places = E.heritage?.[e] ?? 0;
      if (places > 0) soft -= Math.min(time * 0.35, 25 * Math.min(places, 3)) * discoveryWeight;
      else soft += time * 0.08 * discoveryWeight;
    }
    // calm: fewer busy roads, from the road hierarchy and speed limits
    const calmWeight = W(crit.calm ?? 0);
    if (calmWeight > 0) {
      const traffic = E.traffic[e]!;
      if (traffic === 3) soft += time * 0.45 * calmWeight;
      else if (traffic === 2) soft += time * 0.15 * calmWeight;
    }

    if (profile.extras.benches || context.needBreaks) {
      if (E.benches[e]! > 0) soft -= Math.min(time * 0.2, 20);
      else if (len > 120) soft += time * 0.15;
    }

    // RTE-001: pass by a usable toilet or a drinking-water point, within the detour limit
    if (this.amenities) {
      if (profile.extras.toilets && this.amenities.toilet.has(e)) soft -= Math.min(time * 0.5, 30);
      if (profile.extras.fountains && this.amenities.fountain.has(e)) soft -= Math.min(time * 0.5, 30);
    }

    // time weight: a strong time priority shrinks every preference
    const timeScale = [1.6, 1.2, 1, 0.6][crit.time]!;
    soft = Math.max(soft * timeScale * preferenceScale, -time * 0.5);
    const cost = Math.max(time * 0.3, time + hard + soft);
    return { forbidden, time, cost, flags };
  }
}
