/**
 * Compares proposed routes in figures. Only differences large enough to be felt are said,
 * each one computed from the two routes, never written by hand.
 */
import { fmtDist, fmtPct, plural, type RouteSummary } from './summary';

/** A difference between a route and the one it is compared with. */
export interface Difference {
  key: 'time' | 'slope' | 'climb' | 'stairs' | 'busy' | 'park' | 'shade' | 'heritage' | 'benches' | 'checks' | 'comfort';
  /** true: better for the person on this route */
  gain: boolean;
  text: string;
}

/** Below these, two routes are "the same" on that point. */
export const FELT = { minutes: 1, slope: 1, climb: 10, busy: 150, park: 150, shade: 10, heritage: 2, benches: 3, comfort: 5 };

const mins = (n: number) => plural(n, 'minute');

export function differences(r: RouteSummary, ref: RouteSummary): Difference[] {
  const out: Difference[] = [];
  // the gap is taken between the minutes shown on each card (rounded up the same way), so
  // « 18 min » and « 20 min » never read « 3 minutes supplémentaires » (persona âgée E5)
  const dt = Math.ceil(r.duration / 60) - Math.ceil(ref.duration / 60);
  if (dt !== 0 && Math.abs(r.duration - ref.duration) >= FELT.minutes * 60)
    out.push({ key: 'time', gain: dt < 0, text: dt > 0 ? `${mins(dt)} ${dt > 1 ? 'supplémentaires' : 'supplémentaire'}` : `${mins(-dt)} de moins` });

  const a = ref.steepestUp?.grade;
  const b = r.steepestUp?.grade;
  // an estimated slope says so, so a measured figure is never set against an estimate silently
  const est = (x: RouteSummary) => (x.steepestUp?.source === 'estimated' ? ' (estimée)' : '');
  if (a !== undefined && b !== undefined && Math.abs(a - b) >= FELT.slope)
    out.push({
      key: 'slope',
      gain: b < a,
      text: b < a ? `une pente maximale réduite de ${fmtPct(a)}${est(ref)} à ${fmtPct(b)}${est(r)}` : `une pente maximale de ${fmtPct(b)}${est(r)} au lieu de ${fmtPct(a)}${est(ref)}`,
    });

  const dc = Math.round(r.climb - ref.climb);
  if (Math.abs(dc) >= FELT.climb) out.push({ key: 'climb', gain: dc < 0, text: dc < 0 ? `${-dc} m de montée en moins` : `${dc} m de montée en plus` });

  // known steps and possible steps (« à vérifier ») are never merged into one claim
  const dv = r.stairsVerified - ref.stairsVerified;
  const dsus = r.stairsSuspected - ref.stairsSuspected;
  const ds = dv + dsus;
  if (ds !== 0) {
    const kind = dv === 0 ? 'avec marches possibles' : dsus === 0 ? 'avec marches' : 'avec marches, connues ou possibles,';
    out.push({ key: 'stairs', gain: ds < 0, text: ds < 0 ? `${plural(-ds, 'passage')} ${kind} en moins` : `${plural(ds, 'passage')} ${kind} en plus` });
  }

  const db = r.busyRoadLength - ref.busyRoadLength;
  if (Math.abs(db) >= FELT.busy) out.push({ key: 'busy', gain: db < 0, text: db < 0 ? `${fmtDist(-db)} de grands axes en moins` : `${fmtDist(db)} de grands axes en plus` });

  const dp = r.parkLength - ref.parkLength;
  if (Math.abs(dp) >= FELT.park) out.push({ key: 'park', gain: dp > 0, text: dp > 0 ? `${fmtDist(dp)} de plus dans des parcs` : `${fmtDist(-dp)} de moins dans des parcs` });

  const dsh = r.shadePercent - ref.shadePercent;
  if (r.shadeCounts && ref.shadeCounts && Math.abs(dsh) >= FELT.shade) out.push({ key: 'shade', gain: dsh > 0, text: `${r.shadePercent} % à l’ombre au lieu de ${ref.shadePercent} %` });

  const dh = r.heritage.length - ref.heritage.length;
  if (Math.abs(dh) >= FELT.heritage)
    out.push({ key: 'heritage', gain: dh > 0, text: dh > 0 ? `${plural(dh, 'lieu de patrimoine', 'lieux de patrimoine')} de plus` : `${plural(-dh, 'lieu de patrimoine', 'lieux de patrimoine')} de moins` });

  const dbe = r.benches - ref.benches;
  if (Math.abs(dbe) >= FELT.benches) out.push({ key: 'benches', gain: dbe > 0, text: dbe > 0 ? `${plural(dbe, 'banc')} de plus` : `${plural(-dbe, 'banc')} de moins` });

  const dw = r.warnings.length - ref.warnings.length;
  if (dw !== 0) out.push({ key: 'checks', gain: dw < 0, text: dw < 0 ? `${plural(-dw, 'point')} à vérifier en moins` : `${plural(dw, 'point')} à vérifier en plus` });

  if (r.globalScore !== null && ref.globalScore !== null) {
    const dg = r.globalScore - ref.globalScore;
    if (Math.abs(dg) >= FELT.comfort) out.push({ key: 'comfort', gain: dg > 0, text: `un confort de ${r.globalScore} au lieu de ${ref.globalScore}` });
  }
  return out;
}

