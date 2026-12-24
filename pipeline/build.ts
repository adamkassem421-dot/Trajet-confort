/**
 * Builds the enriched walking network for one area from the files downloaded by fetch.ts.
 * Output: public/data/<area>/network.json and works.json
 * Usage: npm run data:build -- [areaId]
 */
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { writeLines } from './lines';
import { join } from 'node:path';
import Flatbush from 'flatbush';
import type { Feature, FeatureCollection, LineString, MultiLineString, MultiPolygon, Point, Polygon } from 'geojson';
import {
  axisBearing,
  axisDiff,
  LocalProjection,
  pointInRing,
  pointSegment,
  segmentsIntersect,
} from '../src/core/geo.ts';
import { profileEffort, reversePieces, smoothProfile, type Surface } from '../src/core/effort.ts';
import {
  EdgeKind,
  NETWORK_VERSION,
  SlopeSource,
  StairsInfo,
  SurfaceClass,
  type NetworkFile,
  type SourceInfo,
  type SourceStatus,
  type StatusFile,
  type WorksFile,
} from '../src/core/network.ts';
import { AREAS, OVERPASS_SOURCES, SOURCES } from './sources.ts';
import { existsSync } from 'node:fs';

type XY = [number, number];

const µ = (v: number) => Math.round(v * 1e6);

async function load(dir: string, id: string): Promise<FeatureCollection> {
  return JSON.parse(await readFile(join(dir, `${id}.geojson`), 'utf8')) as FeatureCollection;
}

/* ---------- classification helpers ---------- */

const EXCLUDED_NATURES = new Set(['Type autoroutier', 'Bretelle', 'Bac ou liaison maritime']);

function kindOf(nature: string, fictif: boolean): EdgeKind {
  if (fictif) return EdgeKind.Virtual;
  switch (nature) {
    case 'Escalier':
      return EdgeKind.Stairs;
    case 'Sentier':
    case 'Chemin':
      return EdgeKind.Path;
    case 'Route empierrée':
      return EdgeKind.Track;
    case 'Rond-point':
      return EdgeKind.Roundabout;
    case 'Route à 2 chaussées':
      return EdgeKind.MajorRoad;
    default:
      return EdgeKind.Street;
  }
}

function surfaceOf(revetement: string | null | undefined): SurfaceClass {
  if (!revetement || revetement === 'Sans Objet') return SurfaceClass.Unknown;
  const r = revetement.toLowerCase();
  if (r.includes('dalle')) return SurfaceClass.Medium; // granite or stone slabs are flat but jointed
  if (r.includes('pavé') || r.includes('sable') || r.includes('stabilisé') || r.includes('végétation') || r.includes('gravillon') || r.includes('terre'))
    return SurfaceClass.Rough;
  if (r.includes('désactivé') || r.includes('dalle') || r.includes('résine')) return SurfaceClass.Medium;
  if (r.includes('bitum') || r.includes('asphalte') || r.includes('béton') || r.includes('enrobé')) return SurfaceClass.Smooth;
  return SurfaceClass.Unknown;
}

const SURFACE_NAME: Record<SurfaceClass, Surface> = {
  [SurfaceClass.Unknown]: 'unknown',
  [SurfaceClass.Smooth]: 'smooth',
  [SurfaceClass.Medium]: 'medium',
  [SurfaceClass.Rough]: 'rough',
};

function trafficOf(hierarchy: string | null | undefined, speed: number, importance: string, kind: EdgeKind): number {
  if (kind === EdgeKind.Path || kind === EdgeKind.Stairs || kind === EdgeKind.Track) return 0;
  if (hierarchy?.startsWith('Niv. 4') || hierarchy?.startsWith('Niv. 5') || speed >= 70) return 3;
  if (hierarchy?.startsWith('Niv. 2') || hierarchy?.startsWith('Niv. 3p') || speed >= 50 || importance <= '3') return 2;
  if (speed > 0 || hierarchy) return 1;
  return -1;
}

const MAX_PLAUSIBLE_GRADE = 0.35;

const HEAT: Record<string, number> = { 'effet rafraîchissant': 0, faible: 1, moyen: 2, fort: 3 };

/* ---------- main ---------- */

