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
