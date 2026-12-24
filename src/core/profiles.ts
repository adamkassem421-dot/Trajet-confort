/**
 * Travel modes ("modes de déplacement"). A mode is a preset of the same criteria: hard constraints
 * (never broken by preferences) and weights (0 = ignore, 3 = very important). A person can switch
 * mode in a tap; their personal strict constraints are added on top of any mode (see `effectiveProfile`).
 * Older versions called modes "profils": the stored ids are unchanged so nothing is lost.
 *
 * Accessibility defaults follow the arrêté du 15 janvier 2007 (décret n° 2006-1658)
 * on accessible public roads: slope ≤ 5 % (tolerated up to 8 % over less than 2 m and
 * 10 % over less than 0.5 m), clear sidewalk width ≥ 1.40 m, step ≤ 2 cm.
 */

export type StairsRule = 'allow' | 'avoid' | 'forbid';
/** walk; wheelchair (slopes both ways, wheelchair effort, accessible toilets); pushing a stroller
 * or a suitcase: a walker's effort and slopes, but steps and narrow or rough ground matter */
export type Mobility = 'walk' | 'wheelchair' | 'pushing';
export type Weight = 0 | 1 | 2 | 3;

export interface Criteria {
  effort: Weight;
  accessibility: Weight;
  safety: Weight;
  environment: Weight;
  time: Weight;
  /** parks, gardens and street trees (Grand Lyon data) */
  green: Weight;
  /** heritage places along the way (Apidae, ONLYLYON Tourisme et Congrès) */
  discovery: Weight;
  /** fewer busy roads, from the Métropole's road hierarchy (not a noise measurement) */
  calm: Weight;
}

export interface Constraints {
  stairs: StairsRule;
  /** maximum slope in percent, or null for no limit: climbs for a walker, both ways in a wheelchair */
  maxSlope: number | null;
  /** separate limit for descents in percent (knees, a heavy load), or null; absent in older saves */
  maxDown?: number | null;
  /** minimum clear sidewalk width in metres, or null */
  minSidewalk: number | null;
  /** avoid cobblestones and rough surfaces */
  avoidRough: boolean;
}

export interface Profile {
  id: string;
  label: string;
  description: string;
  /** group shown in the mode list */
  family?: 'everyday' | 'access';
  mobility: Mobility;
  /** walking or rolling pace on flat ground, km/h */
  pace: number;
  constraints: Constraints;
  criteria: Criteria;
  detour: { maxRatio: number; maxExtraMinutes: number };
  /** secondary criteria shown under "Voir plus" */
  extras: { benches: boolean; toilets: boolean; fountains: boolean; preferAccessPlan: boolean };
  /** last change made by the person (ISO), to merge copies from several devices */
  updatedAt?: string;
  /** adapt to the season (winter: no tree-shade preference, shorter time outside in the cold); absent means yes */
  seasonal?: boolean;
}

export const LEGAL_MAX_SLOPE = 5;
export const LEGAL_MIN_SIDEWALK = 1.4;

export const DEFAULT_DETOUR = { maxRatio: 1.25, maxExtraMinutes: 10 };

const C = (c: Partial<Criteria>): Criteria => ({ effort: 1, accessibility: 0, safety: 1, environment: 1, time: 2, green: 0, discovery: 0, calm: 0, ...c });

