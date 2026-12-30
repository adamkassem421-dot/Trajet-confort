/**
 * Turns a raw route into what the interface shows: figures, per-criterion scores with
 * their data coverage, a global score only when the data supports it, warnings,
 * step-by-step directions and the comparison that explains the recommendation.
 */
import { routeAmenities, type RouteAmenities } from './amenities';
import { CostModel, Flag, litClass, litDocumented, PASSAGE_NAME, workAccess, type CostInputs } from './cost';
import { edgeId, type Graph } from './graph';
import { haversine, LocalProjection, turnAngle, type LonLat } from './geo';
import { EdgeKind, SlopeSource, StairsInfo, SurfaceClass } from './network';
import type { RawRoute, RouteRole } from './router';
import { CRITERIA_LABELS, type Criteria } from './profiles';

export const RULESET_VERSION = '2026.12-v1';
export const SCORE_COVERAGE_THRESHOLD = 0.7;

/**
 * How much one metre of data counts towards the reliability that allows a score (RTE-005).
 * measured: surveyed by the Métropole (slopes, sidewalk widths); documented: mapped attribute
 * (OpenStreetMap lighting, surface; Métropole road hierarchy); modelled: derived from a model
 * over a long enough stretch (IGN altitude on ≥ 50 m, lighting from the street type);
 * estimated: the same model on a short stretch, where its error is of the order of the value;
 * unknown: nothing. An estimate is not worthless, but it never counts as documented.
 */
export const CONFIDENCE = { measured: 1, documented: 1, modelled: 0.5, estimated: 0.25, unknown: 0 } as const;

/** "78 % mesuré ou documenté, 20 % estimé": what the data behind a score is made of. Floored, so
 * a route with any estimated or unknown stretch never reads "100 %". */
export function dataMix(documented: number, estimated: number): string {
  const d = Math.floor(documented * 100);
  const e = Math.min(Math.floor(estimated * 100), 100 - d);
  // the part with no data at all is named too, so the shares never seem to leave a gap (CRIT-5)
  const u = Math.floor(Math.round(Math.max(0, 1 - documented - estimated) * 1000) / 10); // rounded first: 1 - 0.78 - 0.2 is 0.0199…
  return [`${d} % mesuré ou documenté`, e > 0 && `${e} % estimé`, u > 0 && `${u} % sans donnée`].filter(Boolean).join(', ');
}

export interface CriterionScore {
  key: keyof Criteria;
  label: string;
  /** 0-100, null when not computable */
  score: number | null;
  /** reliability of the data behind the score, 0-1: each metre weighted by CONFIDENCE */
  coverage: number;
  /** share of the route length where the data is measured or documented, 0-1 */
  documented: number;
  /** share of the route length where the data is modelled or estimated, 0-1 */
  estimated: number;
  weight: number;
  note: string;
}

export interface Warning {
  kind: 'stairs' | 'slope' | 'width' | 'works' | 'report' | 'surface' | 'night' | 'detour' | 'park';
  text: string;
  /** where on the route, as a point to show on the map */
  at?: LonLat;
}

/** Short words for each kind of point to check, so a card can say what the points are. */
export const WARNING_SHORT: Record<Warning['kind'], string> = {
  stairs: 'marches',
  slope: 'pente',
  width: 'largeur',
  works: 'chantier',
  report: 'signalement',
  surface: 'revêtement',
  night: 'éclairage',
  detour: 'détour',
  park: 'horaires du parc',
};

/** "chantier, pente": the distinct kinds of points to check, in order of appearance. */
export function warningKinds(warnings: Warning[]): string {
  return [...new Set(warnings.map((w) => WARNING_SHORT[w.kind]))].join(', ');
}

export interface Step {
  instruction: string;
  street: string;
  distance: number;
  at: LonLat;
  /** maneuver kind for icons and guidance */
  kind: 'depart' | 'straight' | 'left' | 'right' | 'slight-left' | 'slight-right' | 'stairs' | 'arrive';
}

export interface RouteSummary {
  id: string;
  role: RouteRole;
  title: string;
  edges: number[];
  coordinates: LonLat[];
  length: number;
  /** seconds */
  duration: number;
  climb: number;
  descent: number;
  /** steepest documented uphill in %, with where and from which source */
  steepestUp: {
    grade: number;
    source: 'measured' | 'estimated';
    at: LonLat;
    /** metres from the start to the middle of that street section, its length and street name */
    fromStart?: number;
    length?: number;
    street?: string;
  } | null;
  steepestDown: { grade: number; source: 'measured' | 'estimated'; at: LonLat } | null;
  /** flat-equivalent metres for this profile's mobility */
  effort: number;
  stairsVerified: number;
  stairsSuspected: number;
  narrowestSidewalk: number | null;
  roughLength: number;
  shadePercent: number;
  /** false at night and in winter (season rule on): tree shade is then neither sought nor offered
   * as an advantage (auditeur routage, RTE-007 ronde du 30/12) */
  shadeCounts: boolean;
  busyRoadLength: number;
  unlitLength: number;
  /** street lighting along the route, in metres: documented (OpenStreetMap), estimated from the street type, unknown */
  lighting: { documentedLit: number; documentedUnlit: number; estimatedLit: number; estimatedUnlit: number; unknown: number };
  benches: number;
  /** longest stretch of the route, in metres, with no bench on its street sections */
  longestWithoutBench: number;
  /** metres inside public parks and gardens */
  parkLength: number;
  /** heritage places within 40 m of the route, in walking order */
  heritage: { name: string; at: LonLat }[];
  criteria: CriterionScore[];
  /** toilets and drinking-water points reachable at most one street section off the route */
  amenities: RouteAmenities;
  globalScore: number | null;
  /** weighted reliability of the data (CONFIDENCE); a score needs SCORE_COVERAGE_THRESHOLD */
  globalCoverage: number;
  /** weighted share of the data that is measured or documented */
  globalDocumented: number;
  /** weighted share of the data that is modelled or estimated */
  globalEstimated: number;
  warnings: Warning[];
  steps: Step[];
  overDetourLimit: boolean;
  flags: number;
  works: { name: string; type: string }[];
  /** relative elevation profile: one point per section end */
  relief: ReliefPoint[];
}

