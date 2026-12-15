/**
 * Downloads every WFS source for one area into data-raw/<area>/<source>.geojson.
 * Usage: npm run data:fetch -- [areaId] [sourceId...]
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { FeatureCollection } from 'geojson';
import { AREAS, SOURCES, type Area, type WfsSource } from './sources.ts';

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
  for (const src of SOURCES.filter((s) => only.length === 0 || only.includes(s.id))) {
    const fc = await fetchSource(area, src);
    await writeFile(join(dir, `${src.id}.geojson`), JSON.stringify(fc));
    meta[src.id] = { fetchedAt: new Date().toISOString(), count: fc.features.length };
  }
  await writeFile(join(dir, `_fetch-${Date.now()}.json`), JSON.stringify(meta, null, 2));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
