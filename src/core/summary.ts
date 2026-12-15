/**
 * Turns a raw route into what the interface shows: figures, per-criterion scores with
 * their data coverage, a global score only when the data supports it, warnings,
 * step-by-step directions and the comparison that explains the recommendation.
 */
import { CostModel, Flag, type CostInputs } from './cost';
import { edgeId, type Graph } from './graph';
import { haversine, LocalProjection, turnAngle, type LonLat } from './geo';
import { EdgeKind, SlopeSource, StairsInfo, SurfaceClass } from './network';
import type { RawRoute, RouteRole } from './router';
import { CRITERIA_LABELS, type Criteria } from './profiles';

export const RULESET_VERSION = '2026.12-v1';
export const SCORE_COVERAGE_THRESHOLD = 0.7;

export interface CriterionScore {
  key: keyof Criteria;
  label: string;
  /** 0-100, null when not computable */
  score: number | null;
  /** share of the route length where the data needed is documented, 0-1 */
  coverage: number;
  weight: number;
  note: string;
}

export interface Warning {
  kind: 'stairs' | 'slope' | 'width' | 'works' | 'report' | 'surface' | 'night' | 'detour';
  text: string;
  /** where on the route, as a point to show on the map */
  at?: LonLat;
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
  steepestUp: { grade: number; source: 'measured' | 'estimated'; at: LonLat } | null;
  steepestDown: { grade: number; source: 'measured' | 'estimated'; at: LonLat } | null;
  /** flat-equivalent metres for this profile's mobility */
  effort: number;
  stairsVerified: number;
  stairsSuspected: number;
  narrowestSidewalk: number | null;
  roughLength: number;
  shadePercent: number;
  busyRoadLength: number;
  unlitLength: number;
  benches: number;
  criteria: CriterionScore[];
  globalScore: number | null;
  globalCoverage: number;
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
  stairs: boolean;
  verify: boolean;
}