export interface ReliefPoint {
  /** distance from start, m */
  d: number;
  /** elevation relative to the start, m */
  z: number;
  /** steepest gradient of the section just walked, % (signed: + uphill) */
  grade: number;
  /** where that figure comes from: the Métropole, the altitude model on a long enough piece, or a
   * short reading of the model that stays « à vérifier » (auditeur routage, RTE-008 ronde du 30/12) */
  source: 'measured' | 'estimated' | 'short';
  stairs: boolean;
  verify: boolean;
}

/** Title of the best route when nothing was personalised (UX-006). */
export const UNTOUCHED_BEST_TITLE = 'Le plus équilibré';

const ROLE_TITLES: Record<RouteRole, string> = {
  best: 'Le plus adapté à vous',
  fastest: 'Le plus rapide',
  // replaced by what the route really does better (see nameAlternatives); never shown as is
  alternative: 'Autre possibilité',
};

/**
 * What an alternative must do better than every other proposed route to earn a name.
 * Checked in this order; the first one that holds names the route. No advantage: the route is dropped.
 */
export const ALTERNATIVE_RULES: { title: string; holds: (r: RouteSummary, others: RouteSummary[], dark: boolean) => boolean }[] = [
  { title: 'Moins de marches', holds: (r, o) => o.every((x) => x.stairsVerified + x.stairsSuspected > r.stairsVerified + r.stairsSuspected) },
  { title: 'Le moins pentu', holds: (r, o) => o.every((x) => (x.steepestUp?.grade ?? 0) - (r.steepestUp?.grade ?? 0) >= 2) },
  { title: 'Le moins exigeant', holds: (r, o) => o.every((x) => x.effort > 0 && r.effort <= x.effort * 0.9) },
  { title: 'Moins de montée', holds: (r, o) => o.every((x) => x.climb - r.climb >= 10) },
  { title: 'Plus végétalisé', holds: (r, o, dark) => !dark && o.every((x) => r.parkLength - x.parkLength >= 150) },
  { title: 'Plus ombragé', holds: (r, o, dark) => !dark && r.shadeCounts && o.every((x) => r.shadePercent - x.shadePercent >= 10) },
  { title: 'Plus de patrimoine', holds: (r, o) => o.every((x) => r.heritage.length - x.heritage.length >= 2) },
  { title: 'Moins de grands axes', holds: (r, o) => o.every((x) => x.busyRoadLength - r.busyRoadLength >= 150) },
  { title: 'Moins de travaux', holds: (r, o) => o.every((x) => x.works.length > r.works.length) },
  { title: 'Plus de bancs', holds: (r, o) => o.every((x) => r.benches - x.benches >= 3) },
];

/**
 * Gives each alternative a name that its figures justify, and drops an alternative that does
 * nothing notably better than the other proposals.
 */
export function nameAlternatives(routes: RouteSummary[], dark: boolean): RouteSummary[] {
  const out: RouteSummary[] = [];
  for (const r of routes) {
    if (r.role !== 'alternative') {
      out.push(r);
      continue;
    }
    const others = routes.filter((x) => x !== r);
    const rule = ALTERNATIVE_RULES.find((k) => k.holds(r, others, dark) && !out.some((x) => x.title === k.title));
    if (rule) out.push({ ...r, title: rule.title });
  }
  return out;
}

const W = [0, 1, 2, 4];

