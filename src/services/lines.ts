import type { LonLat } from '../core/geo';
import { haversine } from '../core/geo';

/** TCL line shapes and colours (public/data/<area>/lines.json), loaded the first time a TCL option is shown. */
export interface LinesFile {
  builtAt: string;
  lines: Record<string, { colour: string; traces: LonLat[][] }>;
}

let pending: Promise<LinesFile | null> | null = null;
export function loadLines(area = 'lyon-villeurbanne'): Promise<LinesFile | null> {
  pending ??= fetch(`${import.meta.env.BASE_URL}data/${area}/lines.json`)
    .then((r) => (r.ok ? (r.json() as Promise<LinesFile>) : null))
    .catch(() => {
      pending = null;
      return null;
    });
  return pending;
}

/** Below this, a stop is taken to be on the trace. */
const ON_TRACE_M = 150;

function nearest(trace: LonLat[], p: LonLat): { i: number; d: number } {
  let best = { i: -1, d: Infinity };
  trace.forEach((q, i) => {
    const d = haversine(p, q);
    if (d < best.d) best = { i, d };
  });
  return best;
}

/**
 * The part of a line between two stops, on the line's real trace; a straight segment when no
 * trace passes near both stops (the map then still shows where the ride goes).
 */
export function rideShape(file: LinesFile | null, line: string, board: LonLat, alight: LonLat): { coordinates: LonLat[]; colour: string | null; exact: boolean } {
  const entry = file?.lines[line];
  if (entry) {
    let pick: LonLat[] | null = null;
    for (const t of entry.traces) {
      const a = nearest(t, board);
      const b = nearest(t, alight);
      if (a.d > ON_TRACE_M || b.d > ON_TRACE_M || a.i === b.i) continue;
      const part = a.i < b.i ? t.slice(a.i, b.i + 1) : t.slice(b.i, a.i + 1).reverse();
      // the trace in the right direction first; a reversed one only if no other fits
      if (a.i < b.i) return { coordinates: [board, ...part, alight], colour: entry.colour, exact: true };
      pick ??= [board, ...part, alight];
    }
    if (pick) return { coordinates: pick, colour: entry.colour, exact: true };
    return { coordinates: [board, alight], colour: entry.colour, exact: false };
  }
  return { coordinates: [board, alight], colour: null, exact: false };
}