/**
 * One sentence: what the route costs, then what it brings, e.g.
 * « 4 minutes supplémentaires, mais une pente maximale réduite de 7 % à 3 % ».
 * Null when nothing differs enough to be felt.
 */
export function differenceSentence(r: RouteSummary, ref: RouteSummary, max = 2): string | null {
  const d = differences(r, ref);
  if (d.length === 0) return null;
  const costs = d.filter((x) => !x.gain);
  const gains = d.filter((x) => x.gain);
  // time leads whichever side it is on: it is what people weigh first
  const time = d.find((x) => x.key === 'time');
  const first = time ?? costs[0] ?? gains[0]!;
  const rest = (first.gain ? costs : gains).filter((x) => x !== first).slice(0, max);
  const same = (first.gain ? gains : costs).filter((x) => x !== first).slice(0, Math.max(0, max - rest.length - 1));
  const head = [first, ...same].map((x) => x.text).join(', ');
  const text = rest.length ? `${head}, mais ${rest.map((x) => x.text).join(' et ')}` : head;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The rows of the comparison table: the same figures for every route. */
export interface CompareRow {
  label: string;
  values: string[];
  /** index of the best value, when one is clearly better */
  best: number | null;
}

export function comparisonRows(routes: RouteSummary[]): CompareRow[] {
  const row = (label: string, get: (r: RouteSummary) => number | null, show: (v: number) => string, lowerIsBetter: boolean, felt: number, unknown = 'inconnue'): CompareRow => {
    const vals = routes.map(get);
    const known = vals.filter((v): v is number => v !== null);
    let best: number | null = null;
    if (known.length === routes.length && known.length > 1) {
      const target = lowerIsBetter ? Math.min(...known) : Math.max(...known);
      const others = known.filter((v) => v !== target);
      const second = others.length ? (lowerIsBetter ? Math.min(...others) : Math.max(...others)) : target;
      if (Math.abs(second - target) >= felt && known.filter((v) => v === target).length === 1) best = vals.indexOf(target);
    }
    return { label, values: vals.map((v) => (v === null ? unknown : show(v))), best };
  };
  return [
    row('Durée', (r) => r.duration, (v) => `${Math.ceil(v / 60)} min`, true, 60),
    row('Distance', (r) => r.length, fmtDist, true, 100),
    {
      ...row('Pente la plus raide', (r) => r.steepestUp?.grade ?? null, fmtPct, true, FELT.slope),
      values: routes.map((r) => (r.steepestUp ? `${fmtPct(r.steepestUp.grade)}${r.steepestUp.source === 'estimated' ? ' (estimée)' : ''}` : 'inconnue')),
    },
    row('Montée', (r) => r.climb, (v) => `${Math.round(v)} m`, true, FELT.climb),
    {
      ...row('Passages avec marches', (r) => r.stairsVerified + r.stairsSuspected, String, true, 1),
      values: routes.map((r) => (r.stairsSuspected ? `${r.stairsVerified} connus, ${r.stairsSuspected} possibles` : String(r.stairsVerified))),
    },
    row('Grands axes', (r) => r.busyRoadLength, fmtDist, true, FELT.busy),
    row('Points à vérifier', (r) => r.warnings.length, String, true, 1),
    row('Confort', (r) => r.globalScore, (v) => `${v}/100`, false, FELT.comfort, 'Non noté'),
  ];
}

/**
 * The recommended route's line: what it brings compared with the fastest one, then what it costs,
 * e.g. « Par rapport au plus rapide : 6 passages avec marches en moins, pour 2 minutes de plus ».
 * Null when it brings nothing measurable (the card then shows the engine's own reason).
 */
export function advantageSentence(best: RouteSummary, others: RouteSummary[]): string | null {
  const ref = others.find((r) => r.role === 'fastest') ?? others[0];
  if (!ref) return null;
  const d = differences(best, ref);
  const gains = d.filter((x) => x.gain && x.key !== 'time' && x.key !== 'comfort').slice(0, 2);
  if (gains.length === 0) return null;
  const time = d.find((x) => x.key === 'time' && !x.gain);
  const cost = time ? `, pour ${time.text.replace(' supplémentaires', ' de plus')}` : '';
  return `Par rapport à « ${ref.title.charAt(0).toLowerCase()}${ref.title.slice(1)} » : ${gains.map((x) => x.text).join(' et ')}${cost}.`;
}

/**
 * When another route has a clearly higher comfort mark than the recommended one, say so and why,
 * from the figures (the mark weighs criteria; the choice also weighs steps, data gaps and detours).
 */
export function comfortGapNote(best: RouteSummary, others: RouteSummary[]): string | null {
  if (best.globalScore === null) return null;
  const higher = others.find((o) => o.globalScore !== null && o.globalScore - best.globalScore! >= FELT.comfort);
  if (!higher) return null;
  const why = differences(best, higher).filter((x) => !x.gain && x.key !== 'time' && x.key !== 'comfort' && x.key !== 'checks')[0];
  return `Note de confort plus basse que « ${higher.title.charAt(0).toLowerCase()}${higher.title.slice(1)} » (${higher.globalScore})${why ? `, surtout pour ${why.text}` : ''}.`;
}
