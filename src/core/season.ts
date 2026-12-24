/**
 * Season rules, kept small and honest. Lyon's street trees are mostly deciduous (plane trees,
 * limes, maples), so in winter their canopy gives no shade and is not sought; in the cold the
 * time spent outside counts a little more. Summer heat is handled by the shade rule in cost.ts
 * (apparent temperature of 25 °C or more). Sunny streets and indoor passages are not modelled:
 * the network has neither building shadows nor shopping-centre corridors.
 */
export type Season = 'winter' | 'spring' | 'summer' | 'autumn';

/** Meteorological seasons, Europe/Paris calendar month. */
export function seasonAt(when: Date): Season {
  const month = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', month: 'numeric' }).format(when));
  if (month === 12 || month <= 2) return 'winter';
  if (month <= 5) return 'spring';
  if (month <= 8) return 'summer';
  return 'autumn';
}

/** Apparent temperature at or below which the time outside weighs more. */
export const COLD_APPARENT = 5;
/** Apparent temperature from which shade is sought strongly. */
export const HOT_APPARENT = 25;

/**
 * In the heat a climb tires more: the same effort raises the heart rate further, and with a
 * stroller or a low endurance that is what matters (Adam, 24/12: « moins fatigant »). The climbing
 * effort counts 4 % more per degree of apparent temperature above 25 °C, up to 60 % more at 40 °C.
 * The slope of 4 % per degree is a model choice, not a measured physiological constant: it is in
 * the Excel « Paramètres et méthodes » and can be tuned. Returns 1 below the threshold.
 */
export const HEAT_EFFORT_PER_DEGREE = 0.04;
export const HEAT_EFFORT_MAX = 1.6;
export function heatEffortFactor(apparent: number | null, daytime: boolean): number {
  if (!daytime || apparent === null || apparent < HOT_APPARENT) return 1;
  return Math.min(HEAT_EFFORT_MAX, 1 + HEAT_EFFORT_PER_DEGREE * (apparent - HOT_APPARENT));
}
