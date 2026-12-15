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

/** `mode` is the chosen travel mode; `profile` is what the router uses (the mode plus the person's strict constraints). */
export async function runPlan(plan: Plan, mode: Profile, profile: Profile, context: TripContext, reports: Report[], now = new Date()): Promise<PlanResult> {
  if (!plan.from) return { ok: false, message: 'Indiquez un point de départ : adresse, lieu ou arrêt.', field: 'from' };
  if (!plan.to) return { ok: false, message: 'Indiquez une destination : adresse, lieu ou arrêt.', field: 'to' };
  if (plan.from.outside)
    return { ok: false, message: `« ${plan.from.label} » est hors de la zone couverte (Lyon et Villeurbanne pour l’instant) : aucun trajet à pied ne peut être calculé depuis ce point. Choisissez un départ dans la zone, par exemple une gare ou un arrêt où vous arriverez.`, field: 'from' };
  if (plan.to.outside)
    return { ok: false, message: `« ${plan.to.label} » est hors de la zone couverte (Lyon et Villeurbanne pour l’instant) : aucun trajet à pied ne peut être calculé jusqu’à ce point.`, field: 'to' };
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
      mode,
      profile,
      context,
      startInstant: trip.start,
      requestedInstant: t.instant.toISOString(),
      night: trip.night,
      light: trip.light,
      weather: trip.weather,
      computedAt: new Date().toISOString(),
    },
  };
}