export const PRESETS: Profile[] = [
  {
    id: 'quotidien',
    label: 'Mon quotidien',
    description: 'Un équilibre entre durée, confort et simplicité.',
    family: 'everyday',
    mobility: 'walk',
    pace: 4.8,
    constraints: { stairs: 'allow', maxSlope: null, minSidewalk: null, avoidRough: false },
    criteria: C({ effort: 1, safety: 1, environment: 2, time: 3 }),
    detour: DEFAULT_DETOUR,
    extras: { benches: false, toilets: false, fountains: false, preferAccessPlan: false },
  },
  {
    id: 'presse',
    label: 'Je suis pressé',
    description: 'Le plus court en temps, sans détour.',
    family: 'everyday',
    mobility: 'walk',
    pace: 5.2,
    constraints: { stairs: 'allow', maxSlope: null, minSidewalk: null, avoidRough: false },
    criteria: C({ effort: 0, safety: 1, environment: 0, time: 3 }),
    detour: { maxRatio: 1.1, maxExtraMinutes: 3 },
    extras: { benches: false, toilets: false, fountains: false, preferAccessPlan: false },
  },
  {
    id: 'prendre-air',
    label: 'Je prends l’air',
    description: 'Des parcs, des arbres et des rues moins passantes, quitte à marcher un peu plus.',
    family: 'everyday',
    mobility: 'walk',
    pace: 4.5,
    constraints: { stairs: 'allow', maxSlope: null, minSidewalk: null, avoidRough: false },
    criteria: C({ effort: 1, safety: 1, environment: 2, time: 1, green: 3, calm: 2 }),
    detour: { maxRatio: 1.35, maxExtraMinutes: 12 },
    extras: { benches: false, toilets: false, fountains: true, preferAccessPlan: false },
  },
  {
    id: 'decouverte',
    label: 'Balade découverte',
    description: 'Passer devant des lieux du patrimoine lyonnais, avec un détour limité.',
    family: 'everyday',
    mobility: 'walk',
    pace: 4.2,
    constraints: { stairs: 'allow', maxSlope: null, minSidewalk: null, avoidRough: false },
    criteria: C({ effort: 1, safety: 1, environment: 1, time: 0, green: 1, discovery: 3 }),
    detour: { maxRatio: 1.5, maxExtraMinutes: 20 },
    extras: { benches: true, toilets: true, fountains: true, preferAccessPlan: false },
  },
  {
    id: 'effort-limite',
    label: 'En douceur',
    description: 'Le moins de montée possible, de l’ombre et des pauses.',
    family: 'everyday',
    mobility: 'walk',
    pace: 3.8,
    constraints: { stairs: 'avoid', maxSlope: null, minSidewalk: null, avoidRough: false },
    criteria: C({ effort: 3, accessibility: 1, safety: 1, environment: 2, time: 1 }),
    detour: DEFAULT_DETOUR,
    extras: { benches: true, toilets: false, fountains: true, preferAccessPlan: false },
  },
  {
    id: 'poussette',
    label: 'Avec ma valise ou une poussette',
    description: 'Je roule quelque chose : pas de marches, des trottoirs larges et des sols réguliers.',
    family: 'everyday',
    mobility: 'pushing',
    pace: 4.2,
    constraints: { stairs: 'forbid', maxSlope: null, minSidewalk: LEGAL_MIN_SIDEWALK, avoidRough: true },
    criteria: C({ effort: 2, accessibility: 3, safety: 2, environment: 1, time: 2 }),
    detour: DEFAULT_DETOUR,
    extras: { benches: false, toilets: false, fountains: false, preferAccessPlan: false },
  },
  {
    id: 'fauteuil',
    label: 'En fauteuil roulant',
    description: 'Pas de marches, des pentes douces, des trottoirs assez larges et des sols lisses.',
    family: 'access',
    mobility: 'wheelchair',
    pace: 3.5,
    constraints: { stairs: 'forbid', maxSlope: LEGAL_MAX_SLOPE, minSidewalk: LEGAL_MIN_SIDEWALK, avoidRough: true },
    criteria: C({ effort: 3, accessibility: 3, safety: 1, environment: 1, time: 1 }),
    detour: DEFAULT_DETOUR,
    extras: { benches: false, toilets: true, fountains: false, preferAccessPlan: true },
  },
  {
    id: 'mobilite-reduite',
    label: 'Marche lente',
    description: 'Je marche lentement, j’évite les escaliers et les fortes pentes, j’aime pouvoir m’asseoir.',
    family: 'access',
    mobility: 'walk',
    pace: 3.2,
    constraints: { stairs: 'avoid', maxSlope: LEGAL_MAX_SLOPE, minSidewalk: null, avoidRough: true },
    criteria: C({ effort: 3, accessibility: 2, safety: 2, environment: 1, time: 1 }),
    detour: DEFAULT_DETOUR,
    extras: { benches: true, toilets: true, fountains: false, preferAccessPlan: true },
  },
  {
    id: 'personnalise',
    label: 'Mode personnalisé',
    description: 'Je règle moi-même chaque critère.',
    family: 'everyday',
    mobility: 'walk',
    pace: 4.5,
    constraints: { stairs: 'allow', maxSlope: null, minSidewalk: null, avoidRough: false },
    criteria: C({ effort: 2, accessibility: 1, safety: 2, environment: 2, time: 2 }),
    detour: DEFAULT_DETOUR,
    extras: { benches: false, toilets: false, fountains: false, preferAccessPlan: false },
  },
];

