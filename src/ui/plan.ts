/** Runs a trip request: resolves the time, fetches conditions, asks the worker. */
import type { ActiveReport } from '../core/cost';
import type { Profile, TripContext } from '../core/profiles';
import { fromParisLocal, schedule } from '../core/time';
import { isNight } from '../services/daylight';
import { engine } from '../services/engine';
import { weatherAt } from '../services/weather';
import type { Report } from '../services/community';
import type { Outcome, Plan } from './store';

export type PlanResult = { ok: true; outcome: Outcome } | { ok: false; message: string; field?: 'from' | 'to' | 'time' };

export async function planTrip(plan: Plan, profile: Profile, context: TripContext, reports: Report[]): Promise<PlanResult> {
  if (!plan.from) return { ok: false, message: 'Choisissez un point de départ dans la liste.', field: 'from' };
  if (!plan.to) return { ok: false, message: 'Choisissez une destination dans la liste.', field: 'to' };
  const t = fromParisLocal(plan.date, plan.time);
  if (!t.ok) return { ok: false, message: t.message, field: 'time' };

  const active: ActiveReport[] = reports
    .filter((r) => (r.status === 'new' || r.status === 'confirmed'))
    .map((r) => ({ id: r.id, category: r.category, status: r.status === 'confirmed' ? 'confirmed' : 'new', edge: r.edge, at: [r.lon, r.lat] }));

  // first pass with the requested instant to estimate the duration, then conditions at the real start
  const estimateStart = plan.mode === 'depart' ? t.instant : new Date(t.instant.getTime() - 30 * 60000);
  const weather = await weatherAt(estimateStart);
  const base = {
    from: plan.from.position,
    to: plan.to.position,
    profile,
    context,
    weather: weather.ok ? weather.weather : null,
    reports: active,
  };
  let night = isNight(estimateStart);
  let answer = await engine.route({ ...base, when: estimateStart.toISOString(), night });
  let start = estimateStart;
  if (answer.ok && plan.mode === 'arrive') {
    start = schedule('arrive', t.instant, answer.routes[0]!.duration).departure;
    const nightAtStart = isNight(start);
    if (nightAtStart !== night) {
      night = nightAtStart;
      answer = await engine.route({ ...base, when: start.toISOString(), night });
    }
  }
  const transit = !answer.ok && answer.transit ? answer.transit : null;
  return {
    ok: true,
    outcome: {
      answer,
      plan,
      profile,
      context,
      startInstant: start.toISOString(),
      requestedInstant: t.instant.toISOString(),
      night,
      weather,
      transit,
      computedAt: new Date().toISOString(),
    },
  };
}
