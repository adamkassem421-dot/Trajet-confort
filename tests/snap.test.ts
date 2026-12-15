import { describe, expect, it } from 'vitest';
import { Graph } from '../src/core/graph';
import { EdgeKind, SlopeSource, StairsInfo, SurfaceClass, type NetworkFile } from '../src/core/network';
import { NO_CONTEXT, presetById } from '../src/core/profiles';
import { findRoutes } from '../src/core/router';
import type { LonLat } from '../src/core/geo';

/** Grid towns of 50 m blocks; `stairs` lists edges (by node pair) that are stairs. */
function grid(points: LonLat[], links: [number, number, boolean][]): NetworkFile {
  const col = <T,>(f: (l: [number, number, boolean]) => T) => links.map(f);
  const len = (l: [number, number, boolean]) => {
    const [a, b] = [points[l[0]]!, points[l[1]]!];
    return Math.round(Math.hypot((a[0] - b[0]) * 77800, (a[1] - b[1]) * 111200) * 10);
  };
  return {
    version: 1,
    area: { id: 't', label: 'T', bbox: [4.8, 45.7, 4.9, 45.8] },
    builtAt: '',
    sources: [],
    names: [''],
    nodes: points.flatMap((p) => p.map((v) => Math.round(v * 1e6))),
    edges: {
      a: col((l) => l[0]),
      b: col((l) => l[1]),
      geomStart: [0, ...links.map((_, i) => i + 1)],
      geom: links.flatMap((l) => points[l[1]]!.map((v) => Math.round(v * 1e6))),
      length: col(len),
      kind: col((l) => (l[2] ? EdgeKind.Stairs : EdgeKind.Street)),
      name: col(() => 0),
      walkAB: col(len),
      walkBA: col(len),
      wheelAB: col(len),
      wheelBA: col(len),
      climbAB: col(() => 0),
      climbBA: col(() => 0),
      maxUpAB: col(() => 0),
      maxUpBA: col(() => 0),
      slopeSource: col(() => SlopeSource.GrandLyonMeasured),
      slopeDocumented: col(() => 0),
      stairs: col((l) => (l[2] ? StairsInfo.Verified : StairsInfo.None)),
      sidewalkMax: col(() => 20),
      sidewalkMin: col(() => 20),
      surface: col(() => SurfaceClass.Smooth),
      speed: col(() => 30),
      traffic: col(() => 1),
      shade: col(() => 0),
      heat: col(() => 2),
      benches: col(() => 0),
      lit: col(() => 1),
      accessPlan: col(() => 0),
    },
    pois: { benches: [], toilets: [], fountains: [], metro: [], stops: [] },
  };
}

const DLON = 50 / 77800;
const DLAT = 50 / 111200;

/** n×n block grid with its south-west corner at `origin`; returns points and links. */
function block(origin: LonLat, n: number, offset: number) {
  const points: LonLat[] = [];
  const links: [number, number, boolean][] = [];
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      points.push([origin[0] + x * DLON, origin[1] + y * DLAT]);
      const i = offset + y * n + x;
      if (x > 0) links.push([i - 1, i, false]);
      if (y > 0) links.push([i - n, i, false]);
    }
  return { points, links };
}

const inputs = { profile: presetById('fauteuil'), context: NO_CONTEXT, conditions: { when: new Date(), night: false, weather: null }, works: [], reports: [] };

describe('moving a start point out of an isolated pocket', () => {
  it('starts from the wider network when the nearest node is reachable only by stairs', () => {
    const town = block([4.83, 45.76], 7, 0);
    // a pocket node 20 m south of the grid's corner, linked to it by stairs only
    const pocket: LonLat = [4.83, 45.76 - 20 / 111200];
    const g = new Graph(grid([...town.points, pocket], [...town.links, [0, 49, true]]));
    const start: LonLat = [4.83, 45.76 - 28 / 111200]; // closest to the pocket node
    const out = findRoutes(g, { from: start, to: town.points[48]! }, inputs);
    expect(out.ok).toBe(true);
    expect(out.ok && out.snapFrom).toBeGreaterThan(20);
  });

  it('never jumps over stairs between two large networks', () => {
    const north = block([4.83, 45.76], 6, 0);
    const south = block([4.83, 45.76 - 6 * DLAT], 6, 36);
    // only stairs join the two parts, between the north's corner and the south's top row
    const links = [...north.links, ...south.links, [0, 36 + 30, true] as [number, number, boolean]];
    const g = new Graph(grid([...north.points, ...south.points], links));
    const out = findRoutes(g, { from: north.points[1]!, to: south.points[2]! }, inputs);
    expect(out.ok).toBe(false);
  });
});
