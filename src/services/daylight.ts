import * as SunCalc from 'suncalc';

/**
 * Natural light at a time and place, from the real sun position of that day (SunCalc).
 * - day: between sunrise and sunset;
 * - twilight: between sunset and civil dusk (sun 6° below the horizon), or civil dawn and sunrise;
 * - night: the rest.
 * Times are instants, so seasons, the Europe/Paris clock changes and future dates need no special case.
 */
export type LightPhase = 'day' | 'twilight' | 'night';

export const LYON: [number, number] = [45.76, 4.84];

export function lightPhase(when: Date, lat = LYON[0], lon = LYON[1]): LightPhase {
  // the day's events are looked up around local noon so a time after midnight uses its own day
  const t = SunCalc.getTimes(when, lat, lon);
  const valid = (d: Date | null | undefined): d is Date => d instanceof Date && !Number.isNaN(d.getTime());
  if (!valid(t.sunrise) || !valid(t.sunset)) {
    // polar day or night: never happens in Lyon, but stay defined
    return SunCalc.getPosition(when, lat, lon).altitude > 0 ? 'day' : 'night';
  }
  if (when >= t.sunrise && when <= t.sunset) return 'day';
  if (valid(t.dawn) && valid(t.dusk) && when >= t.dawn && when <= t.dusk) return 'twilight';
  return 'night';
}

/** Kept for callers that only need a yes/no: twilight is not night. */
export function isNight(when: Date, lat = LYON[0], lon = LYON[1]): boolean {
  return lightPhase(when, lat, lon) === 'night';
}

const ORDER: Record<LightPhase, number> = { day: 0, twilight: 1, night: 2 };

/** The darker of two phases. */
export function darker(a: LightPhase, b: LightPhase): LightPhase {
  return ORDER[a] >= ORDER[b] ? a : b;
}

/** Sunset and civil dusk of the day of `when`, for messages such as "le soleil se couche à 17 h 02". */
export function sunTimes(when: Date, lat = LYON[0], lon = LYON[1]): { sunrise: Date; sunset: Date; dawn: Date; dusk: Date } {
  const t = SunCalc.getTimes(when, lat, lon);
  return { sunrise: t.sunrise!, sunset: t.sunset!, dawn: t.dawn!, dusk: t.dusk! };
}
