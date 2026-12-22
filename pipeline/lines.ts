/**
 * TCL line shapes for the transit fallback (R-003, UX-021): the ride part of a TCL trip is drawn on
 * the real line, in its official colour. Reads data-raw/<area>/tcl-lignes-*.geojson, keeps the
 * nominal traces, simplifies them (about 6 m) and writes public/data/<area>/lines.json.
 *   npx tsx pipeline/lines.ts lyon-villeurbanne
 */
import { existsSync } from 'node:fs';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

type Pt = [number, number];
export interface LinesFile {
  builtAt: string;
  /** line code → official colour and its traces (one per direction), [lon, lat] rounded to 1e-5 */
  lines: Record<string, { colour: string; traces: Pt[][] }>;
}

const IDS = ['tcl-lignes-mf', 'tcl-lignes-tram', 'tcl-lignes-bus'];
/** the same lines the transit search leaves out: night, school and replacement lines */
const EXCLUDED_LINES = /^(PL|JD|S\d|BR)/;
const TOLERANCE_M = 6;

/** Douglas–Peucker on a local flat projection: plenty for a city. */
function simplify(pts: Pt[], tol: number): Pt[] {
  if (pts.length < 3) return pts;
  const lat0 = (pts[0]![1] * Math.PI) / 180;
  const kx = 111320 * Math.cos(lat0);
  const ky = 110540;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = [pts[a]![0] * kx, pts[a]![1] * ky];
    const [bx, by] = [pts[b]![0] * kx, pts[b]![1] * ky];
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy || 1;
    let worst = -1;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const px = pts[i]![0] * kx;
      const py = pts[i]![1] * ky;
      const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
      const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
      if (d > worst) {
        worst = d;
        at = i;
      }
    }
    if (worst > tol) {
      keep[at] = 1;
      stack.push([a, at], [at, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

const round = (p: number[]): Pt => [Math.round(p[0]! * 1e5) / 1e5, Math.round(p[1]! * 1e5) / 1e5];

export async function buildLines(areaId: string): Promise<LinesFile | null> {
  const raw = join('data-raw', areaId);
  const files = IDS.map((id) => join(raw, `${id}.geojson`)).filter((f) => existsSync(f));
  if (!files.length) return null;
  const lines: LinesFile['lines'] = {};
  for (const f of files) {
    const fc = JSON.parse(await readFile(f, 'utf8')) as { features: { properties: Record<string, unknown>; geometry: { type: string; coordinates: number[][][] | number[][] } | null }[] };
    // nominal traces only, when a line has any (others are short turns and depot runs)
    const nominal = new Set(fc.features.filter((x) => x.properties.type_trace === 'NOM').map((x) => String(x.properties.ligne)));
    for (const ft of fc.features) {
      const line = String(ft.properties.ligne ?? '');
      if (!line || EXCLUDED_LINES.test(line) || !ft.geometry) continue;
      if (nominal.has(line) && ft.properties.type_trace !== 'NOM') continue;
      const parts = ft.geometry.type === 'MultiLineString' ? (ft.geometry.coordinates as number[][][]) : [ft.geometry.coordinates as number[][]];
      // the parts of one trace follow each other: joined, they make the whole trip of the line
      const joined = parts.flat().map(round);
      const entry = (lines[line] ??= { colour: String(ft.properties.couleur_hex ?? '#6f7b8e'), traces: [] });
      entry.traces.push(simplify(joined, TOLERANCE_M));
    }
  }
  return { builtAt: new Date().toISOString(), lines };
}

export async function writeLines(areaId: string): Promise<void> {
  const file = await buildLines(areaId);
  if (!file) return console.log('  (pas de tracés de lignes TCL : lines.json non écrit)');
  const out = join('public', 'data', areaId);
  await mkdir(out, { recursive: true });
  const path = join(out, 'lines.json');
  const previous = await readFile(path, 'utf8').then((t) => JSON.parse(t) as LinesFile).catch(() => null);
  if (previous && JSON.stringify(previous.lines) === JSON.stringify(file.lines)) return console.log('  Tracés TCL inchangés : fichier conservé.');
  await writeFile(path, JSON.stringify(file));
  console.log(`  Écrit ${path} (${Object.keys(file.lines).length} lignes)`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  writeLines(process.argv[2] ?? 'lyon-villeurbanne').catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
