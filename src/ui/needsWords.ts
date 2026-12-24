import type { Constraints, Personal } from '../core/profiles';

/**
 * When the mode is stricter than what the person typed (strictest wins, never relaxed in silence),
 * the applied value in words, so the screen never shows a limit that does not apply (fauteuil F2).
 */
export function stricterThanAsked(p: Personal, applied: Constraints): string | null {
  const asked = p.constraints;
  const out: string[] = [];
  if (asked.maxSlope !== null && applied.maxSlope !== null && applied.maxSlope < asked.maxSlope)
    out.push(`une pente de ${applied.maxSlope.toLocaleString('fr-FR')}\u00a0% au plus`);
  if (asked.minSidewalk !== null && applied.minSidewalk !== null && applied.minSidewalk > asked.minSidewalk)
    out.push(`des trottoirs d’au moins ${applied.minSidewalk.toLocaleString('fr-FR', { minimumFractionDigits: 2 })}\u00a0m`);
  return out.length ? out.join(' et ') : null;
}

/** The strict limits in plain words, as the router will apply them. */
export function constraintWords(c: Constraints, rolling: boolean, breaks: boolean): string[] {
  const out: string[] = [];
  if (c.stairs === 'forbid') out.push(rolling ? 'aucune marche ni escalier' : 'pas d’escaliers');
  if (c.stairs === 'avoid') out.push('escaliers évités si possible');
  if (c.maxSlope !== null) out.push(`pente de ${c.maxSlope.toLocaleString('fr-FR')}\u00a0% au plus${rolling ? ', en montée comme en descente' : ''}`);
  if (c.minSidewalk !== null) out.push(`trottoirs d’au moins ${c.minSidewalk.toLocaleString('fr-FR', { minimumFractionDigits: 2 })}\u00a0m`);
  if (c.avoidRough) out.push('pavés évités');
  if (breaks) out.push('des bancs sur le chemin');
  return out;
}
