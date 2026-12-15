/** Checks a trip request from the form, then hands it to the trip planner in the worker. */
import type { ActiveReport } from '../core/cost';
import type { Profile, TripContext } from '../core/profiles';
import { fromParisLocal } from '../core/time';
import { engine } from '../services/engine';
import type { Report } from '../services/community';
import type { Outcome, Plan } from './store';

export type PlanResult = { ok: true; outcome: Outcome } | { ok: false; message: string; field?: 'from' | 'to' | 'time'; code?: 'past' };

/** A requested time more than this far in the past is refused with a way out. */
export const PAST_TOLERANCE_MS = 5 * 60_000;

export async function runPlan(plan: Plan, profile: Profile, context: TripContext, reports: Report[], now = new Date()): Promise<PlanResult> {
  if (!plan.from) return { ok: false, message: 'Choisissez un point de départ dans la liste.', field: 'from' };
  if (!plan.to) return { ok: false, message: 'Choisissez une destination dans la liste.', field: 'to' };
  const t = fromParisLocal(plan.date, plan.time);
  if (!t.ok) return { ok: false, message: t.message, field: 'time' };
  if (t.instant.getTime() < now.getTime() - PAST_TOLERANCE_MS)
    return { ok: false, message: 'Cette heure est déjà passée. Choisissez une heure à venir, ou partez maintenant.', field: 'time', code: 'past' };

  const active: ActiveReport[] = reports
    .filter((r) => r.status === 'new' || r.status === 'confirmed')
    .map((r) => ({ id: r.id, category: r.category, status: r.status === 'confirmed' ? 'confirmed' : 'new', edge: r.edge, at: [r.lon, r.lat] }));

  const trip = await engine.plan({
    from: plan.from.position,
    to: plan.to.position,
    profile,
    context,
    instant: t.instant.toISOString(),
    mode: plan.mode,
    reports: active,
  });
  return {
    ok: true,
    outcome: {
      answer: trip.walk,
      transit: trip.transit,
      transitReason: trip.transitReason,
      plan,
      profile,
      context,
      startInstant: trip.start,
      requestedInstant: t.instant.toISOString(),
      night: trip.night,
      weather: trip.weather,
      computedAt: new Date().toISOString(),
    },
  };
}