export function summarize(g: Graph, raw: RawRoute, inputs: CostInputs, index: number): RouteSummary {
  const E = g.net.edges;
  const model = new CostModel(g, inputs);
  const { profile, conditions } = inputs;
  const coords: LonLat[] = [];
  let length = 0;
  let duration = 0;
  let climb = 0;
  let descent = 0;
  let effort = 0;
  let stairsVerified = 0;
  let stairsSuspected = 0;
  let narrowest: number | null = null;
  let roughLength = 0;
  let shadeWeighted = 0;
  let busy = 0;
  let unlit = 0;
  let benches = 0;
  let runWithoutBench = 0;
  let longestWithoutBench = 0;
  let parkLength = 0;
  let parkAtNight = 0;
  let parkAtNightWhere: { name?: string; fromStart: number } | null = null;
  let steepestUp: RouteSummary['steepestUp'] = null;
  let steepestDown: RouteSummary['steepestDown'] = null;
  // coverage accumulators (metres with documented data)
  let slopeKnown = 0; // confidence-weighted metres
  let slopeMeasured = 0;
  let slopeEstimated = 0;
  let surfaceKnown = 0;
  let widthKnown = 0;
  let trafficKnown = 0;
  let litKnown = 0;
  const lighting = { documentedLit: 0, documentedUnlit: 0, estimatedLit: 0, estimatedUnlit: 0, unknown: 0 };
  /** named passages walked: their night opening hours are not in the data (auditeur routage R1) */
  const passages = new Set<string>();
  /** unlit metres per street, so the warning can say where the dark part is (persona nuit N2) */
  type DarkPlace = { len: number; at: LonLat; fromStart: number; after?: string };
  const darkStreets = { documented: new Map<string, DarkPlace>(), estimated: new Map<string, DarkPlace>() };
  // the last named street walked, a landmark for a dark piece that has no name (persona nuit, TRUST-008)
  let lastNamed = '';
  /** the steepest estimated piece left out of the headline figure as too short to be reliable */
  let shortSteep: { grade: number; length: number; at: LonLat } | null = null;
  // the same for a short descent (verifier, RTE-008 tour 3: a short steep descent vanished in silence)
  let shortSteepDown: { grade: number; length: number; at: LonLat } | null = null;
  // unnamed dark pieces are grouped only while they follow each other, never added up across the trip
  let unnamedRun = '';
  let openSpaceUnknown = 0; // park paths and squares: no sidewalk to measure
  let accessOk = 0; // metres meeting all accessibility constraints with documented data
  const warnings: Warning[] = [];
  const worksSeen = new Map<string, { name: string; type: string }>();
  let flags = 0;
  const relief: ReliefPoint[] = [{ d: 0, z: 0, grade: 0, source: 'estimated', stairs: false, verify: false }];

  raw.edges.forEach((s, i) => {
    const e = edgeId(s);
    const fwd = s >= 0;
    const geom = g.edgeGeometry(s);
    if (i === 0) coords.push(geom[0]!);
    coords.push(...geom.slice(1));
    const len = E.length[e]! / 10;
    const mid = geom[Math.floor(geom.length / 2)]!;
    const ev = model.evaluate(e, fwd, 1);
    flags |= ev.flags;
    length += len;
    duration += ev.time;
    climb += (fwd ? E.climbAB[e]! : E.climbBA[e]!) / 10;
    descent += (fwd ? E.climbBA[e]! : E.climbAB[e]!) / 10;
    effort += (profile.mobility === 'wheelchair' ? (fwd ? E.wheelAB[e]! : E.wheelBA[e]!) : fwd ? E.walkAB[e]! : E.walkBA[e]!) / 10;

    const kind = E.kind[e]!;
    const src = E.slopeSource[e]!;
    if (src !== SlopeSource.None) {
      if (src === SlopeSource.GrandLyonMeasured) {
        slopeMeasured += len;
        slopeKnown += len * CONFIDENCE.measured;
      } else {
        slopeEstimated += len;
        slopeKnown += len * (len >= ESTIMATE_MIN_LENGTH ? CONFIDENCE.modelled : CONFIDENCE.estimated);
      }
      const measured = src === SlopeSource.GrandLyonMeasured;
      const doc = E.slopeDocumented[e]! / 10;
      // an altitude-model slope on a short piece or a rise smaller than the model's error is noise
      // (22 % on a flat square): it still counts in the routing, not in the headline figure. On a
      // street the Métropole measured, the headline is its figure; the altitude model only adds a
      // steeper value where it is trustworthy, and that value is labelled estimated, never
      // "measured" (auditeur routage R-004 : 25 % « mesurée » where the Métropole says 7 %).
      const rise = (fwd ? E.climbAB[e]! : E.climbBA[e]!) / 10;
      const fall = (fwd ? E.climbBA[e]! : E.climbAB[e]!) / 10;
      const modelUp = (fwd ? E.maxUpAB[e]! : E.maxUpBA[e]!) / 10;
      const modelDown = (fwd ? E.maxUpBA[e]! : E.maxUpAB[e]!) / 10;
      const modelTrustUp = len >= ESTIMATE_MIN_LENGTH && rise >= ESTIMATE_MIN_RISE;
      const modelTrustDown = len >= ESTIMATE_MIN_LENGTH && fall >= ESTIMATE_MIN_RISE;
      const docUp = measured && rise > fall ? doc : 0;
      const docDown = measured && fall > rise ? doc : 0;
      const up = Math.max(docUp, measured && !modelTrustUp ? 0 : modelUp);
      const down = Math.max(docDown, measured && !modelTrustDown ? 0 : modelDown);
      const trustUp = measured || modelTrustUp;
      const trustDown = measured || modelTrustDown;
      const upSource = measured && docUp > 0 && up === docUp ? 'measured' : 'estimated';
      const downSource = measured && docDown > 0 && down === docDown ? 'measured' : 'estimated';
      if (kind !== EdgeKind.Stairs && !modelTrustUp && (!measured || modelUp > up) && modelUp > (shortSteep?.grade ?? 0)) shortSteep = { grade: modelUp, length: len, at: mid };
      if (kind !== EdgeKind.Stairs && !modelTrustDown && (!measured || modelDown > down) && modelDown > (shortSteepDown?.grade ?? 0))
        shortSteepDown = { grade: modelDown, length: len, at: mid };
      if (kind !== EdgeKind.Stairs) {
        const head = headlineUp(g.net, e, fwd);
        if (head && (!steepestUp || head.grade > steepestUp.grade))
          steepestUp = { grade: head.grade, source: head.source, at: mid, fromStart: length - len / 2, length: len, street: E.name[e] ? g.net.names[E.name[e]!] || undefined : undefined };
        if (trustDown && (!steepestDown || down > steepestDown.grade)) steepestDown = { grade: down, source: downSource, at: mid };
      }
    }
    const stairs = E.stairs[e]!;
    if (stairs === StairsInfo.Verified) stairsVerified++;
    if (stairs === StairsInfo.Suspected) stairsSuspected++;
    const surface = E.surface[e]!;
    if (surface !== SurfaceClass.Unknown || kind === EdgeKind.Virtual) surfaceKnown += len;
    if (surface === SurfaceClass.Rough) roughLength += len;
    const sw = E.sidewalkMax[e]!;
    if (sw > 0) {
      widthKnown += len;
      narrowest = narrowest === null ? sw / 10 : Math.min(narrowest, sw / 10);
    } else if (kind === EdgeKind.Virtual) widthKnown += len;
    else if (kind === EdgeKind.Path || kind === EdgeKind.Track) openSpaceUnknown += len;
    shadeWeighted += (E.shade[e]! / 100) * len;
    const traffic = E.traffic[e]!;
    if (traffic >= 0) trafficKnown += len;
    if (traffic >= 2) busy += len;
    const lit = E.lit[e]!;
    const cls = litClass(lit);
    const documented = litDocumented(lit);
    // documented lighting counts fully, a model from the street type for half
    if (cls !== 'unknown') litKnown += len * (documented ? CONFIDENCE.documented : CONFIDENCE.modelled);
    if (cls === 'unlit') unlit += len;
    if (cls === 'unknown') lighting.unknown += len;
    else if (documented) lighting[cls === 'lit' ? 'documentedLit' : 'documentedUnlit'] += len;
    else lighting[cls === 'lit' ? 'estimatedLit' : 'estimatedUnlit'] += len;
    const streetName = (E.name[e] ? g.net.names[E.name[e]!] : '') || '';
    if (PASSAGE_NAME.test(streetName)) passages.add(streetName);
    if (cls === 'unlit') {
      const bucket = darkStreets[documented ? 'documented' : 'estimated'];
      const name = (E.name[e] ? g.net.names[E.name[e]!] : '') || '';
      if (!name && !unnamedRun) unnamedRun = `#${e}`;
      const key = name || unnamedRun;
      const seen = bucket.get(key);
      if (seen) seen.len += len;
      else bucket.set(key, { len, at: mid, fromStart: length - len / 2, after: name ? undefined : lastNamed || undefined });
      if (name) unnamedRun = '';
    } else unnamedRun = '';
    if (streetName) lastNamed = streetName;
    benches += E.benches[e]!;
    if (E.benches[e]! > 0) runWithoutBench = 0;
    else longestWithoutBench = Math.max(longestWithoutBench, (runWithoutBench += len));
    const parkShare = (E.park?.[e] ?? 0) / 100;
    parkLength += parkShare * len;
    if (ev.flags & Flag.ParkAtNight) {
      // where the first one is, so the warning can be acted on (persona nuit, ronde du 30/12)
      if (!parkAtNightWhere) parkAtNightWhere = { name: E.name[e] ? g.net.names[E.name[e]!] || undefined : undefined, fromStart: length - len / 2 };
      parkAtNight += len;
    }

    const ok =
      !(ev.flags & (Flag.StairsToVerify | Flag.SlopeToVerify | Flag.WidthToVerify | Flag.SurfaceToVerify)) &&
      !(profile.constraints.avoidRough && surface === SurfaceClass.Rough) &&
      !(profile.constraints.stairs !== 'allow' && stairs === StairsInfo.Verified);
    if (ok) accessOk += len;

    const prev = relief.at(-1)!;
    const sectionClimb = (fwd ? E.climbAB[e]! : E.climbBA[e]!) / 10;
    const sectionDescent = (fwd ? E.climbBA[e]! : E.climbAB[e]!) / 10;
    const upG = (fwd ? E.maxUpAB[e]! : E.maxUpBA[e]!) / 10;
    const downG = (fwd ? E.maxUpBA[e]! : E.maxUpAB[e]!) / 10;
    // the profile shows the same figure as the card (headlineUp); a reading the card would not
    // trust is still drawn, but named as a short estimate
    const uphill = sectionClimb >= sectionDescent;
    const head = kind === EdgeKind.Stairs ? null : headlineUp(g.net, e, uphill ? fwd : !fwd);
    relief.push({
      d: prev.d + len,
      z: prev.z + sectionClimb - sectionDescent,
      grade: (uphill ? 1 : -1) * (head ? head.grade : uphill ? upG : downG),
      source: head ? head.source : 'short',
      stairs: stairs !== StairsInfo.None,
      verify: (ev.flags & (Flag.StairsToVerify | Flag.SlopeToVerify | Flag.WidthToVerify)) !== 0,
    });

    const work = model.workOn(e);
    if (work && !worksSeen.has(work.id)) {
      worksSeen.set(work.id, { name: work.name, type: work.type });
      const access = workAccess(work);
      const what =
        access === 'unknown'
          ? 'rue fermée aux véhicules, passage à pied non précisé'
          : access === 'open'
            ? 'passage à pied maintenu'
            : work.type.toLowerCase();
      warnings.push({ kind: 'works', text: `Chantier : ${work.name} (${what})`, at: mid });
    }
    for (const r of model.reportsOn(e))
      warnings.push({ kind: 'report', text: `Signalement ${r.status === 'confirmed' ? 'confirmé' : 'à vérifier'} : ${REPORT_LABELS[r.category]}`, at: mid });
    if (ev.flags & Flag.StairsToVerify) warnings.push({ kind: 'stairs', text: `Marches possibles à vérifier${E.name[e] ? ` (${g.net.names[E.name[e]!]})` : ''}`, at: mid });
    if (ev.flags & Flag.SlopeToVerify) warnings.push({ kind: 'slope', text: `Pente à vérifier${E.name[e] ? ` (${g.net.names[E.name[e]!]})` : ''}`, at: mid });
  });

  // a short piece read steeper than the headline is not hidden: it is shown as uncertain
  const limit = profile.constraints.maxSlope ?? 8;
  const limitDown = profile.constraints.maxDown ?? limit;
  // a warning already placed at the same spot is enough; one elsewhere does not hide this one
  const nearSlopeWarning = (at: LonLat) => warnings.some((w) => w.kind === 'slope' && w.at && haversine(w.at, at) < 40);
  const shortLen = (m: number) => (m < 5 ? 'quelques mètres' : fmtDist(m));
  const short = shortSteep as { grade: number; length: number; at: LonLat } | null; // set inside the loop
  if (short && short.grade > Math.max(limit, (steepestUp as RouteSummary['steepestUp'])?.grade ?? 0) && !nearSlopeWarning(short.at))
    warnings.push({ kind: 'slope', text: `Pente estimée à ${fmtPct(short.grade)} sur un court passage (${shortLen(short.length)}), donnée peu fiable : à vérifier`, at: short.at });
  const shortDown = shortSteepDown as { grade: number; length: number; at: LonLat } | null;
  if (shortDown && shortDown.grade > Math.max(limitDown, (steepestDown as RouteSummary['steepestDown'])?.grade ?? 0) && !nearSlopeWarning(shortDown.at))
    warnings.push({ kind: 'slope', text: `Descente estimée à ${fmtPct(shortDown.grade)} sur un court passage (${shortLen(shortDown.length)}), donnée peu fiable : à vérifier`, at: shortDown.at });

  // group repeated "width to verify" into one warning with total length
  const widthUnknownLen = length - widthKnown - openSpaceUnknown;
  if (profile.constraints.minSidewalk !== null && widthUnknownLen > 30)
    warnings.push({ kind: 'width', text: `Largeur de trottoir non documentée sur ${fmtDist(widthUnknownLen)}` });
  if (profile.constraints.minSidewalk !== null && openSpaceUnknown > 30)
    warnings.push({ kind: 'width', text: `${fmtDist(openSpaceUnknown)} d’allées ou de chemins sans largeur connue (souvent larges, parfois en gravier)` });
  const dark = conditions.night || conditions.light === 'twilight';
  if (parkAtNight > 20) {
    const pw = parkAtNightWhere as { name?: string; fromStart: number } | null;
    const place = pw ? `${pw.name ? ` (${pw.name})` : ''}, à environ ${fmtDist(Math.round(pw.fromStart / 50) * 50)} du départ` : '';
    warnings.push({ kind: 'park', text: `${fmtDist(parkAtNight)} dans un parc ou un jardin${place} : vérifiez qu’il est encore ouvert à cette heure` });
  }
  const heritage = heritageAlong(g, coords);
  // the total stays first (one named street must not suggest the rest is lit), then the longest
  // dark street with its distance from the start, and a point on the map
  const darkWhere = (bucket: Map<string, DarkPlace>, total: number) => {
    const named = [...bucket.entries()].filter(([n]) => n).sort((a, b) => b[1].len - a[1].len)[0];
    const any = named ?? [...bucket.entries()].sort((a, b) => b[1].len - a[1].len)[0];
    if (!any) return { words: '', at: undefined as LonLat | undefined };
    const [key, v] = any;
    const name = key.startsWith('#') ? '' : key;
    const where = `à environ ${fmtDist(v.fromStart)} du départ`;
    // the whole dark length on one street is said once (night persona: « 70 m …, dont 70 m »)
    const all = fmtDist(v.len) === fmtDist(total);
    if (name) return { words: all ? ` : ${name}, ${where}` : `, dont ${fmtDist(v.len)} ${name}, ${where}`, at: v.at };
    const nameless = `sur une voie sans nom${v.after ? ` juste après ${v.after}` : ''}, ${where}`;
    return { words: all ? `, ${nameless}` : `, dont ${fmtDist(v.len)} ${nameless}`, at: v.at };
  };
  if (dark && lighting.documentedUnlit > 30) {
    const w = darkWhere(darkStreets.documented, lighting.documentedUnlit);
    warnings.push({ kind: 'night', text: `${fmtDist(lighting.documentedUnlit)} sans éclairage public selon OpenStreetMap${w.words}`, at: w.at });
  }
  if (dark && lighting.estimatedUnlit > 30) {
    const w = darkWhere(darkStreets.estimated, lighting.estimatedUnlit);
    warnings.push({ kind: 'night', text: `${fmtDist(lighting.estimatedUnlit)} probablement peu éclairés (estimation d’après le type de voie)${w.words}`, at: w.at });
  }
  if (dark && passages.size > 0) {
    const list = [...passages].slice(0, 3).join(', ');
    warnings.push({ kind: 'night', text: `${list}${passages.size > 3 ? ' et d’autres passages' : ''} : horaires d’ouverture la nuit inconnus, certains passages ferment` });
  }
  if (raw.overDetourLimit)
    warnings.push({ kind: 'detour', text: 'Vos contraintes obligatoires imposent un détour plus long que votre limite habituelle.' });

  // ---- criterion scores
  const L = Math.max(length, 1);
  const crit = profile.criteria;
  const criteria: CriterionScore[] = [];
  const effortRatio = length / Math.max(effort, 1);
  criteria.push({
    key: 'effort',
    label: CRITERIA_LABELS.effort,
    score: clamp(Math.round(100 * Math.min(1, effortRatio) ** 2)),
    coverage: slopeKnown / L,
    documented: slopeMeasured / L,
    estimated: slopeEstimated / L,
    weight: crit.effort,
    note: `${Math.round(climb)} m de montée, effort équivalent à ${fmtDist(effort)} sur le plat`,
  });
  const widthNeeded = profile.constraints.minSidewalk !== null ? widthKnown : L;
  const accessCoverage = Math.min(slopeKnown, surfaceKnown, widthNeeded) / L;
  const accessDocumented = Math.min(slopeMeasured, surfaceKnown, widthNeeded) / L;
  criteria.push({
    key: 'accessibility',
    label: CRITERIA_LABELS.accessibility,
    score: clamp(Math.round((100 * accessOk) / L)),
    coverage: accessCoverage,
    documented: accessDocumented,
    estimated: Math.min(slopeMeasured + slopeEstimated, surfaceKnown, widthNeeded) / L - accessDocumented,
    weight: crit.accessibility,
    note:
      stairsVerified + stairsSuspected === 0
        ? 'Aucune marche connue sur le trajet'
        : `${plural(stairsVerified, 'escalier connu', 'escaliers connus')}, ${plural(stairsSuspected, 'passage', 'passages')} avec marches possibles`,
  });
  if (dark) {
    const documentedPct = Math.round((100 * (lighting.documentedLit + lighting.documentedUnlit)) / L);
    criteria.push({
      key: 'safety',
      label: 'Éclairage',
      score: litKnown > 0 ? clamp(Math.round(100 * (1 - unlit / L))) : null,
      coverage: litKnown / L, // a model from the street type counts for half
      documented: (lighting.documentedLit + lighting.documentedUnlit) / L,
      estimated: (lighting.estimatedLit + lighting.estimatedUnlit) / L,
      weight: crit.safety,
      note: `${conditions.night ? 'De nuit' : 'Au crépuscule'} : éclairage documenté sur ${documentedPct} % du trajet (OpenStreetMap), estimé ailleurs. Un passage éclairé n’est pas une garantie de sécurité.`,
    });
  } else {
    criteria.push({
      key: 'safety',
      label: 'Rues calmes',
      score: clamp(Math.round(100 * (1 - busy / L))),
      coverage: trafficKnown / L,
      documented: trafficKnown / L,
      estimated: 0,
      weight: crit.safety,
      note: `${fmtDist(busy)} le long de voies à circulation importante`,
    });
  }
  const shadePct = Math.round((100 * shadeWeighted) / L);
  criteria.push({
    key: 'environment',
    label: CRITERIA_LABELS.environment,
    score: dark ? null : clamp(Math.round(40 + 0.6 * shadePct)),
    coverage: dark ? 0 : conditions.weather ? 1 : 0.8,
    documented: dark ? 0 : conditions.weather ? 1 : 0.8,
    estimated: 0,
    weight: dark ? 0 : crit.environment,
    note: dark ? 'L’ombre ne compte pas après le coucher du soleil' : `${shadePct} % à l’ombre des arbres`,
  });
  if (crit.green > 0) {
    const greenPct = Math.round((100 * (parkLength + 0.5 * shadeWeighted)) / L);
    criteria.push({
      key: 'green',
      label: CRITERIA_LABELS.green,
      score: dark ? null : clamp(Math.round(30 + 1.2 * greenPct)),
      coverage: dark ? 0 : 1,
      documented: dark ? 0 : 1,
      estimated: 0,
      weight: dark ? 0 : crit.green,
      note: dark ? 'Les parcs ne comptent pas après la tombée de la nuit' : `${fmtDist(parkLength)} dans des parcs ou jardins, ${Math.round((100 * shadeWeighted) / L)} % sous des arbres`,
    });
  }
  if (crit.discovery > 0) {
    criteria.push({
      key: 'discovery',
      label: CRITERIA_LABELS.discovery,
      score: clamp(Math.round(35 + 15 * heritage.length)),
      coverage: 1,
      documented: 1,
      estimated: 0,
      weight: crit.discovery,
      note: heritage.length ? `${plural(heritage.length, 'lieu du patrimoine', 'lieux du patrimoine')} à moins de 40 m du trajet` : 'Aucun lieu du patrimoine répertorié près du trajet',
    });
  }
  if (crit.calm > 0) {
    criteria.push({
      key: 'calm',
      label: CRITERIA_LABELS.calm,
      score: clamp(Math.round(100 * (1 - busy / L))),
      coverage: trafficKnown / L,
      documented: trafficKnown / L,
      estimated: 0,
      weight: crit.calm,
      note: `${fmtDist(busy)} le long de voies passantes (hiérarchie des voies, pas une mesure du bruit)`,
    });
  }
  criteria.push({
    key: 'time',
    label: CRITERIA_LABELS.time,
    score: null, // filled relative to the fastest route by compareRoutes
    coverage: 1,
    documented: 1,
    estimated: 0,
    weight: crit.time,
    note: `${fmtDuration(duration)} à ${profile.pace.toLocaleString('fr-FR')} km/h`,
  });

  const steps = buildSteps(g, raw.edges);

  return {
    id: `r${index}`,
    role: raw.role,
    title: ROLE_TITLES[raw.role],
    edges: raw.edges,
    coordinates: coords,
    length,
    duration,
    climb,
    descent,
    steepestUp,
    steepestDown,
    effort,
    stairsVerified,
    stairsSuspected,
    narrowestSidewalk: narrowest,
    roughLength,
    shadePercent: shadePct,
    shadeCounts: !dark && model.season !== 'winter',
    busyRoadLength: busy,
    unlitLength: unlit,
    lighting,
    parkLength,
    heritage,
    benches,
    longestWithoutBench,
    criteria,
    amenities: routeAmenities(g, raw.edges, conditions.when),
    globalScore: null,
    globalCoverage: 0,
    globalDocumented: 0,
    globalEstimated: 0,
    warnings: dedupe(warnings),
    steps,
    overDetourLimit: raw.overDetourLimit,
    flags,
    works: [...worksSeen.values()],
    relief,
  };
}