/** Modes shown on the home screen until the person chooses their own. */
export const DEFAULT_SHOWN_MODES = ['quotidien', 'presse', 'prendre-air', 'decouverte', 'effort-limite'];

/**
 * Brings a mode saved by an older version up to date without losing what the person set:
 * new criteria start at the preset's value, labels follow the current wording unless the
 * person renamed the mode.
 */
export function normalizeProfile(saved: Partial<Profile> & { id: string }): Profile {
  const preset = PRESETS.find((p) => p.id === saved.id);
  const base = preset ? structuredClone(preset) : structuredClone(PRESETS.find((p) => p.id === 'personnalise')!);
  // the stroller mode was stored as "wheelchair" before "pushing" existed (iteration-003)
  const mobility = saved.id === 'poussette' && saved.mobility === 'wheelchair' ? 'pushing' : (saved.mobility ?? base.mobility);
  return {
    ...base,
    ...saved,
    mobility,
    label: preset ? preset.label : (saved.label ?? base.label),
    description: preset ? preset.description : (saved.description ?? base.description),
    family: base.family,
    constraints: { ...base.constraints, ...saved.constraints },
    criteria: { ...base.criteria, ...saved.criteria },
    detour: { ...base.detour, ...saved.detour },
    extras: { ...base.extras, ...saved.extras },
  } as Profile;
}

/* ---------- the person: optional identity, habits and strict constraints ---------- */

/** Never used by the route calculation. */
export interface Identity {
  name: string;
  lastName: string;
  avatar: string;
  city: string;
  lang: 'fr';
}

export const NO_IDENTITY: Identity = { name: '', lastName: '', avatar: '', city: '', lang: 'fr' };

export type PaceHabit = 'slow' | 'usual' | 'fast' | 'varies';

/** Walking pace multiplier for each habit, applied to the mode's pace. */
export const PACE_FACTOR: Record<PaceHabit, number> = { slow: 0.82, usual: 1, fast: 1.12, varies: 1 };

export interface Personal {
  pace: PaceHabit;
  /** strict constraints kept whatever the mode */
  constraints: Constraints;
  /** "je me déplace en fauteuil": slopes count both ways and effort follows a wheelchair */
  rolling: boolean;
  /** benches on the way on every trip */
  breaks: boolean;
  /** routes follow the season (see core/season.ts); the person can turn it off from the notice */
  seasonal: boolean;
  onboarding: 'never' | 'skipped' | 'done';
}

export const NO_PERSONAL: Personal = {
  pace: 'usual',
  constraints: { stairs: 'allow', maxSlope: null, minSidewalk: null, avoidRough: false },
  rolling: false,
  breaks: false,
  seasonal: true,
  onboarding: 'never',
};

/**
 * Rolling in a wheelchair always rules out steps; slope and width default to the 2006 decree
 * values unless the person set their own (a power chair may manage more than 5 %).
 */
export function rollingConstraints(c: Constraints): Constraints {
  return {
    stairs: 'forbid',
    maxSlope: c.maxSlope ?? LEGAL_MAX_SLOPE,
    maxDown: c.maxDown ?? null,
    minSidewalk: c.minSidewalk ?? LEGAL_MIN_SIDEWALK,
    avoidRough: c.avoidRough,
  };
}

const STAIRS_ORDER: Record<StairsRule, number> = { allow: 0, avoid: 1, forbid: 2 };

/** The stricter of two sets of constraints. */
export function stricter(a: Constraints, b: Constraints): Constraints {
  const minNum = (x: number | null, y: number | null) => (x === null ? y : y === null ? x : Math.min(x, y));
  const maxNum = (x: number | null, y: number | null) => (x === null ? y : y === null ? x : Math.max(x, y));
  return {
    stairs: STAIRS_ORDER[a.stairs] >= STAIRS_ORDER[b.stairs] ? a.stairs : b.stairs,
    maxSlope: minNum(a.maxSlope, b.maxSlope),
    maxDown: minNum(a.maxDown ?? null, b.maxDown ?? null),
    minSidewalk: maxNum(a.minSidewalk, b.minSidewalk),
    avoidRough: a.avoidRough || b.avoidRough,
  };
}

