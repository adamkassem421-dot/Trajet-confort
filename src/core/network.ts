/**
 * The walking network file produced by the pipeline and loaded in the browser.
 * Columnar arrays keep the file small and fast to parse. Coordinates are integers
 * in micro-degrees (1e-6°, about 10 cm).
 */

export const NETWORK_VERSION = 2;

export const enum EdgeKind {
  Street = 0,
  Path = 1, // sentier, chemin
  Track = 2, // route empierrée
  Stairs = 3,
  Virtual = 4, // connexion fictive (place, traversée)
  Roundabout = 5,
  MajorRoad = 6, // route à 2 chaussées
}

/** Stair information with its provenance. */
export const enum StairsInfo {
  None = 0, // no stairs documented (street with no step crossing)
  Verified = 1, // IGN says this section is a staircase
  Suspected = 2, // Grand Lyon step outlines cross this section
}

export const enum SurfaceClass {
  Unknown = 0,
  Smooth = 1,
  Medium = 2,
  Rough = 3,
}

/** Where a slope value comes from. */
export const enum SlopeSource {
  None = 0,
  IgnElevation = 1, // computed from IGN BD TOPO altitudes (±1.5 m)
  GrandLyonMeasured = 2, // "pente maximale" of the Métropole road inventory
}

export interface SourceInfo {
  id: string;
  label: string;
  producer: string;
  licence: string;
  url: string;
  fetchedAt: string;
}

export interface NetworkFile {
  version: number;
  area: { id: string; label: string; bbox: [number, number, number, number] };
  builtAt: string;
  sources: SourceInfo[];
  names: string[];
  /** flat [lon, lat, lon, lat, ...] in micro-degrees */
  nodes: number[];
  edges: {
    a: number[];
    b: number[];
    /** start offset of each edge's geometry in `geom` (in points); length = edges + 1 */
    geomStart: number[];
    /** flat interior + end points, micro-degrees */
    geom: number[];
    /** decimetres */
    length: number[];
    kind: number[];
    name: number[];
    /** flat-equivalent decimetres, walking, a→b and b→a */
    walkAB: number[];
    walkBA: number[];
    /** flat-equivalent decimetres, manual wheelchair */
    wheelAB: number[];
    wheelBA: number[];
    /** decimetres of climb a→b (descent a→b = climb b→a) */
    climbAB: number[];
    climbBA: number[];
    /** steepest uphill gradient in per-mille, a→b and b→a */
    maxUpAB: number[];
    maxUpBA: number[];
    slopeSource: number[];
    /** documented maximum slope from Grand Lyon in per-mille, -1 when unknown */
    slopeDocumented: number[];
    stairs: number[];
    /** widest sidewalk in decimetres, 0 = unknown, -1 = pedestrian path without sidewalk data */
    sidewalkMax: number[];
    sidewalkMin: number[];
    surface: number[];
    /** km/h, 0 = unknown */
    speed: number[];
    /** 0 none (path), 1 low, 2 medium, 3 high, -1 unknown */
    traffic: number[];
    /** percentage of the walkable side covered by tree canopy, 0-100 */
    shade: number[];
    /** daytime heat exposure: -1 unknown, 0 cooling, 1 low, 2 medium, 3 strong */
    heat: number[];
    /** benches within 20 m */
    benches: number[];
    /**
     * street lighting: 0 unknown, 1 estimated lit (named urban street), 2 estimated unlit (path, track),
     * 3 documented lit, 4 documented unlit (OpenStreetMap lit tag)
     */
    lit: number[];
    /** share of the section inside a public park or garden, 0-100 (absent in version 1 files) */
    park?: number[];
    /** heritage places (Apidae "patrimoine culturel") within 40 m, capped at 9 */
    heritage?: number[];
    /** 1 if the section runs along PLU-H commercial frontage (shops at street level), 0 otherwise */
    shops?: number[];
    /** restaurants, cafés and fast food within 25 m (OpenStreetMap), capped at 9: busy until about 11 p.m. */
    venues?: number[];
    /** bars and pubs within 25 m, capped at 9: open until 1 a.m. by default (arrêté préfectoral du Rhône) */
    bars?: number[];
    /** places open after 1 a.m. within 25 m (nightclubs, or opening_hours that say so), capped at 9 */
    lateVenues?: number[];
    /** 1 if part of the Métropole accessibility master plan routes */
    accessPlan: number[];
  };
  pois: {
    benches: number[];
    toilets: number[];
    /** per toilet, three numbers: wheelchair access (1 yes, 0 no, -1 unknown), opening and closing
     * time in minutes after midnight, Europe/Paris (-1 unknown). Absent in older files. */
    toiletInfo?: number[];
    /** drinking-water points (Eau du Grand Lyon): potable by their operator, working state unknown */
    fountains: number[];
    metro: { name: string; lon: number; lat: number }[];
    stops: { name: string; lon: number; lat: number; pmr: boolean; lift: boolean; escalator: boolean; lines: string[] }[];
    /** heritage places to discover, with their name (absent in version 1 files) */
    heritage?: { name: string; lon: number; lat: number }[];
  };
}

/** How fresh each open data source is: written by the pipeline at every run, read by the Sources page. */
export interface SourceStatus {
  id: string;
  label: string;
  producer: string;
  licence: string;
  url: string;
  purpose: string;
  refresh: 'daily' | 'weekly';
  /** last download attempt (ISO), successful or not */
  lastAttempt: string | null;
  /** last successful download (ISO) */
  lastSuccess: string | null;
  /** last time the downloaded content was different from the previous download (ISO) */
  lastChange: string | null;
  state: 'ok' | 'failed' | 'never';
  count: number | null;
  error?: string;
  hash?: string;
}

export interface StatusFile {
  area: string;
  updatedAt: string;
  sources: SourceStatus[];
}

export interface WorksFile {
  builtAt: string;
  works: {
    id: string;
    name: string;
    detail: string;
    /** the source's own note for the public (hours, direction, pedestrian access…) */
    note?: string;
    type: string;
    start: string | null;
    end: string | null;
    /** edges touched by the works area */
    edges: number[];
    /** outline for the map, micro-degrees, flat */
    outline: number[];
  }[];
}
