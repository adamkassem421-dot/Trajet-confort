/**
 * Downloads every WFS source for one area into data-raw/<area>/<source>.geojson.
 * Usage: npm run data:fetch -- [areaId] [sourceId...]
 */
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { FeatureCollection } from 'geojson';
import { AREAS, OVERPASS_ENDPOINT, OVERPASS_SOURCES, SOURCES, type Area, type OverpassSource, type WfsSource } from './sources.ts';

/** One download attempt, kept so the build can tell "checked, unchanged" from "failed". */
export interface Attempt {
  attemptedAt: string;
  ok: boolean;
  count?: number;
  /** hash of the downloaded content, to detect real changes */
  hash?: string;
  error?: string;
}

export function contentHash(fc: FeatureCollection): string {
  return createHash('sha256').update(JSON.stringify(fc.features)).digest('hex').slice(0, 16);
}

/** OpenStreetMap ways through Overpass, turned into GeoJSON lines with their tags. */
export async function fetchOverpass(area: Area, src: OverpassSource): Promise<FeatureCollection> {
  const [minLon, minLat, maxLon, maxLat] = area.bbox;
  const query = src.query.replaceAll('{{bbox}}', `${minLat},${minLon},${maxLat},${maxLon}`);
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(OVERPASS_ENDPOINT, {
        method: 'POST',
        headers: { 'User-Agent': 'ton-trajet-confort-pipeline', 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ data: query }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} (Overpass)`);
      const json = (await res.json()) as {
        elements: { type: string; id: number; tags?: Record<string, string>; geometry?: { lat: number; lon: number }[]; lat?: number; lon?: number; center?: { lat: number; lon: number } }[];
      };
      if (src.shape === 'points') {
        const points = json.elements
          .map((el) => ({ el, at: el.type === 'node' ? (el.lat !== undefined && el.lon !== undefined ? { lat: el.lat, lon: el.lon } : undefined) : el.center }))
          .filter((x) => x.at)
          .map(({ el, at }) => ({
            type: 'Feature' as const,
            id: el.id,
            properties: { amenity: el.tags?.amenity ?? '', opening_hours: el.tags?.opening_hours ?? '' },
            geometry: { type: 'Point' as const, coordinates: [at!.lon, at!.lat] },
          }));
        process.stdout.write(`  ${src.id}: ${points.length} lieux\n`);
        return { type: 'FeatureCollection', features: points };
      }
      const features = json.elements
        .filter((el) => el.type === 'way' && el.geometry && el.geometry.length > 1)
        .map((el) => ({
          type: 'Feature' as const,
          id: el.id,
          properties: { highway: el.tags?.highway ?? '', lit: el.tags?.lit ?? '' },
          geometry: { type: 'LineString' as const, coordinates: el.geometry!.map((g) => [g.lon, g.lat]) },
        }));
      process.stdout.write(`  ${src.id}: ${features.length} voies\n`);
      return { type: 'FeatureCollection', features };
    } catch (err) {
      if (attempt >= 3) throw err;
      await new Promise((r) => setTimeout(r, 10_000 * attempt));
    }
  }
}

const PAGE = 5000;

function bboxParam(area: Area, src: WfsSource): string {
  const [minLon, minLat, maxLon, maxLat] = area.bbox;
  const coords = src.bboxOrder === 'latlon' ? [minLat, minLon, maxLat, maxLon] : [minLon, minLat, maxLon, maxLat];
  return `${coords.join(',')},urn:ogc:def:crs:EPSG::4326`;
}

async function getJson(url: string, attempt = 1): Promise<FeatureCollection> {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'ton-trajet-confort-pipeline' } });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return (await res.json()) as FeatureCollection;
  } catch (err) {
    if (attempt >= 4) throw err;
    await new Promise((r) => setTimeout(r, 2000 * attempt));
    return getJson(url, attempt + 1);
  }
}

export async function fetchSource(area: Area, src: WfsSource): Promise<FeatureCollection> {
  const features: FeatureCollection['features'] = [];
  for (let start = 0; ; start += PAGE) {
    const params = new URLSearchParams({
      SERVICE: 'WFS',
      VERSION: '2.0.0',
      REQUEST: 'GetFeature',
      TYPENAMES: src.typeName,
      OUTPUTFORMAT: 'application/json',
      SRSNAME: 'EPSG:4326',
      COUNT: String(PAGE),
      STARTINDEX: String(start),
      BBOX: bboxParam(area, src),
    });
    const page = await getJson(`${src.endpoint}?${params}`);
    features.push(...page.features);
    process.stdout.write(`\r  ${src.id}: ${features.length} objets`);
    if (page.features.length < PAGE) break;
  }
  process.stdout.write('\n');
  return { type: 'FeatureCollection', features };
}

async function main() {
  const [areaId = 'lyon-villeurbanne', ...only] = process.argv.slice(2);
  const area = AREAS[areaId];
  if (!area) throw new Error(`Zone inconnue : ${areaId}`);
  const dir = join('data-raw', area.id);
  await mkdir(dir, { recursive: true });
  const meta: Record<string, { fetchedAt: string; count: number }> = {};
  const attempts: Record<string, Attempt> = {};
  const wanted = (id: string) => only.length === 0 || only.includes(id);
  const jobs: { id: string; run: () => Promise<FeatureCollection> }[] = [
    ...SOURCES.filter((s) => wanted(s.id)).map((src) => ({ id: src.id, run: () => fetchSource(area, src) })),
    ...OVERPASS_SOURCES.filter((s) => wanted(s.id)).map((src) => ({ id: src.id, run: () => fetchOverpass(area, src) })),
  ];
  let failures = 0;
  for (const job of jobs) {
    const attemptedAt = new Date().toISOString();
    try {
      const fc = await job.run();
      await writeFile(join(dir, `${job.id}.geojson`), JSON.stringify(fc));
      meta[job.id] = { fetchedAt: attemptedAt, count: fc.features.length };
      attempts[job.id] = { attemptedAt, ok: true, count: fc.features.length, hash: contentHash(fc) };
    } catch (err) {
      // keep the last good file: the build goes on with it and the status says how old it is
      failures++;
      attempts[job.id] = { attemptedAt, ok: false, error: (err as Error).message.slice(0, 200) };
      console.error(`  ${job.id} : échec (${(err as Error).message}) — les dernières données valides sont conservées`);
    }
  }
  const stamp = Date.now();
  await writeFile(join(dir, `_fetch-${stamp}.json`), JSON.stringify(meta, null, 2));
  await writeFile(join(dir, `_attempts-${stamp}.json`), JSON.stringify(attempts, null, 2));
  if (failures === jobs.length && jobs.length > 0) throw new Error('Aucune source n’a pu être téléchargée.');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