/**
 * What the router uses: the mode, with the person's strict constraints always kept (a
 * discovery walk never brings back stairs the person excluded), their pace habit and breaks.
 * The identity is not an input.
 */
export function effectiveProfile(mode: Profile, personal: Personal): Profile {
  return {
    ...mode,
    mobility: personal.rolling ? 'wheelchair' : mode.mobility,
    pace: Math.round(mode.pace * PACE_FACTOR[personal.pace] * 100) / 100,
    constraints: stricter(mode.constraints, personal.rolling ? rollingConstraints(personal.constraints) : personal.constraints),
    extras: { ...mode.extras, benches: mode.extras.benches || personal.breaks },
    seasonal: personal.seasonal !== false,
  };
}

export function presetById(id: string): Profile {
  const p = PRESETS.find((x) => x.id === id) ?? PRESETS[0]!;
  return structuredClone(p);
}

/** Today's state: applies to one trip only, never saved into the profile automatically. */
export interface TripContext {
  tired: boolean;
  needBreaks: boolean;
  livelyStreets: boolean;
  /** today only (crutches, a sprain): avoid steps and cobblestones without changing the profile */
  avoidSteps?: boolean;
  /**
   * A strict limit loosened by the person for this trip only, from the « pas de trajet » screen
   * (Adam, review R-002: never for the next trips). `trip` names the trip it was given for.
   */
  relax?: TripRelax;
}

export interface TripRelax {
  trip: string;
  maxSlope?: number;
  minSidewalk?: number;
  stairs?: boolean;
}

export const NO_CONTEXT: TripContext = { tired: false, needBreaks: false, livelyStreets: false, avoidSteps: false };

/** True when at least one setting for this trip only is on. */
export function hasToday(context: TripContext): boolean {
  return Boolean(context.tired || context.needBreaks || context.livelyStreets || context.avoidSteps || context.relax);
}

/**
 * The profile for one trip. Today's « éviter marches et pavés » adds to the constraints. A limit
 * loosened for this trip (the person pressed it) is applied after, and only to this trip.
 */
export function withToday(profile: Profile, context: TripContext): Profile {
  let p = profile;
  if (context.avoidSteps) p = { ...p, constraints: stricter(p.constraints, { stairs: 'avoid', maxSlope: null, minSidewalk: null, avoidRough: true }) };
  const r = context.relax;
  if (r) {
    const c = { ...p.constraints };
    if (r.maxSlope !== undefined && c.maxSlope !== null) c.maxSlope = Math.max(c.maxSlope, r.maxSlope);
    if (r.minSidewalk !== undefined && c.minSidewalk !== null) c.minSidewalk = Math.min(c.minSidewalk, r.minSidewalk);
    if (r.stairs && c.stairs === 'forbid') c.stairs = 'avoid';
    p = { ...p, constraints: c };
  }
  return p;
}

/** The loosened limits for this trip, in words. */
export function relaxLabels(r: TripRelax | undefined): string[] {
  if (!r) return [];
  const out: string[] = [];
  if (r.maxSlope !== undefined) out.push(`pentes jusqu’à ${r.maxSlope} %`);
  if (r.minSidewalk !== undefined) out.push(`trottoirs de ${r.minSidewalk.toLocaleString('fr-FR')} m`);
  if (r.stairs) out.push('quelques marches si inévitables');
  return out;
}

export type LightPhase = 'day' | 'twilight' | 'night';

/** External conditions at the planned time. */
export interface Conditions {
  /** planned walking time (start), used for works, night and weather */
  when: Date;
  night: boolean;
  /** natural light the routes are planned for; absent means day or night from `night` */
  light?: LightPhase;
  weather: WeatherAtTime | null;
}

export interface WeatherAtTime {
  temperature: number;
  apparentTemperature: number;
  precipitation: number; // mm/h
  precipitationProbability: number | null;
  windSpeed: number; // km/h
  weatherCode: number;
  source: string;
  fetchedAt: string;
}

export const CRITERIA_LABELS: Record<keyof Criteria, string> = {
  effort: 'Effort physique',
  accessibility: 'Accessibilité',
  safety: 'Rues calmes et éclairées',
  environment: 'Conditions (ombre, chaleur, météo)',
  time: 'Temps de trajet',
  green: 'Verdure (parcs et arbres)',
  discovery: 'Découverte (patrimoine)',
  calm: 'Rues moins passantes',
};