async function main() {
  const areaId = process.argv[2] ?? 'lyon-villeurbanne';
  const area = AREAS[areaId];
  if (!area) throw new Error(`Zone inconnue : ${areaId}`);
  const raw = join('data-raw', area.id);
  const proj = new LocalProjection((area.bbox[0] + area.bbox[2]) / 2, (area.bbox[1] + area.bbox[3]) / 2);
  const P = (c: number[]): XY => proj.toXY([c[0]!, c[1]!]);

  // fetch metadata for source dates
  const fetchedAt: Record<string, string> = {};
  for (const f of (await readdir(raw)).filter((n) => n.startsWith('_fetch-')).sort()) {
    const meta = JSON.parse(await readFile(join(raw, f), 'utf8')) as Record<string, { fetchedAt: string }>;
    for (const [k, v] of Object.entries(meta)) fetchedAt[k] = v.fetchedAt;
  }

  console.log('Lecture des données…');
  const troncons = await load(raw, 'bdtopo-troncons');
  const chaussees = await load(raw, 'gl-chaussees-trottoirs');
  const steps = await load(raw, 'gl-escaliers');
  const canopy = await load(raw, 'gl-strate-arboree');
  const heat = await load(raw, 'gl-ilots-chaleur');
  const benches = await load(raw, 'gl-bancs');
  const toilets = await load(raw, 'gl-toilettes');
  const fountains = await load(raw, 'gl-fontaines');
  const metro = await load(raw, 'gl-metro-acces');
  const stopsFc = await load(raw, 'tcl-arrets');
  const sda = await load(raw, 'gl-itineraires-sda');
  const works = await load(raw, 'gl-chantiers');
  const empty: FeatureCollection = { type: 'FeatureCollection', features: [] };
  const optional = async (id: string) => (existsSync(join(raw, `${id}.geojson`)) ? load(raw, id) : (console.log(`  (pas de fichier ${id} : ignoré)`), empty));
  const parks = await optional('gl-parcs');
  const tourism = await optional('gl-lieux-tourisme');
  const osmLit = await optional('osm-eclairage');
  const frontage = await optional('gl-commerces');
  const outings = await optional('osm-sorties');

  const inseeSet = new Set(area.insee);

  /* ---- 1. walkable sections ---- */
  interface Section {
    coords: number[][]; // lon, lat, z
    kind: EdgeKind;
    name: string;
    importance: string;
    roadWidth: number;
  }
  const sections: Section[] = [];
  for (const f of troncons.features as Feature<LineString>[]) {
    const p = f.properties as Record<string, unknown>;
    if (p.etat_de_l_objet !== 'En service') continue;
    const nature = String(p.nature);
    if (EXCLUDED_NATURES.has(nature)) continue;
    if (p.acces_pieton === 'A péage') continue;
    const level = Number(p.position_par_rapport_au_sol ?? 0);
    const importance = String(p.importance ?? '6');
    // underground: only pedestrian passages and the Croix-Rousse "mode doux" tube; road tunnels and underpasses are closed to walkers
    const rawName = String(p.nom_collaboratif_gauche ?? '');
    if (level < 0 && !['Sentier', 'Chemin', 'Escalier', 'Route empierrée'].includes(nature) && !rawName.includes('MODE DOUX')) continue;
    const insL = String(p.insee_commune_gauche ?? '');
    const insR = String(p.insee_commune_droite ?? '');
    if (!inseeSet.has(insL) && !inseeSet.has(insR)) continue;
    const name = String(p.nom_voie_ban_gauche ?? p.nom_collaboratif_gauche ?? p.nom_voie_ban_droite ?? '') || '';
    sections.push({
      coords: f.geometry.coordinates as number[][],
      kind: kindOf(nature, Boolean(p.fictif)),
      name,
      importance,
      roadWidth: Number(p.largeur_de_chaussee ?? 0) || 6,
    });
  }
  console.log(`  ${sections.length} tronçons piétons`);

  /* ---- 2. nodes and connected component ---- */
  const nodeIndex = new Map<string, number>();
  const nodeCoords: number[][] = [];
  const nodeOf = (c: number[]) => {
    const key = `${c[0]!.toFixed(7)},${c[1]!.toFixed(7)}`;
    let id = nodeIndex.get(key);
    if (id === undefined) {
      id = nodeCoords.length;
      nodeIndex.set(key, id);
      nodeCoords.push(c);
    }
    return id;
  };
  const ends = sections.map((s) => [nodeOf(s.coords[0]!), nodeOf(s.coords.at(-1)!)] as const);
  // union-find for the largest component
  const parent = nodeCoords.map((_, i) => i);
  const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x]!)));
  for (const [a, b] of ends) parent[find(a)] = find(b);
  const compSize = new Map<number, number>();
  for (let i = 0; i < nodeCoords.length; i++) compSize.set(find(i), (compSize.get(find(i)) ?? 0) + 1);
  const mainComp = [...compSize.entries()].sort((x, y) => y[1] - x[1])[0]![0];
  const keepSection = ends.map(([a]) => find(a) === mainComp);
  console.log(`  composante principale : ${compSize.get(mainComp)} nœuds sur ${nodeCoords.length}`);

  /* ---- 3. spatial indexes ---- */
  // Grand Lyon road inventory segments
  const glFeatures = chaussees.features as Feature<LineString | MultiLineString>[];
  const glSegs: { f: number; ax: number; ay: number; bx: number; by: number; axis: number }[] = [];
  glFeatures.forEach((f, fi) => {
    const lines = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const line of lines)
      for (let k = 1; k < line.length; k++) {
        const [ax, ay] = P(line[k - 1]!);
        const [bx, by] = P(line[k]!);
        glSegs.push({ f: fi, ax, ay, bx, by, axis: axisBearing(ax, ay, bx, by) });
      }
  });
  const glIdx = new Flatbush(glSegs.length);
  for (const s of glSegs) glIdx.add(Math.min(s.ax, s.bx), Math.min(s.ay, s.by), Math.max(s.ax, s.bx), Math.max(s.ay, s.by));
  glIdx.finish();

  // accessibility plan segments (same matching approach)
  const sdaSegs: { ax: number; ay: number; bx: number; by: number; axis: number }[] = [];
  for (const f of sda.features as Feature<LineString | MultiLineString>[]) {
    const lines = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const line of lines)
      for (let k = 1; k < line.length; k++) {
        const [ax, ay] = P(line[k - 1]!);
        const [bx, by] = P(line[k]!);
        sdaSegs.push({ ax, ay, bx, by, axis: axisBearing(ax, ay, bx, by) });
      }
  }
  const sdaIdx = new Flatbush(Math.max(1, sdaSegs.length));
  for (const s of sdaSegs) sdaIdx.add(Math.min(s.ax, s.bx), Math.min(s.ay, s.by), Math.max(s.ax, s.bx), Math.max(s.ay, s.by));
  if (sdaSegs.length === 0) sdaIdx.add(0, 0, 0, 0);
  sdaIdx.finish();

  // step outlines
  const stepSegs: [number, number, number, number][] = [];
  for (const f of steps.features as Feature<LineString | MultiLineString>[]) {
    const lines = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const line of lines)
      for (let k = 1; k < line.length; k++) {
        const [ax, ay] = P(line[k - 1]!);
        const [bx, by] = P(line[k]!);
        stepSegs.push([ax, ay, bx, by]);
      }
  }
  const stepIdx = new Flatbush(stepSegs.length);
  for (const [ax, ay, bx, by] of stepSegs) stepIdx.add(Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by));
  stepIdx.finish();

  // polygons (canopy, heat)
  const polyIndex = (fc: FeatureCollection) => {
    const rings: { outer: XY[]; holes: XY[][]; props: Record<string, unknown> }[] = [];
    for (const f of fc.features as Feature<Polygon | MultiPolygon>[]) {
      if (!f.geometry) continue;
      const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
      for (const poly of polys) {
        rings.push({
          outer: poly[0]!.map((c) => P(c)),
          holes: poly.slice(1).map((r) => r.map((c) => P(c))),
          props: (f.properties ?? {}) as Record<string, unknown>,
        });
      }
    }
    const idx = new Flatbush(Math.max(1, rings.length));
    for (const r of rings) {
      const xs = r.outer.map((p) => p[0]);
      const ys = r.outer.map((p) => p[1]);
      idx.add(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys));
    }
    if (rings.length === 0) idx.add(0, 0, 0, 0);
    idx.finish();
    const hit = (x: number, y: number) => {
      for (const i of idx.search(x, y, x, y)) {
        const r = rings[i];
        if (r && pointInRing(x, y, r.outer) && !r.holes.some((h) => pointInRing(x, y, h))) return r;
      }
      return undefined;
    };
    return { rings, idx, hit };
  };
  console.log('Index spatiaux…');
  const canopyIdx = polyIndex(canopy);
  const heatIdx = polyIndex(heat);
  const parkIdx = polyIndex(parks);

  // heritage places to discover on the way (Apidae "patrimoine culturel")
  const heritage = (tourism.features as Feature<Point>[])
    .filter((f) => f.geometry && f.properties?.type === 'PATRIMOINE_CULTUREL' && f.properties?.nom)
    .map((f) => ({ name: String(f.properties!.nom), lon: f.geometry.coordinates[0]!, lat: f.geometry.coordinates[1]!, xy: P(f.geometry.coordinates) }));
  const heritageIdx = new Flatbush(Math.max(1, heritage.length));
  for (const h of heritage) heritageIdx.add(h.xy[0], h.xy[1], h.xy[0], h.xy[1]);
  if (heritage.length === 0) heritageIdx.add(0, 0, 0, 0);
  heritageIdx.finish();

  // PLU-H commercial frontage: polygons along building fronts, so a street counts when its
  // centreline passes within FRONTAGE_M of one (the polygon sits a few metres from the axis)
  const FRONTAGE_M = 14;
  const frontSegs: [number, number, number, number][] = [];
  for (const f of frontage.features as Feature<Polygon | MultiPolygon>[]) {
    if (!f.geometry) continue;
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const poly of polys) {
      const ring = poly[0]!.map((c) => P(c));
      for (let k = 1; k < ring.length; k++) frontSegs.push([ring[k - 1]![0], ring[k - 1]![1], ring[k]![0], ring[k]![1]]);
    }
  }
  const frontIdx = new Flatbush(Math.max(1, frontSegs.length));
  for (const [ax, ay, bx, by] of frontSegs) frontIdx.add(Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by));
  if (frontSegs.length === 0) frontIdx.add(0, 0, 0, 0);
  frontIdx.finish();
  const nearFrontage = (x: number, y: number) =>
    frontIdx.search(x - FRONTAGE_M, y - FRONTAGE_M, x + FRONTAGE_M, y + FRONTAGE_M).some((i) => {
      const sg = frontSegs[i];
      return !!sg && pointSegment(x, y, sg[0], sg[1], sg[2], sg[3])[0] <= FRONTAGE_M;
    });

  // places that keep a street busy in the evening and at night (OpenStreetMap amenities)
  const LATE = /-0[2-7]:\d\d|-01:[3-5]\d|24\/7|00:00-24:00/;
  // opening hours that say a place closes by 20 h every day it opens: it keeps no street busy after dark
  const closesEarly = (hours: string) => {
    const ranges = [...hours.matchAll(/(\d\d):(\d\d)-(\d\d):(\d\d)/g)].map((m) => [Number(m[1]) + Number(m[2]) / 60, Number(m[3]) + Number(m[4]) / 60] as const);
    return ranges.length > 0 && ranges.every(([open, close]) => close > open && close <= 20);
  };
  const outingPts = (outings.features as Feature<Point>[])
    .filter((f) => f.geometry)
    .map((f) => {
      const amenity = String(f.properties?.amenity ?? '');
      const hours = String(f.properties?.opening_hours ?? '');
      const kind = amenity === 'nightclub' || LATE.test(hours) ? 2 : closesEarly(hours) ? -1 : amenity === 'bar' || amenity === 'pub' || amenity === 'biergarten' ? 1 : 0;
      return { xy: P(f.geometry.coordinates), kind };
    })
    .filter((o) => o.kind >= 0);
  const outingIdx = new Flatbush(Math.max(1, outingPts.length));
  for (const o of outingPts) outingIdx.add(o.xy[0], o.xy[1], o.xy[0], o.xy[1]);
  if (outingPts.length === 0) outingIdx.add(0, 0, 0, 0);
  outingIdx.finish();

  // OpenStreetMap lighting: way segments with a documented lit tag
  const litSegs: { ax: number; ay: number; bx: number; by: number; axis: number; lit: number }[] = [];
  for (const f of osmLit.features as Feature<LineString>[]) {
    const tag = String(f.properties?.lit ?? '');
    const code = ['yes', '24/7', 'automatic', 'sunset-sunrise'].includes(tag) ? 3 : ['no', 'disused'].includes(tag) ? 4 : 0;
    if (!code || !f.geometry) continue;
    const line = f.geometry.coordinates;
    for (let k = 1; k < line.length; k++) {
      const [ax, ay] = P(line[k - 1]!);
      const [bx, by] = P(line[k]!);
      litSegs.push({ ax, ay, bx, by, axis: axisBearing(ax, ay, bx, by), lit: code });
    }
  }
  const litIdx = new Flatbush(Math.max(1, litSegs.length));
  for (const g of litSegs) litIdx.add(Math.min(g.ax, g.bx), Math.min(g.ay, g.by), Math.max(g.ax, g.bx), Math.max(g.ay, g.by));
  if (litSegs.length === 0) litIdx.add(0, 0, 0, 0);
  litIdx.finish();
  let litDocumented = 0;

  const pointsXY = (fc: FeatureCollection) =>
    (fc.features as Feature<Point>[]).filter((f) => f.geometry).map((f) => P(f.geometry.coordinates));
  const benchXY = pointsXY(benches);
  const benchIdx = new Flatbush(benchXY.length);
  for (const [x, y] of benchXY) benchIdx.add(x, y, x, y);
  benchIdx.finish();

  /* ---- 4. edges ---- */
  console.log('Calcul des attributs des tronçons…');
  const keptNodes = new Map<number, number>();
  const outNodes: number[] = [];
  const mapNode = (n: number) => {
    let id = keptNodes.get(n);
    if (id === undefined) {
      id = outNodes.length / 2;
      keptNodes.set(n, id);
      const c = nodeCoords[n]!;
      outNodes.push(µ(c[0]!), µ(c[1]!));
    }
    return id;
  };
  const names: string[] = [''];
  const nameId = new Map<string, number>([['', 0]]);
  const E: NetworkFile['edges'] = {
    a: [], b: [], geomStart: [0], geom: [], length: [], kind: [], name: [],
    walkAB: [], walkBA: [], wheelAB: [], wheelBA: [], climbAB: [], climbBA: [], maxUpAB: [], maxUpBA: [],
    slopeSource: [], slopeDocumented: [], stairs: [], sidewalkMax: [], sidewalkMin: [], surface: [], speed: [],
    traffic: [], shade: [], heat: [], benches: [], lit: [], accessPlan: [], park: [], heritage: [],
    shops: [], venues: [], bars: [], lateVenues: [],
  };
  const edgeXY: XY[][] = [];

  let matchedGL = 0;
  let suspectedStairs = 0;
  sections.forEach((s, si) => {
    if (!keepSection[si]) return;
    const xy = s.coords.map((c) => P(c));
    // cumulative distance + elevation profile
    const prof: [number, number][] = [[0, s.coords[0]![2] ?? 0]];
    let len = 0;
    for (let k = 1; k < xy.length; k++) {
      len += Math.hypot(xy[k]![0] - xy[k - 1]![0], xy[k]![1] - xy[k - 1]![1]);
      prof.push([len, s.coords[k]![2] ?? 0]);
    }
    if (len < 0.5) return;

    // sample points along the line for matching
    const sampleAt = (t: number): { x: number; y: number; axis: number } => {
      const target = t * len;
      let acc = 0;
      for (let k = 1; k < xy.length; k++) {
        const seg = Math.hypot(xy[k]![0] - xy[k - 1]![0], xy[k]![1] - xy[k - 1]![1]);
        if (acc + seg >= target || k === xy.length - 1) {
          const u = seg === 0 ? 0 : (target - acc) / seg;
          const [ax, ay] = xy[k - 1]!;
          const [bx, by] = xy[k]!;
          return { x: ax + u * (bx - ax), y: ay + u * (by - ay), axis: axisBearing(ax, ay, bx, by) };
        }
        acc += seg;
      }
      return { x: xy[0]![0], y: xy[0]![1], axis: 0 };
    };
    const samples = [0.25, 0.5, 0.75].map(sampleAt);

    // Grand Lyon road inventory match: vote across samples
    let gl: Record<string, unknown> | undefined;
    if (s.kind !== EdgeKind.Stairs && s.kind !== EdgeKind.Path) {
      const votes = new Map<number, number>();
      for (const sm of samples) {
        let best = -1;
        let bestD = 9;
        for (const i of glIdx.search(sm.x - 9, sm.y - 9, sm.x + 9, sm.y + 9)) {
          const g = glSegs[i]!;
          if (axisDiff(g.axis, sm.axis) > 30) continue;
          const [d] = pointSegment(sm.x, sm.y, g.ax, g.ay, g.bx, g.by);
          if (d < bestD) {
            bestD = d;
            best = g.f;
          }
        }
        if (best >= 0) votes.set(best, (votes.get(best) ?? 0) + 1);
      }
      const top = [...votes.entries()].sort((x, y) => y[1] - x[1])[0];
      if (top && (top[1] >= 2 || len < 30)) {
        gl = glFeatures[top[0]]!.properties as Record<string, unknown>;
        matchedGL++;
      }
    }

    // accessibility plan
    let inPlan = 0;
    if (s.kind !== EdgeKind.Stairs) {
      let hits = 0;
      for (const sm of samples)
        for (const i of sdaIdx.search(sm.x - 8, sm.y - 8, sm.x + 8, sm.y + 8)) {
          const g = sdaSegs[i];
          if (!g || axisDiff(g.axis, sm.axis) > 30) continue;
          if (pointSegment(sm.x, sm.y, g.ax, g.ay, g.bx, g.by)[0] < 8) {
            hits++;
            break;
          }
        }
      inPlan = hits >= 2 ? 1 : 0;
    }

    // stairs: IGN staircase, or Grand Lyon step outlines crossing the centreline
    let stairs = s.kind === EdgeKind.Stairs ? StairsInfo.Verified : StairsInfo.None;
    if (stairs === StairsInfo.None) {
      let crossings = 0;
      for (let k = 1; k < xy.length && crossings < 2; k++) {
        const [ax, ay] = xy[k - 1]!;
        const [bx, by] = xy[k]!;
        for (const i of stepIdx.search(Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by))) {
          const [cx, cy, dx, dy] = stepSegs[i]!;
          if (segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy)) crossings++;
        }
      }
      if (crossings >= 2) {
        stairs = StairsInfo.Suspected;
        suspectedStairs++;
      }
    }

    // surface
    let surface = SurfaceClass.Unknown;
    if (gl) {
      const sl = surfaceOf(gl.revetementtrottoirdroit as string);
      const sr = surfaceOf(gl.revetementtrottoirgauche as string);
      // the best side is what a careful walker picks
      const known = [sl, sr].filter((v) => v !== SurfaceClass.Unknown);
      surface = known.length ? (Math.min(...known) as SurfaceClass) : SurfaceClass.Unknown;
    }
    if (s.kind === EdgeKind.Track) surface = SurfaceClass.Rough;

    // slope profile from IGN altitudes; Grand Lyon documented max slope when available
    // IGN altitudes are ±1.5 m, so gradients are measured over at least 20 m (15 m for shorter
    // sections) and anything steeper than 35 % outside a staircase is treated as an elevation error.
    const rawPieces = smoothProfile(prof, 10);
    const maxPieces = smoothProfile(prof, 20).map((p) => {
      const g = len < 20 ? (p.grade * p.length) / Math.max(p.length, 15) : p.grade;
      return { length: p.length, grade: Math.max(-1, Math.min(1, g)) };
    });
    const implausible = s.kind !== EdgeKind.Stairs && maxPieces.some((p) => Math.abs(p.grade) > MAX_PLAUSIBLE_GRADE);
    const netGrade = (prof.at(-1)![1] - prof[0]![1]) / len;
    const pieces = implausible ? [{ length: len, grade: Math.abs(netGrade) <= MAX_PLAUSIBLE_GRADE ? netGrade : 0 }] : rawPieces.map((p) => ({ length: p.length, grade: Math.max(-MAX_PLAUSIBLE_GRADE, Math.min(MAX_PLAUSIBLE_GRADE, p.grade)) }));
    const fwd = profileEffort(pieces, SURFACE_NAME[surface]);
    const back = profileEffort(reversePieces(pieces), SURFACE_NAME[surface]);
    const fwdMax = implausible ? 0 : Math.max(0, ...maxPieces.map((p) => p.grade));
    const backMax = implausible ? 0 : Math.max(0, ...maxPieces.map((p) => -p.grade));
    const documented = gl && gl.pentemaximale != null ? Number(gl.pentemaximale) * 10 : -1;

    // sidewalks
    let sidewalkMax = 0;
    let sidewalkMin = 0;
    if (gl) {
      const ws = [gl.largeurtrottoirdroit, gl.largeurtrottoirgauche].filter((v) => v != null).map(Number).filter((v) => v > 0);
      if (ws.length) {
        sidewalkMax = Math.round(Math.max(...ws) * 10);
        sidewalkMin = Math.round(Math.min(...ws) * 10);
      }
    }
    if (s.kind === EdgeKind.Path || s.kind === EdgeKind.Stairs || s.kind === EdgeKind.Track) sidewalkMax = sidewalkMin = -1;

    const speed = gl?.limitationvitesse ? Number(gl.limitationvitesse) : 0;
    const traffic = trafficOf(gl?.hierarchiefonctionnelle as string | undefined, speed, s.importance, s.kind);

    // shade: canopy over the sidewalk positions on each side, best side kept
    const offset = s.roadWidth / 2 + 1.5;
    const stepM = 5;
    let leftHits = 0;
    let rightHits = 0;
    let n = 0;
    for (let d = stepM / 2; d < len; d += stepM) {
      const sm = sampleAt(d / len);
      const rad = (sm.axis * Math.PI) / 180;
      const nx = Math.cos(rad);
      const ny = -Math.sin(rad);
      const sideOffset = s.kind === EdgeKind.Street || s.kind === EdgeKind.MajorRoad || s.kind === EdgeKind.Roundabout ? offset : 0;
      if (canopyIdx.hit(sm.x + nx * sideOffset, sm.y + ny * sideOffset)) leftHits++;
      if (canopyIdx.hit(sm.x - nx * sideOffset, sm.y - ny * sideOffset)) rightHits++;
      n++;
    }
    const shade = n ? Math.round((100 * Math.max(leftHits, rightHits)) / n) : 0;

    const mid = samples[1]!;
    const heatHit = heatIdx.hit(mid.x, mid.y);
    const heatVal = heatHit ? (HEAT[String(heatHit.props.expo_jour)] ?? -1) : -1;

    // benches within 20 m
    let benchCount = 0;
    const minX = Math.min(...xy.map((p) => p[0])) - 20;
    const minY = Math.min(...xy.map((p) => p[1])) - 20;
    const maxX = Math.max(...xy.map((p) => p[0])) + 20;
    const maxY = Math.max(...xy.map((p) => p[1])) + 20;
    for (const i of benchIdx.search(minX, minY, maxX, maxY)) {
      const [bx, by] = benchXY[i]!;
      for (let k = 1; k < xy.length; k++) {
        if (pointSegment(bx, by, xy[k - 1]![0], xy[k - 1]![1], xy[k]![0], xy[k]![1])[0] <= 20) {
          benchCount++;
          break;
        }
      }
    }

    // night lighting estimate: urban streets are normally lit, paths and tracks often are not
    let lit =
      s.kind === EdgeKind.Street || s.kind === EdgeKind.MajorRoad || s.kind === EdgeKind.Roundabout
        ? gl || s.name
          ? 1
          : 0
        : s.kind === EdgeKind.Path || s.kind === EdgeKind.Track
          ? 2
          : 0;

    // documented lighting from OpenStreetMap wins over the estimate: vote across the samples
    {
      const votes = new Map<number, number>();
      for (const sm of samples) {
        let best = 0;
        let bestD = 12;
        for (const i of litIdx.search(sm.x - 12, sm.y - 12, sm.x + 12, sm.y + 12)) {
          const g = litSegs[i];
          if (!g || axisDiff(g.axis, sm.axis) > 30) continue;
          const [d] = pointSegment(sm.x, sm.y, g.ax, g.ay, g.bx, g.by);
          if (d < bestD) {
            bestD = d;
            best = g.lit;
          }
        }
        if (best) votes.set(best, (votes.get(best) ?? 0) + 1);
      }
      const top = [...votes.entries()].sort((x, y) => y[1] - x[1])[0];
      if (top && (top[1] >= 2 || len < 30)) {
        lit = top[0];
        litDocumented++;
      }
    }

    // parks: share of the section inside a public park or garden
    let inPark = 0;
    for (const sm of samples) if (parkIdx.hit(sm.x, sm.y)) inPark++;
    const park = Math.round((100 * inPark) / samples.length);

    // shops at street level along most of the section
    let alongShops = 0;
    for (const sm of samples) if (nearFrontage(sm.x, sm.y)) alongShops++;
    const shops = alongShops / samples.length >= 0.5 ? 1 : 0;
    // restaurants, bars and late places within 25 m of the section
    const outingCount = [0, 0, 0];
    {
      const xs = xy.map((p) => p[0]);
      const ys = xy.map((p) => p[1]);
      for (const i of outingIdx.search(Math.min(...xs) - 25, Math.min(...ys) - 25, Math.max(...xs) + 25, Math.max(...ys) + 25)) {
        const o = outingPts[i];
        if (!o) continue;
        for (let k = 1; k < xy.length; k++) {
          if (pointSegment(o.xy[0], o.xy[1], xy[k - 1]![0], xy[k - 1]![1], xy[k]![0], xy[k]![1])[0] <= 25) {
            outingCount[o.kind]!++;
            break;
          }
        }
      }
    }

    // heritage places within 40 m
    let heritageCount = 0;
    {
      const xs = xy.map((p) => p[0]);
      const ys = xy.map((p) => p[1]);
      for (const i of heritageIdx.search(Math.min(...xs) - 40, Math.min(...ys) - 40, Math.max(...xs) + 40, Math.max(...ys) + 40)) {
        const h = heritage[i];
        if (!h) continue;
        for (let k = 1; k < xy.length; k++) {
          if (pointSegment(h.xy[0], h.xy[1], xy[k - 1]![0], xy[k - 1]![1], xy[k]![0], xy[k]![1])[0] <= 40) {
            heritageCount++;
            break;
          }
        }
      }
    }

    // write
    const [na, nb] = ends[si]!;
    E.a.push(mapNode(na));
    E.b.push(mapNode(nb));
    for (const c of s.coords.slice(1)) E.geom.push(µ(c[0]!), µ(c[1]!));
    E.geomStart.push(E.geom.length / 2);
    E.length.push(Math.round(len * 10));
    E.kind.push(s.kind);
    let nid = nameId.get(s.name);
    if (nid === undefined) {
      nid = names.length;
      names.push(s.name);
      nameId.set(s.name, nid);
    }
    E.name.push(nid);
    E.walkAB.push(Math.round(fwd.walk * 10));
    E.walkBA.push(Math.round(back.walk * 10));
    E.wheelAB.push(Math.round(fwd.wheel * 10));
    E.wheelBA.push(Math.round(back.wheel * 10));
    E.climbAB.push(Math.round(fwd.climb * 10));
    E.climbBA.push(Math.round(back.climb * 10));
    E.maxUpAB.push(Math.round(fwdMax * 1000));
    E.maxUpBA.push(Math.round(backMax * 1000));
    E.slopeSource.push(documented >= 0 ? SlopeSource.GrandLyonMeasured : implausible ? SlopeSource.None : SlopeSource.IgnElevation);
    E.slopeDocumented.push(documented);
    E.stairs.push(stairs);
    E.sidewalkMax.push(sidewalkMax);
    E.sidewalkMin.push(sidewalkMin);
    E.surface.push(surface);
    E.speed.push(speed);
    E.traffic.push(traffic);
    E.shade.push(shade);
    E.heat.push(heatVal);
    E.benches.push(benchCount);
    E.lit.push(lit);
    E.park!.push(park);
    E.heritage!.push(Math.min(heritageCount, 9));
    E.shops!.push(shops);
    E.venues!.push(Math.min(outingCount[0]!, 9));
    E.bars!.push(Math.min(outingCount[1]!, 9));
    E.lateVenues!.push(Math.min(outingCount[2]!, 9));
    E.accessPlan.push(inPlan);
    edgeXY.push(xy);
  });
  const edgeCount = E.a.length;
  console.log(`  ${edgeCount} tronçons, ${matchedGL} reliés à l’inventaire voirie, ${suspectedStairs} avec marches probables`);

  /* ---- 5. points of interest ---- */
  const flatPts = (fc: FeatureCollection) =>
    (fc.features as Feature<Point>[]).filter((f) => f.geometry).flatMap((f) => [µ(f.geometry.coordinates[0]!), µ(f.geometry.coordinates[1]!)]);
  // RTE-001: wheelchair access and opening hours, in the same order as flatPts (-1 unknown)
  const toiletInfo = (fc: FeatureCollection) =>
    (fc.features as Feature<Point>[]).filter((f) => f.geometry).flatMap((f) => toiletTriplet(f.properties as Record<string, unknown>));
  const inBbox = (c: number[]) => c[0]! >= area.bbox[0] && c[0]! <= area.bbox[2] && c[1]! >= area.bbox[1] && c[1]! <= area.bbox[3];
  const stops = (stopsFc.features as Feature<Point>[])
    .filter((f) => f.geometry && inBbox(f.geometry.coordinates))
    .map((f) => {
      const p = f.properties as Record<string, unknown>;
      return {
        name: String(p.nom),
        lon: f.geometry.coordinates[0]!,
        lat: f.geometry.coordinates[1]!,
        pmr: Boolean(p.pmr),
        lift: Boolean(p.ascenseur),
        escalator: Boolean(p.escalator),
        lines: String(p.desserte ?? '')
          .split(',')
          .map((d) => d.split(':')[0]!)
          .filter(Boolean)
          .filter((v, i, arr) => arr.indexOf(v) === i),
      };
    });

  /* ---- 6. works (refreshed daily) ---- */
  const edgeIdx = new Flatbush(edgeCount);
  for (const xy of edgeXY) {
    const xs = xy.map((p) => p[0]);
    const ys = xy.map((p) => p[1]);
    edgeIdx.add(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys));
  }
  edgeIdx.finish();
  const worksOut: WorksFile['works'] = [];
  for (const f of works.features as Feature<Polygon | MultiPolygon>[]) {
    if (!f.geometry) continue;
    const p = f.properties as Record<string, unknown>;
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    const touched = new Set<number>();
    const outline: number[] = [];
    for (const poly of polys) {
      const ring = poly[0]!.map((c) => P(c));
      for (const c of poly[0]!) outline.push(µ(c[0]!), µ(c[1]!));
      const xs = ring.map((q) => q[0]);
      const ys = ring.map((q) => q[1]);
      for (const ei of edgeIdx.search(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys))) {
        const xy = edgeXY[ei]!;
        // an edge is touched when one of its points or segment midpoints lies inside the works area
        const probes: XY[] = [...xy];
        for (let k = 1; k < xy.length; k++) probes.push([(xy[k - 1]![0] + xy[k]![0]) / 2, (xy[k - 1]![1] + xy[k]![1]) / 2]);
        if (probes.some(([x, y]) => pointInRing(x, y, ring))) touched.add(ei);
      }
    }
    if (touched.size === 0) continue;
    worksOut.push({
      id: String(p.gid ?? f.id),
      name: String(p.nom ?? 'Chantier'),
      detail: [p.nomchantier, p.precisionlocalisation].filter(Boolean).join(' – '),
      ...(p.descripchantierinternet ? { note: String(p.descripchantierinternet) } : {}),
      type: String(p.typeperturbation ?? ''),
      start: (p.debutchantier as string) ?? null,
      end: (p.finchantier as string) ?? null,
      edges: [...touched],
      outline,
    });
  }

  /* ---- 7. write ---- */
  const sourceInfo: SourceInfo[] = SOURCES.map((s) => ({
    id: s.id,
    label: s.label,
    producer: s.producer,
    licence: s.licence,
    url: s.url,
    fetchedAt: fetchedAt[s.id] ?? '',
  }));
  const network: NetworkFile = {
    version: NETWORK_VERSION,
    area: { id: area.id, label: area.label, bbox: area.bbox },
    builtAt: new Date().toISOString(),
    sources: sourceInfo,
    names,
    nodes: outNodes,
    edges: E,
    pois: {
      benches: flatPts(benches),
      toilets: flatPts(toilets),
      toiletInfo: toiletInfo(toilets),
      fountains: flatPts(fountains),
      metro: (metro.features as Feature<Point>[])
        .filter((f) => f.geometry)
        .map((f) => ({ name: String((f.properties as Record<string, unknown>).nom), lon: f.geometry.coordinates[0]!, lat: f.geometry.coordinates[1]! })),
      stops,
      heritage: heritage.map((h) => ({ name: h.name, lon: Math.round(h.lon * 1e6) / 1e6, lat: Math.round(h.lat * 1e6) / 1e6 })),
    },
  };
  const out = join('public', 'data', area.id);
  await mkdir(out, { recursive: true });
  // Keep the previous network file when only dates changed, so the nightly job does not
  // commit a new 3.5 MB file every day.
  const networkPath = join(out, 'network.json');
  const withoutDates = (n: NetworkFile) => JSON.stringify({ ...n, builtAt: '', sources: n.sources.map((x) => ({ ...x, fetchedAt: '' })) });
  const previous = await readFile(networkPath, 'utf8').then((t) => JSON.parse(t) as NetworkFile).catch(() => null);
  if (previous && withoutDates(previous) === withoutDates(network)) console.log('Réseau piéton inchangé : fichier conservé.');
  else await writeFile(networkPath, JSON.stringify(network));
  const worksPath = join(out, 'works.json');
  const previousWorks = await readFile(worksPath, 'utf8').then((t) => JSON.parse(t) as WorksFile).catch(() => null);
  if (!previousWorks || JSON.stringify(previousWorks.works) !== JSON.stringify(worksOut)) {
    const worksFile: WorksFile = { builtAt: new Date().toISOString(), works: worksOut };
    await writeFile(worksPath, JSON.stringify(worksFile));
  }
  await writeLines(area.id);
  await writeStatus(raw, out, area.id);
  console.log(`  éclairage documenté (OpenStreetMap) sur ${litDocumented} tronçons`);
  console.log(`Écrit ${out}/network.json (${outNodes.length / 2} nœuds, ${edgeCount} tronçons) et ${worksOut.length} chantiers`);
}

