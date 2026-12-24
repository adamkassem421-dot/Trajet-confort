import type { TripContext } from '../core/profiles';
import type { Plan, When } from './store';

/**
 * The last search, kept for this tab only (sessionStorage) so a reload shows the same trip again,
 * with this trip's settings: « Éviter les marches aujourd'hui » must not be dropped in silence by
 * a reload (éclaireur d'idées R-004).
 */
export const LAST_KEY = 'ttc:last-trip';
export interface LastTrip {
  plan: Plan;
  when: When;
  context?: TripContext;
}

/** Guidance in progress, so a reload or a discarded tab can resume at the same step (4 agents of R-004). */
export const GUIDE_KEY = 'ttc:guidance-resume';
export interface GuideResume {
  index: number;
  step: number;
  /** set by « Reprendre le guidage »: the home recalculates the trip, then comes back here */
  pending?: boolean;
  /** which trip the step belongs to, so another trip never inherits it (verifier, GUIDE-004 tour 3) */
  trip?: string;
}

/** A trip's identity for this tab: its two place names. */
export function tripId(plan: Pick<Plan, 'from' | 'to'> | null | undefined): string {
  return plan?.from && plan.to ? `${plan.from.label} → ${plan.to.label}` : '';
}

export function readSession<T>(key: string): T | null {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
export function writeSession(key: string, value: unknown | null): void {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode: nothing survives a reload */
  }
}
