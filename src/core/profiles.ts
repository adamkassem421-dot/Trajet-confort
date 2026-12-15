/**
 * Comfort profiles. A profile is a preset of the same criteria: hard constraints
 * (never broken by preferences) and weights (0 = ignore, 3 = very important).
 *
 * Accessibility defaults follow the arrêté du 15 janvier 2007 (décret n° 2006-1658)
 * on accessible public roads: slope ≤ 5 % (tolerated up to 8 % over less than 2 m and
 * 10 % over less than 0.5 m), clear sidewalk width ≥ 1.40 m, step ≤ 2 cm.
 */

export type StairsRule = 'allow' | 'avoid' | 'forbid';
export type Mobility = 'walk' | 'wheelchair';
export type Weight = 0 | 1 | 2 | 3;

export interface Criteria {
  effort: Weight;
  accessibility: Weight;
  safety: Weight;
  environment: Weight;
  time: Weight;
}

export interface Constraints {
  stairs: StairsRule;
  /** maximum slope in percent, or null for no limit */
  maxSlope: number | null;
  /** minimum clear sidewalk width in metres, or null */
  minSidewalk: number | null;
  /** avoid cobblestones and rough surfaces */
  avoidRough: boolean;
}

export interface Profile {
  id: string;
  label: string;
  description: string;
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
}

export const LEGAL_MAX_SLOPE = 5;
export const LEGAL_MIN_SIDEWALK = 1.4;

export const DEFAULT_DETOUR = { maxRatio: 1.25, maxExtraMinutes: 10 };

export const PRESETS: Profile[] = [
  {
    id: 'quotidien',
    label: 'Quotidien',
    description: 'Je marche sans difficulté et je veux un trajet agréable sans perdre de temps.',
    mobility: 'walk',
    pace: 4.8,
    constraints: { stairs: 'allow', maxSlope: null, minSidewalk: null, avoidRough: false },
    criteria: { effort: 1, accessibility: 0, safety: 1, environment: 2, time: 3 },
    detour: DEFAULT_DETOUR,
    extras: { benches: false, toilets: false, fountains: false, preferAccessPlan: false },
  },
  {
    id: 'fauteuil',
    label: 'Fauteuil roulant',
    description: 'Pas de marches, des pentes douces, des trottoirs assez larges et des sols lisses.',
    mobility: 'wheelchair',
    pace: 3.5,
    constraints: { stairs: 'forbid', maxSlope: LEGAL_MAX_SLOPE, minSidewalk: LEGAL_MIN_SIDEWALK, avoidRough: true },
    criteria: { effort: 3, accessibility: 3, safety: 1, environment: 1, time: 1 },
    detour: DEFAULT_DETOUR,
    extras: { benches: false, toilets: true, fountains: false, preferAccessPlan: true },
  },
  {
    id: 'mobilite-reduite',
    label: 'Mobilité réduite',
    description: 'Je marche lentement, j’évite les escaliers et les fortes pentes, j’aime pouvoir m’asseoir.',
    mobility: 'walk',
    pace: 3.2,
    constraints: { stairs: 'avoid', maxSlope: LEGAL_MAX_SLOPE, minSidewalk: null, avoidRough: true },
    criteria: { effort: 3, accessibility: 2, safety: 2, environment: 1, time: 1 },
    detour: DEFAULT_DETOUR,
    extras: { benches: true, toilets: true, fountains: false, preferAccessPlan: true },
  },
  {
    id: 'effort-limite',
    label: 'Effort physique limité',
    description: 'Je me fatigue vite : le moins de montée possible, de l’ombre et des pauses.',
    mobility: 'walk',
    pace: 3.8,
    constraints: { stairs: 'avoid', maxSlope: null, minSidewalk: null, avoidRough: false },
    criteria: { effort: 3, accessibility: 1, safety: 1, environment: 2, time: 1 },
    detour: DEFAULT_DETOUR,
    extras: { benches: true, toilets: false, fountains: true, preferAccessPlan: false },
  },
  {
    id: 'poussette',
    label: 'Poussette ou valise',
    description: 'Je roule quelque chose : pas de marches, des trottoirs larges et des sols réguliers.',
    mobility: 'wheelchair',
    pace: 4.2,
    constraints: { stairs: 'forbid', maxSlope: null, minSidewalk: LEGAL_MIN_SIDEWALK, avoidRough: true },
    criteria: { effort: 2, accessibility: 3, safety: 2, environment: 1, time: 2 },
    detour: DEFAULT_DETOUR,
    extras: { benches: false, toilets: false, fountains: false, preferAccessPlan: false },
  },
  {
    id: 'personnalise',
    label: 'Personnalisé',
    description: 'Je règle moi-même chaque critère.',
    mobility: 'walk',
    pace: 4.5,
    constraints: { stairs: 'allow', maxSlope: null, minSidewalk: null, avoidRough: false },
    criteria: { effort: 2, accessibility: 1, safety: 2, environment: 2, time: 2 },
    detour: DEFAULT_DETOUR,
    extras: { benches: false, toilets: false, fountains: false, preferAccessPlan: false },
  },
];

export function presetById(id: string): Profile {
  const p = PRESETS.find((x) => x.id === id) ?? PRESETS[0]!;
  return structuredClone(p);
}

/** Today's state: applies to one trip only, never saved into the profile automatically. */
export interface TripContext {
  tired: boolean;
  needBreaks: boolean;
  livelyStreets: boolean;
}

export const NO_CONTEXT: TripContext = { tired: false, needBreaks: false, livelyStreets: false };

/** External conditions at the planned time. */
export interface Conditions {
  /** planned walking time (start), used for works, night and weather */
  when: Date;
  night: boolean;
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
  safety: 'Sécurité',
  environment: 'Conditions (ombre, chaleur, météo)',
  time: 'Temps de trajet',
};