/** Fills the time score and the global score once all routes are known. */
export function compareRoutes(routes: RouteSummary[]): RouteSummary[] {
  const fastest = Math.min(...routes.map((r) => r.duration));
  for (const r of routes) {
    const t = r.criteria.find((c) => c.key === 'time')!;
    t.score = clamp(Math.round(100 * (fastest / r.duration) ** 3));
    let weighted = 0;
    let weightSum = 0;
    let coveredWeight = 0;
    let documentedWeight = 0;
    let estimatedWeight = 0;
    for (const c of r.criteria) {
      const w = W[c.weight]!;
      if (w === 0) continue;
      weightSum += w;
      coveredWeight += w * c.coverage;
      documentedWeight += w * c.documented;
      estimatedWeight += w * c.estimated;
      if (c.score !== null) weighted += w * c.score * c.coverage;
    }
    r.globalCoverage = weightSum ? coveredWeight / weightSum : 0;
    r.globalDocumented = weightSum ? documentedWeight / weightSum : 0;
    r.globalEstimated = weightSum ? estimatedWeight / weightSum : 0;
    r.globalScore = r.globalCoverage >= SCORE_COVERAGE_THRESHOLD && coveredWeight > 0 ? Math.round(weighted / coveredWeight) : null;
  }
  return routes;
}

