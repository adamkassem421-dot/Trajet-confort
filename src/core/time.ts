/**
 * Trip times in Europe/Paris. A local date + time is converted to an instant, refusing
 * clock times that do not exist (spring forward) or that happen twice (fall back),
 * so the app never silently picks the wrong hour.
 */
export const TZ = 'Europe/Paris';

export type TimeMode = 'depart' | 'arrive';

const fmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** Local wall-clock parts of an instant in Europe/Paris. */
export function parisParts(d: Date): { date: string; time: string } {
  const parts = Object.fromEntries(fmt.formatToParts(d).map((p) => [p.type, p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

export type LocalTimeResult = { ok: true; instant: Date } | { ok: false; reason: 'invalid' | 'nonexistent' | 'ambiguous'; message: string };

/** Converts a Paris wall-clock date ("YYYY-MM-DD") and time ("HH:MM") to an instant. */
export function fromParisLocal(date: string, time: string): LocalTimeResult {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{2}):(\d{2})$/.exec(time);
  if (!m || !t) return { ok: false, reason: 'invalid', message: 'Date ou heure invalide.' };
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const [h, mi] = [Number(t[1]), Number(t[2])];
  if (h > 23 || mi > 59) return { ok: false, reason: 'invalid', message: 'Heure invalide.' };
  const naive = Date.UTC(y, mo - 1, d, h, mi);
  // Paris is UTC+1 or UTC+2: try both offsets and keep those that read back to the same wall clock
  const matches = [60, 120]
    .map((offset) => new Date(naive - offset * 60000))
    .filter((inst) => {
      const p = parisParts(inst);
      return p.date === date && p.time === time;
    });
  if (matches.length === 0)
    return { ok: false, reason: 'nonexistent', message: `L’heure ${time} n’existe pas le ${frDate(date)} (passage à l’heure d’été). Choisissez une autre heure.` };
  if (matches.length > 1)
    return { ok: false, reason: 'ambiguous', message: `L’heure ${time} existe deux fois le ${frDate(date)} (passage à l’heure d’hiver). Choisissez une heure avant 2 h ou après 3 h.` };
  return { ok: true, instant: matches[0]! };
}

export interface Schedule {
  departure: Date;
  arrival: Date;
}

/** Departure and arrival for a trip of `seconds`, rounded up to the whole minute. */
export function schedule(mode: TimeMode, instant: Date, seconds: number): Schedule {
  const minutes = Math.ceil(seconds / 60);
  if (mode === 'depart') return { departure: instant, arrival: new Date(instant.getTime() + minutes * 60000) };
  return { departure: new Date(instant.getTime() - minutes * 60000), arrival: instant };
}

export function frTime(d: Date): string {
  return parisParts(d).time.replace(':', '\u00a0h\u00a0');
}

export function frDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!, 12)).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
}

/** True when the two instants fall on different Paris calendar days. */
export function crossesMidnight(a: Date, b: Date): boolean {
  return parisParts(a).date !== parisParts(b).date;
}