/**
 * True when nothing was personalised: the default « Mon quotidien » as shipped, no need and
 * nothing for today. The best route is then « Le plus équilibré », not « adapté à vous » (UX-006).
 */
export function isUntouchedDefault(profile: Profile, context: TripContext): boolean {
  if (hasToday(context)) return false;
  const base = PRESETS[0]!;
  // key order and absent vs null do not count (a saved profile may carry maxDown: null)
  const flat = (o: object) =>
    Object.entries(o)
      .filter(([, v]) => v !== null && v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}=${String(v)}`)
      .join(',');
  const keep = (p: Profile) => [p.id, p.mobility, p.pace, flat(p.constraints), flat(p.criteria), flat(p.detour), flat(p.extras)].join('|');
  return keep(profile) === keep(base);
}

const TODAY_LABELS: [keyof TripContext, string][] = [
  ['tired', 'plus fatigué'],
  ['needBreaks', 'besoin de pauses'],
  ['livelyStreets', 'rues ouvertes à la circulation'],
  ['avoidSteps', 'sans marches ni pavés'],
];

/** The settings for this trip only, in words, or an empty list. */
export function todayLabels(context: TripContext): string[] {
  return [...TODAY_LABELS.filter(([k]) => context[k]).map(([, label]) => label), ...relaxLabels(context.relax)];
}

/**
 * The same effect in one short line, read first (Adam, review R-002: « just give me the answer »);
 * todayNote() stays behind « Expliquer plus ». Null when no such setting is on or no route exists.
 */
export function todayShort(
  context: TripContext,
  effect: { samePath: boolean; durationWithout: number; climbWithout: number } | undefined,
  best: { duration: number; climb: number } | null,
): string | null {
  const labels = todayLabels(context);
  if (!labels.length || !best) return null;
  const said = labels.join(', ').replace(/^./, (c) => c.toUpperCase());
  if (!effect) return context.relax ? `${said} : trajet à pied trouvé avec ce réglage.` : `${said} : pris en compte.`;
  const min = (s: number) => Math.max(1, Math.round(s / 60));
  const time = min(best.duration) === min(effect.durationWithout) ? '' : `, ${min(best.duration)} min au lieu de ${min(effect.durationWithout)}`;
  if (effect.samePath) return `${said} : même chemin${time}.`;
  const gentler = Math.round(best.climb) < Math.round(effect.climbWithout);
  return `${said} : ${gentler ? 'chemin plus doux' : 'autre chemin'}${time}.`;
}

/**
 * Says what the settings for this trip only changed (fresh reviewer, iteration-004): the same
 * streets at a slower pace, or other streets, compared with an ordinary day. With no compatible
 * walking route it says the settings could not change that. Null when no such setting is on.
 */
export function todayNote(
  context: TripContext,
  effect: { samePath: boolean; durationWithout: number; climbWithout: number } | undefined,
  best: { duration: number; climb: number } | null,
): string | null {
  const labels = todayLabels(context);
  if (!labels.length) return null;
  const said = `Pour ce trajet seulement (${labels.join(', ')})`;
  if (!best) return `${said} : sans effet ici, car aucun trajet à pied ne respecte vos contraintes obligatoires.`;
  if (!effect)
    return context.relax
      ? `${said} : un trajet à pied n’existe qu’avec ce réglage. Votre profil n’a pas changé.`
      : `${said} : pris en compte. Votre profil n’a pas changé.`;
  const min = (s: number) => Math.max(1, Math.round(s / 60));
  const time = min(best.duration) === min(effect.durationWithout) ? '' : ` Temps compté : ${min(best.duration)} min au lieu de ${min(effect.durationWithout)} min${context.tired ? ', à un pas plus lent' : ''}.`;
  if (effect.samePath)
    return `${said} : même chemin qu’un jour ordinaire, aucun trajet plus doux n’a été trouvé dans votre limite de détour.${time} Votre profil n’a pas changé.`;
  return `${said} : chemin différent d’un jour ordinaire, montée de ${Math.round(best.climb)} m au lieu de ${Math.round(effect.climbWithout)} m.${time} Votre profil n’a pas changé.`;
}