/** Plain-language reasons why route `r` differs from `ref`. */
export function explainDifference(r: RouteSummary, ref: RouteSummary): string[] {
  const out: string[] = [];
  const dt = Math.round((r.duration - ref.duration) / 60);
  if (dt > 0) out.push(`${dt} min de plus que « ${ref.title.toLowerCase()} »`);
  if (dt < 0) out.push(`${-dt} min de moins que « ${ref.title.toLowerCase()} »`);
  const dClimb = Math.round(ref.climb - r.climb);
  if (dClimb >= 5) out.push(`${dClimb} m de montée en moins`);
  if (dClimb <= -5) out.push(`${-dClimb} m de montée en plus`);
  const effortGain = ref.effort > 0 ? Math.round(100 * (1 - r.effort / ref.effort)) : 0;
  if (effortGain >= 5) out.push(`environ ${effortGain} % d’effort en moins`);
  if (effortGain <= -5) out.push(`environ ${-effortGain} % d’effort en plus`);
  if (r.steepestUp && ref.steepestUp && ref.steepestUp.grade - r.steepestUp.grade >= 2)
    out.push(`pente la plus raide ${fmtPct(r.steepestUp.grade)} au lieu de ${fmtPct(ref.steepestUp.grade)}`);
  const stairsDiff = ref.stairsVerified + ref.stairsSuspected - (r.stairsVerified + r.stairsSuspected);
  if (stairsDiff > 0) out.push(`évite ${plural(stairsDiff, 'passage')} avec marches`);
  if (r.shadeCounts && ref.shadeCounts && r.shadePercent - ref.shadePercent >= 10) out.push(`${r.shadePercent} % à l’ombre au lieu de ${ref.shadePercent} %`);
  if (r.parkLength - ref.parkLength >= 150) out.push(`${fmtDist(r.parkLength - ref.parkLength)} de plus dans des parcs ou jardins`);
  if (r.heritage.length - ref.heritage.length >= 2) out.push(`${plural(r.heritage.length - ref.heritage.length, 'lieu du patrimoine', 'lieux du patrimoine')} de plus sur le chemin`);
  if (ref.busyRoadLength - r.busyRoadLength >= 100) out.push(`${fmtDist(ref.busyRoadLength - r.busyRoadLength)} de moins le long de grands axes`);
  if (ref.unlitLength - r.unlitLength >= 50) out.push(`${fmtDist(ref.unlitLength - r.unlitLength)} de moins sur des passages probablement peu éclairés`);
  if (ref.roughLength - r.roughLength >= 50) out.push(`${fmtDist(ref.roughLength - r.roughLength)} de pavés ou sols irréguliers en moins`);
  return out;
}