/**
 * Updates status.json from the download attempts: last attempt, last success, last real
 * change of content. Dates only move when something really happened.
 */
async function writeStatus(raw: string, out: string, areaId: string) {
  const path = join(out, 'status.json');
  const previous = await readFile(path, 'utf8').then((t) => JSON.parse(t) as StatusFile).catch(() => null);
  const prev = new Map((previous?.sources ?? []).map((x) => [x.id, x]));
  const files = (await readdir(raw)).sort();
  const attempts: Record<string, { attemptedAt: string; ok: boolean; count?: number; hash?: string; error?: string }[]> = {};
  for (const f of files.filter((n) => n.startsWith('_attempts-'))) {
    const one = JSON.parse(await readFile(join(raw, f), 'utf8')) as Record<string, { attemptedAt: string; ok: boolean }>;
    for (const [k, v] of Object.entries(one)) (attempts[k] ??= []).push(v);
  }
  // older pipeline runs only wrote _fetch files: a fetch there was a success
  const fetched: Record<string, { fetchedAt: string; count: number }> = {};
  for (const f of files.filter((n) => n.startsWith('_fetch-'))) Object.assign(fetched, JSON.parse(await readFile(join(raw, f), 'utf8')));
  const all = [...SOURCES, ...OVERPASS_SOURCES];
  const sources: SourceStatus[] = all.map((src) => {
    const base: SourceStatus = prev.get(src.id) ?? {
      id: src.id, label: src.label, producer: src.producer, licence: src.licence, url: src.url, purpose: src.purpose, refresh: src.refresh,
      lastAttempt: null, lastSuccess: null, lastChange: null, state: 'never', count: null,
    };
    const st: SourceStatus = { ...base, label: src.label, producer: src.producer, licence: src.licence, url: src.url, purpose: src.purpose, refresh: src.refresh };
    const list = (attempts[src.id] ?? []).filter((a) => !st.lastAttempt || a.attemptedAt > st.lastAttempt).sort((a, b) => a.attemptedAt.localeCompare(b.attemptedAt));
    if (list.length === 0 && st.state === 'never' && fetched[src.id]) {
      const f = fetched[src.id]!;
      Object.assign(st, { lastAttempt: f.fetchedAt, lastSuccess: f.fetchedAt, lastChange: f.fetchedAt, state: 'ok', count: f.count });
    }
    for (const a of list) {
      st.lastAttempt = a.attemptedAt;
      if (a.ok) {
        st.lastSuccess = a.attemptedAt;
        st.state = 'ok';
        st.count = a.count ?? st.count;
        delete st.error;
        if (a.hash && a.hash !== st.hash) {
          st.lastChange = a.attemptedAt;
          st.hash = a.hash;
        }
      } else {
        st.state = 'failed';
        st.error = a.error;
      }
    }
    return st;
  });
  const status: StatusFile = { area: areaId, updatedAt: new Date().toISOString(), sources };
  await writeFile(path, JSON.stringify(status, null, 1));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

/** [access 1/0/-1, opens, closes in minutes, -1 unknown] from the Métropole toilets layer. Hours
 * are kept only when one daily span covers all seven days; anything else is left unknown. */
export function toiletTriplet(p: Record<string, unknown>): [number, number, number] {
  const access = p.acceshandi === true || p.acceshandi === 'true' ? 1 : p.acceshandi === false || p.acceshandi === 'false' ? 0 : -1;
  let spec = p.openinghoursspecification as unknown;
  if (typeof spec === 'string') {
    try {
      spec = JSON.parse(spec);
    } catch {
      spec = null;
    }
  }
  const list = Array.isArray(spec) ? (spec as { opens?: string; closes?: string; dayOfWeek?: string[] }[]) : [];
  const mins = (t?: string) => (t && /^\d{2}:\d{2}/.test(t) ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) : -1);
  if (list.length === 1 && (list[0]!.dayOfWeek?.length ?? 0) === 7) {
    const o = mins(list[0]!.opens);
    const c = mins(list[0]!.closes);
    if (o >= 0 && c >= 0) return [access, o, c];
  }
  return [access, -1, -1];
}
