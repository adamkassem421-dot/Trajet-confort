/**
 * The walking network file produced by the pipeline and loaded in the browser.
 * Columnar arrays keep the file small and fast to parse. Coordinates are integers
 * in micro-degrees (1e-6°, about 10 cm).
 */

export const NETWORK_VERSION = 1;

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
    /** night lighting estimate: 0 unknown, 1 likely lit (urban street), 2 unlikely (unlit path) */
    lit: number[];
    /** 1 if part of the Métropole accessibility master plan routes */
    accessPlan: number[];
  };
  pois: {
    benches: number[];
    toilets: number[];
    fountains: number[];
    metro: { name: string; lon: number; lat: number }[];
    stops: { name: string; lon: number; lat: number; pmr: boolean; lift: boolean; escalator: boolean; lines: string[] }[];
  };
}

export interface WorksFile {
  builtAt: string;
  works: {
    id: string;
    name: string;
    detail: string;
    type: string;
    start: string | null;
    end: string | null;
    /** edges touched by the works area */
    edges: number[];
    /** outline for the map, micro-degrees, flat */
    outline: number[];
  }[];
}