/** Heritage places within 40 m of the route, in the order they are passed. */
export function heritageAlong(g: Graph, coords: LonLat[]): { name: string; at: LonLat }[] {
  const list = g.net.pois.heritage ?? [];
  if (list.length === 0 || coords.length === 0) return [];
  const out: { name: string; at: LonLat; i: number }[] = [];
  const lons = coords.map((c) => c[0]);
  const lats = coords.map((c) => c[1]);
  const pad = 0.0006;
  const box = [Math.min(...lons) - pad, Math.min(...lats) - pad, Math.max(...lons) + pad, Math.max(...lats) + pad];
  for (const h of list) {
    if (h.lon < box[0]! || h.lon > box[2]! || h.lat < box[1]! || h.lat > box[3]!) continue;
    let best = Infinity;
    let at = 0;
    for (let i = 0; i < coords.length; i++) {
      const d = haversine(coords[i]!, [h.lon, h.lat]);
      if (d < best) {
        best = d;
        at = i;
      }
    }
    if (best <= 40 && !out.some((o) => o.name === h.name)) out.push({ name: h.name, at: [h.lon, h.lat], i: at });
  }
  return out.sort((a, b) => a.i - b.i).map(({ name, at }) => ({ name, at }));
}

/* ---------- directions ---------- */

