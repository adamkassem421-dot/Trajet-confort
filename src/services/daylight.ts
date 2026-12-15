import * as SunCalc from 'suncalc';

/** Night = between civil dusk and civil dawn in Lyon. */
export function isNight(when: Date, lat = 45.76, lon = 4.84): boolean {
  const t = SunCalc.getTimes(when, lat, lon);
  if (!t.dawn || !t.dusk) return false;
  return when < t.dawn || when > t.dusk;
}
