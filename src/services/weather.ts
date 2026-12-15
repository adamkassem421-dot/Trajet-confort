/** Forecast at the planned time from Open-Meteo (free, no key). */
import type { WeatherAtTime } from '../core/profiles';

const ENDPOINT = 'https://api.open-meteo.com/v1/forecast';
let cache: { at: number; data: Hourly } | null = null;
/** after a failure, do not wait for the network again for a while */
let failedAt = 0;
const TIMEOUT_MS = 4000;
const RETRY_AFTER_MS = 2 * 60_000;

interface Hourly {
  time: string[];
  temperature_2m: number[];
  apparent_temperature: number[];
  precipitation: number[];
  precipitation_probability: (number | null)[];
  wind_speed_10m: number[];
  weather_code: number[];
}

import type { WeatherResult } from '../core/trip';
export type { WeatherResult };

export async function weatherAt(when: Date, lat = 45.76, lon = 4.84): Promise<WeatherResult> {
  const hoursAhead = (when.getTime() - Date.now()) / 3600000;
  if (hoursAhead > 15 * 24) return { ok: false, reason: 'horizon', message: 'Prévision indisponible : la date est au-delà de 15 jours.' };
  if (hoursAhead < -2) return { ok: false, reason: 'horizon', message: 'Pas de prévision pour une heure passée.' };
  try {
    if (!cache || Date.now() - cache.at > 30 * 60000) {
      if (Date.now() - failedAt < RETRY_AFTER_MS) throw new Error('recent failure');
      const params = new URLSearchParams({
        latitude: String(lat),
        longitude: String(lon),
        hourly: 'temperature_2m,apparent_temperature,precipitation,precipitation_probability,wind_speed_10m,weather_code',
        timezone: 'UTC',
        forecast_days: '16',
      });
      const res = await fetch(`${ENDPOINT}?${params}`, { signal: AbortSignal.timeout(TIMEOUT_MS) }).catch((e) => {
        failedAt = Date.now();
        throw e;
      });
      if (!res.ok) throw new Error(String(res.status));
      cache = { at: Date.now(), data: ((await res.json()) as { hourly: Hourly }).hourly };
    }
    const h = cache.data;
    const target = when.getTime();
    let best = 0;
    for (let i = 1; i < h.time.length; i++)
      if (Math.abs(Date.parse(`${h.time[i]}Z`) - target) < Math.abs(Date.parse(`${h.time[best]}Z`) - target)) best = i;
    return {
      ok: true,
      weather: {
        temperature: h.temperature_2m[best]!,
        apparentTemperature: h.apparent_temperature[best]!,
        precipitation: h.precipitation[best]!,
        precipitationProbability: h.precipitation_probability[best] ?? null,
        windSpeed: h.wind_speed_10m[best]!,
        weatherCode: h.weather_code[best]!,
        source: 'Open-Meteo',
        fetchedAt: new Date(cache.at).toISOString(),
      },
    };
  } catch {
    return { ok: false, reason: 'unavailable', message: 'Prévision météo indisponible pour le moment.' };
  }
}

/** WMO weather codes in plain French. */
export function weatherLabel(code: number): string {
  if (code === 0) return 'Ciel dégagé';
  if (code <= 3) return 'Nuageux';
  if (code <= 48) return 'Brouillard';
  if (code <= 57) return 'Bruine';
  if (code <= 67) return 'Pluie';
  if (code <= 77) return 'Neige';
  if (code <= 82) return 'Averses';
  if (code <= 86) return 'Averses de neige';
  return 'Orage';
}