function buildSteps(g: Graph, edges: number[]): Step[] {
  const E = g.net.edges;
  const steps: Step[] = [];
  if (edges.length === 0) return steps;
  const proj = new LocalProjection(g.lon[0]!, g.lat[0]!);
  const nameOf = (s: number) => g.net.names[E.name[edgeId(s)]!] || '';
  const first = g.edgeGeometry(edges[0]!);
  let current: Step = { instruction: '', street: nameOf(edges[0]!), distance: 0, at: first[0]!, kind: 'depart' };
  const heading = startHeading(proj, edges.slice(0, 12).flatMap((e, i) => (i === 0 ? g.edgeGeometry(e) : g.edgeGeometry(e).slice(1))).slice(0, 40));
  const towards = heading === null ? '' : ` vers le ${heading}`;
  current.instruction = current.street ? `Partez${towards} par ${current.street}` : `Partez${towards}`;
  for (let i = 0; i < edges.length; i++) {
    const s = edges[i]!;
    const e = edgeId(s);
    const geom = g.edgeGeometry(s);
    current.distance += E.length[e]! / 10;
    const next = edges[i + 1];
    if (next === undefined) break;
    const ng = g.edgeGeometry(next);
    const a = proj.toXY(geom.at(-2) ?? geom[0]!);
    const b = proj.toXY(geom.at(-1)!);
    const c = proj.toXY(ng[1] ?? ng[0]!);
    const angle = turnAngle(a, b, c);
    const nextName = nameOf(next);
    const nextStairs = E.stairs[edgeId(next)] === StairsInfo.Verified && E.stairs[e] !== StairsInfo.Verified;
    const nameChanged = nextName !== current.street;
    const turn = Math.abs(angle) >= 30;
    if (nextStairs || (nameChanged && (turn || nextName)) || Math.abs(angle) >= 60) {
      steps.push(current);
      const kind: Step['kind'] = nextStairs
        ? 'stairs'
        : angle >= 60
          ? 'left'
          : angle <= -60
            ? 'right'
            : angle >= 30
              ? 'slight-left'
              : angle <= -30
                ? 'slight-right'
                : 'straight';
      const verb = {
        stairs: 'Prenez l’escalier',
        left: 'Tournez à gauche',
        right: 'Tournez à droite',
        'slight-left': 'Serrez à gauche',
        'slight-right': 'Serrez à droite',
        straight: 'Continuez tout droit',
        depart: 'Partez',
        arrive: 'Arrivée',
      }[kind];
      current = {
        instruction: nextName ? `${verb} ${kind === 'stairs' ? '' : 'sur '}${nextName}`.replace('  ', ' ') : verb,
        street: nextName,
        distance: 0,
        at: geom.at(-1)!,
        kind,
      };
    }
  }
  steps.push(current);
  const last = g.edgeGeometry(edges.at(-1)!);
  steps.push({ instruction: 'Vous êtes à destination', street: '', distance: 0, at: last.at(-1)!, kind: 'arrive' });
  // merge tiny steps into the previous one to avoid noise
  return steps.filter((s, i) => i === 0 || s.kind === 'arrive' || s.kind === 'stairs' || s.distance >= 15 || steps[i + 1]?.kind === 'arrive');
}