const ROLE_TITLES: Record<RouteRole, string> = {
  best: 'Le plus adapté à vous',
  fastest: 'Le plus rapide',
  alternative: 'Autre possibilité',
};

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
  let steepestUp: RouteSummary['steepestUp'] = null;
  let steepestDown: RouteSummary['steepestDown'] = null;
  // coverage accumulators (metres with documented data)
  let slopeKnown = 0;
  let surfaceKnown = 0;
  let widthKnown = 0;
  let trafficKnown = 0;
  let litKnown = 0;
  /** the steepest estimated piece left out of the headline figure as too short to be reliable */
  let shortSteep: { grade: number; length: number; at: LonLat } | null = null;
  let openSpaceUnknown = 0; // park paths and squares: no sidewalk to measure
  let accessOk = 0; // metres meeting all accessibility constraints with documented data
  const warnings: Warning[] = [];
  const worksSeen = new Map<string, { name: string; type: string }>();
  let flags = 0;
  const relief: ReliefPoint[] = [{ d: 0, z: 0, grade: 0, stairs: false, verify: false }];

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
      slopeKnown += len;
      const source = src === SlopeSource.GrandLyonMeasured ? 'measured' : 'estimated';
      const doc = E.slopeDocumented[e]! / 10;
      const up = Math.max((fwd ? E.maxUpAB[e]! : E.maxUpBA[e]!) / 10, src === SlopeSource.GrandLyonMeasured && (fwd ? E.climbAB[e]! : E.climbBA[e]!) > (fwd ? E.climbBA[e]! : E.climbAB[e]!) ? doc : 0);
      const down = Math.max((fwd ? E.maxUpBA[e]! : E.maxUpAB[e]!) / 10, src === SlopeSource.GrandLyonMeasured && (fwd ? E.climbBA[e]! : E.climbAB[e]!) > (fwd ? E.climbAB[e]! : E.climbBA[e]!) ? doc : 0);
      // an estimated slope on a short piece or a rise smaller than the altitude model's error is
      // noise (22 % on a flat square): it still counts in the routing, not in the headline figure
      const rise = (fwd ? E.climbAB[e]! : E.climbBA[e]!) / 10;
      const fall = (fwd ? E.climbBA[e]! : E.climbAB[e]!) / 10;
      const trustUp = source === 'measured' || (len >= ESTIMATE_MIN_LENGTH && rise >= ESTIMATE_MIN_RISE);
      const trustDown = source === 'measured' || (len >= ESTIMATE_MIN_LENGTH && fall >= ESTIMATE_MIN_RISE);
      if (kind !== EdgeKind.Stairs && !trustUp && up > (shortSteep?.grade ?? 0)) shortSteep = { grade: up, length: len, at: mid };
      if (kind !== EdgeKind.Stairs) {
        if (trustUp && (!steepestUp || up > steepestUp.grade)) steepestUp = { grade: up, source, at: mid };
        if (trustDown && (!steepestDown || down > steepestDown.grade)) steepestDown = { grade: down, source, at: mid };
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
    if (lit !== 0) litKnown += len;
    if (lit === 2) unlit += len;
    benches += E.benches[e]!;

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
    relief.push({
      d: prev.d + len,
      z: prev.z + sectionClimb - sectionDescent,
      grade: sectionClimb >= sectionDescent ? upG : -downG,
      stairs: stairs !== StairsInfo.None,
      verify: (ev.flags & (Flag.StairsToVerify | Flag.SlopeToVerify | Flag.WidthToVerify)) !== 0,
    });

    const work = model.workOn(e);
    if (work && !worksSeen.has(work.id)) {
      worksSeen.set(work.id, { name: work.name, type: work.type });
      warnings.push({ kind: 'works', text: `Chantier : ${work.name} (${work.type.toLowerCase()})`, at: mid });
    }
    for (const r of model.reportsOn(e))
      warnings.push({ kind: 'report', text: `Signalement ${r.status === 'confirmed' ? 'confirmé' : 'à vérifier'} : ${REPORT_LABELS[r.category]}`, at: mid });
    if (ev.flags & Flag.StairsToVerify) warnings.push({ kind: 'stairs', text: `Marches possibles à vérifier${E.name[e] ? ` (${g.net.names[E.name[e]!]})` : ''}`, at: mid });
    if (ev.flags & Flag.SlopeToVerify) warnings.push({ kind: 'slope', text: `Pente à vérifier${E.name[e] ? ` (${g.net.names[E.name[e]!]})` : ''}`, at: mid });
  });

  // a short piece read steeper than the headline is not hidden: it is shown as uncertain
  const limit = profile.constraints.maxSlope ?? 8;
  const short = shortSteep as { grade: number; length: number; at: LonLat } | null; // set inside the loop
  if (short && short.grade > Math.max(limit, (steepestUp as RouteSummary['steepestUp'])?.grade ?? 0) && !warnings.some((w) => w.kind === 'slope'))
    warnings.push({ kind: 'slope', text: `Pente estimée à ${fmtPct(short.grade)} sur un court passage (${fmtDist(short.length)}), donnée peu fiable : à vérifier`, at: short.at });

  // group repeated "width to verify" into one warning with total length
  const widthUnknownLen = length - widthKnown - openSpaceUnknown;
  if (profile.constraints.minSidewalk !== null && widthUnknownLen > 30)
    warnings.push({ kind: 'width', text: `Largeur de trottoir non documentée sur ${fmtDist(widthUnknownLen)}` });
  if (profile.constraints.minSidewalk !== null && openSpaceUnknown > 30)
    warnings.push({ kind: 'width', text: `${fmtDist(openSpaceUnknown)} d’allées ou de chemins sans largeur connue (souvent larges, parfois en gravier)` });
  if (conditions.night && unlit > 30) warnings.push({ kind: 'night', text: `${fmtDist(unlit)} probablement peu éclairés (estimation)` });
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
    weight: crit.effort,
    note: `${Math.round(climb)} m de montée, effort équivalent à ${fmtDist(effort)} sur le plat`,
  });
  const accessCoverage = Math.min(slopeKnown, surfaceKnown, profile.constraints.minSidewalk !== null ? widthKnown : L) / L;
  criteria.push({
    key: 'accessibility',
    label: CRITERIA_LABELS.accessibility,
    score: clamp(Math.round((100 * accessOk) / L)),
    coverage: accessCoverage,
    weight: crit.accessibility,
    note:
      stairsVerified + stairsSuspected === 0
        ? 'Aucune marche connue sur le trajet'
        : `${plural(stairsVerified, 'escalier connu', 'escaliers connus')}, ${plural(stairsSuspected, 'passage', 'passages')} avec marches possibles`,
  });
  if (conditions.night) {
    criteria.push({
      key: 'safety',
      label: CRITERIA_LABELS.safety,
      score: litKnown > 0 ? clamp(Math.round(100 * (1 - unlit / L))) : null,
      coverage: (litKnown / L) * 0.5, // lighting is only estimated: counts for half
      weight: crit.safety,
      note: 'De nuit : éclairage estimé d’après le type de voie (pas de donnée officielle)',
    });
  } else {
    criteria.push({
      key: 'safety',
      label: CRITERIA_LABELS.safety,
      score: clamp(Math.round(100 * (1 - busy / L))),
      coverage: trafficKnown / L,
      weight: crit.safety,
      note: `${fmtDist(busy)} le long de voies à circulation importante`,
    });
  }
  const shadePct = Math.round((100 * shadeWeighted) / L);
  criteria.push({
    key: 'environment',
    label: CRITERIA_LABELS.environment,
    score: conditions.night ? null : clamp(Math.round(40 + 0.6 * shadePct)),
    coverage: conditions.night ? 0 : conditions.weather ? 1 : 0.8,
    weight: conditions.night ? 0 : crit.environment,
    note: conditions.night ? 'Non pris en compte la nuit' : `${shadePct} % à l’ombre des arbres`,
  });
  criteria.push({
    key: 'time',
    label: CRITERIA_LABELS.time,
    score: null, // filled relative to the fastest route by compareRoutes
    coverage: 1,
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
    busyRoadLength: busy,
    unlitLength: unlit,
    benches,
    criteria,
    globalScore: null,
    globalCoverage: 0,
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
    for (const c of r.criteria) {
      const w = W[c.weight]!;
      if (w === 0) continue;
      weightSum += w;
      coveredWeight += w * c.coverage;
      if (c.score !== null) weighted += w * c.score * c.coverage;
    }
    r.globalCoverage = weightSum ? coveredWeight / weightSum : 0;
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
  if (r.shadePercent - ref.shadePercent >= 10) out.push(`${r.shadePercent} % à l’ombre au lieu de ${ref.shadePercent} %`);
  if (ref.busyRoadLength - r.busyRoadLength >= 100) out.push(`${fmtDist(ref.busyRoadLength - r.busyRoadLength)} de moins le long de grands axes`);
  if (ref.unlitLength - r.unlitLength >= 50) out.push(`${fmtDist(ref.unlitLength - r.unlitLength)} de moins sur des passages probablement peu éclairés`);
  if (ref.roughLength - r.roughLength >= 50) out.push(`${fmtDist(ref.roughLength - r.roughLength)} de pavés ou sols irréguliers en moins`);
  return out;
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