/** Estimated slopes on pieces shorter than this (m) are left out of the steepest-slope figure:
 * with about 1 m of altitude error at each end, a 23 m piece can read 20 % on a flat square. */
export const ESTIMATE_MIN_LENGTH = 50;
/** …and so are those rising less than this (m), about the error of the altitude model. */
export const ESTIMATE_MIN_RISE = 1.5;

const COMPASS = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest'];

/** Compass direction of the first ~30 m (the phone's map is not always north-up). */
export function startHeading(proj: LocalProjection, points: LonLat[]): string | null {
  if (points.length < 2) return null;
  const a = proj.toXY(points[0]!);
  let b = a;
  for (const p of points.slice(1)) {
    b = proj.toXY(p);
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) >= 30) break;
  }
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  if (Math.hypot(dx, dy) < 5) return null;
  const deg = ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360; // 0 = north, clockwise
  return COMPASS[Math.round(deg / 45) % 8]!;
}

/* ---------- formatting ---------- */

export const REPORT_LABELS: Record<string, string> = {
  stairs: 'marche ou escalier',
  uneven: 'sol abîmé ou irrégulier',
  obstacle: 'obstacle sur le trottoir',
  narrow: 'trottoir trop étroit',
  works: 'travaux',
  lift: 'ascenseur en panne',
  dark: 'rue sombre la nuit',
  bench: 'banc absent ou cassé',
};

/** "1 escalier", "3 escaliers": French plural for a count. */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n >= 2 ? many : one}`;
}

export function fmtDist(m: number): string {
  return m >= 1000 ? `${(m / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} km` : `${Math.round(m / 10) * 10} m`;
}

export function fmtDuration(s: number): string {
  const min = Math.ceil(s / 60);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
}

export function fmtPct(p: number): string {
  return `${p.toLocaleString('fr-FR', { maximumFractionDigits: 0 })} %`;
}

function clamp(v: number) {
  return Math.max(0, Math.min(100, v));
}

function dedupe(ws: Warning[]): Warning[] {
  const seen = new Set<string>();
  return ws.filter((w) => (seen.has(w.text) ? false : (seen.add(w.text), true)));
}

export { haversine };

/** Climb worth knowing before choosing: below this, the card says nothing about relief. */
export const RELIEF_LINE_MIN_CLIMB = 15;

/**
 * One line for the route card that says how much the route climbs, where its steepest
 * stretch is and how many passages have steps (§100–101). The steepest stretch is located
 * only from street-section data (it is null when no section is reliable enough), and an
 * estimated slope says so. Returns null when there is nothing decisive to say.
 */
export function reliefLine(r: Pick<RouteSummary, 'climb' | 'steepestUp' | 'stairsVerified' | 'stairsSuspected'>): string | null {
  const parts: string[] = [];
  const s = r.steepestUp;
  const steep = s && s.grade >= 5 ? s : null;
  if (r.climb >= RELIEF_LINE_MIN_CLIMB || steep) {
    let text = `Montée de ${Math.round(r.climb)} m`;
    if (steep) {
      const where =
        steep.fromStart === undefined ? '' : steep.fromStart < 50 ? ', dès le départ' : `, à environ ${(Math.round(steep.fromStart / 50) * 50).toLocaleString("fr-FR")} m du départ`;
      text += ` ; passage le plus raide ${fmtPct(steep.grade)}${steep.source === 'estimated' ? ' (estimée)' : ''}${steep.street ? `, ${steep.street}` : ''}${where}`;
    }
    parts.push(text);
  }
  if (r.stairsVerified > 0) parts.push(r.stairsVerified === 1 ? '1 passage avec marches' : `${r.stairsVerified} passages avec marches`);
  if (r.stairsSuspected > 0) parts.push(r.stairsSuspected === 1 ? '1 passage avec marches possibles' : `${r.stairsSuspected} passages avec marches possibles`);
  return parts.length ? `${parts.join(' · ')}.` : null;
}

/**
 * The climbing slope of one street as the route card shows it (« pente max »), in %, or null when
 * the figure is not trustworthy enough to show (a short piece or a rise within the altitude
 * model's error). Shared by the summary and the gentlest-route search, so both judge a street by
 * the same figure (auditeur routage, RTE-013).
 */
export function headlineUp(net: Graph['net'], e: number, fwd: boolean): { grade: number; source: 'measured' | 'estimated' } | null {
  const E = net.edges;
  const src = E.slopeSource[e]!;
  if (src === SlopeSource.None || E.kind[e] === EdgeKind.Stairs) return null;
  const len = E.length[e]! / 10;
  const measured = src === SlopeSource.GrandLyonMeasured;
  const doc = E.slopeDocumented[e]! / 10;
  const rise = (fwd ? E.climbAB[e]! : E.climbBA[e]!) / 10;
  const fall = (fwd ? E.climbBA[e]! : E.climbAB[e]!) / 10;
  const modelUp = (fwd ? E.maxUpAB[e]! : E.maxUpBA[e]!) / 10;
  const modelTrust = len >= ESTIMATE_MIN_LENGTH && rise >= ESTIMATE_MIN_RISE;
  const docUp = measured && rise > fall ? doc : 0;
  const up = Math.max(docUp, measured && !modelTrust ? 0 : modelUp);
  if (!(measured || modelTrust)) return null;
  // « mesurée » only for the Métropole's own figure: on a descent docUp is 0, which is not a figure
  // the Métropole gives (auditeur routage, RTE-008 ronde du 30/12)
  return { grade: up, source: measured && docUp > 0 && up === docUp ? 'measured' : 'estimated' };
}
