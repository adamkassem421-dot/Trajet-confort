import { describe, expect, it } from 'vitest';
import { CostModel } from '../src/core/cost';
import { Graph } from '../src/core/graph';
import { EdgeKind, SlopeSource, StairsInfo, SurfaceClass, type NetworkFile } from '../src/core/network';
import { presetById, NO_CONTEXT, type WeatherAtTime } from '../src/core/profiles';
import { findRoutes } from '../src/core/router';

/**
 * Night presence (Adam, 24/12): after dark the planner prefers streets that are probably busy at
 * that hour (main roads, shops, restaurants, bars, late places) and avoids passages.
 *
 *   A ---- B ---- C      direct way A→B→C: two empty side streets
 *   |      |      |
 *   D ---- E ---- F      way round A→D→E→F→C: same lighting, lined with bars
 */
const POS: Record<string, [number, number]> = {
  A: [4.83, 45.76], B: [4.8313, 45.76], C: [4.8326, 45.76],
  D: [4.83, 45.7591], E: [4.8313, 45.7591], F: [4.8326, 45.7591],
};
interface Spec { a: string; b: string; len?: number; traffic?: number; shops?: number; venues?: number; bars?: number; late?: number; name?: number }

function town(specs: Spec[], names: string[] = ['']): NetworkFile {
  const ids = Object.keys(POS);
  const col = <T,>(f: (s: Spec) => T) => specs.map(f);
  const len = (s: Spec) => (s.len ?? 100) * 10;
  return {
    version: 1,
    area: { id: 'test', label: 'Test', bbox: [4.82, 45.75, 4.84, 45.77] },
    builtAt: '', sources: [], names,
    nodes: ids.flatMap((k) => POS[k]!.map((v) => Math.round(v * 1e6))),
    edges: {
      a: col((s) => ids.indexOf(s.a)), b: col((s) => ids.indexOf(s.b)),
      geomStart: [0, ...specs.map((_, i) => i + 1)],
      geom: specs.flatMap((s) => POS[s.b]!.map((v) => Math.round(v * 1e6))),
      length: col(len), kind: col(() => EdgeKind.Street), name: col((s) => s.name ?? 0),
      walkAB: col(len), walkBA: col(len), wheelAB: col(len), wheelBA: col(len),
      climbAB: col(() => 0), climbBA: col(() => 0), maxUpAB: col(() => 0), maxUpBA: col(() => 0),
      slopeSource: col(() => SlopeSource.GrandLyonMeasured), slopeDocumented: col(() => 0),
      stairs: col(() => StairsInfo.None), sidewalkMax: col(() => 20), sidewalkMin: col(() => 20),
      surface: col(() => SurfaceClass.Smooth), speed: col(() => 30),
      traffic: col((s) => s.traffic ?? 0), shade: col(() => 0), heat: col(() => 2), benches: col(() => 0),
      lit: col(() => 1), accessPlan: col(() => 0), park: col(() => 0),
      shops: col((s) => s.shops ?? 0), venues: col((s) => s.venues ?? 0), bars: col((s) => s.bars ?? 0), lateVenues: col((s) => s.late ?? 0),
    },
    pois: { benches: [], toilets: [], fountains: [], metro: [], stops: [] },
  };
}

// Lyon local times in winter (UTC+1)
const at = (hhmm: string) => new Date(`2026-12-20T${hhmm}:00+01:00`);
const inputs = (when: Date, night: boolean) => ({
  profile: presetById('quotidien'),
  context: NO_CONTEXT,
  conditions: { when, night, light: night ? ('night' as const) : ('day' as const), weather: null as WeatherAtTime | null },
  works: [],
  reports: [],
});
const path = (g: Graph, edges: number[]) => {
  const n = Object.keys(POS);
  return [g.edgeFrom(edges[0]!), ...edges.map((s) => g.edgeTo(s))].map((i) => n[i]).join('');
};

describe('how busy a street probably is at this hour', () => {
  const net = town([
    { a: 'A', b: 'B', traffic: 3 },
    { a: 'B', b: 'C', shops: 1 },
    { a: 'A', b: 'D', venues: 2 },
    { a: 'D', b: 'E', bars: 1 },
    { a: 'E', b: 'F', late: 1 },
    { a: 'F', b: 'C' },
  ]);
  const g = new Graph(net);
  const p = (hhmm: string, e: number) => new CostModel(g, inputs(at(hhmm), true)).presence(e);

  it('a main road keeps some people at any hour', () => {
    expect(p('03:00', 0)).toBeCloseTo(0.6);
  });
  it('shops count while they are open, 7 h to 20 h', () => {
    expect(p('15:00', 1)).toBeGreaterThan(0);
    expect(p('21:00', 1)).toBe(0);
  });
  it('restaurants until 23 h, bars until 1 h, late places until 4 h', () => {
    expect(p('22:00', 2)).toBeGreaterThan(0);
    expect(p('23:30', 2)).toBe(0);
    expect(p('00:30', 3)).toBeGreaterThan(0);
    expect(p('01:30', 3)).toBe(0);
    expect(p('03:00', 4)).toBeGreaterThan(0);
    expect(p('05:00', 4)).toBe(0);
  });
  it('a street with nothing open is empty', () => {
    expect(p('23:00', 5)).toBe(0);
  });
});

describe('at night the planner prefers busy streets', () => {
  const specs: Spec[] = [
    { a: 'A', b: 'B' },
    { a: 'B', b: 'C' },
    { a: 'A', b: 'D', len: 55, traffic: 1, bars: 2 },
    { a: 'D', b: 'E', len: 55, traffic: 1, bars: 2 },
    { a: 'E', b: 'F', len: 55, traffic: 1, bars: 2 },
    { a: 'F', b: 'C', len: 55, traffic: 1, bars: 2 },
  ];
  const run = (when: Date, night: boolean, net = town(specs)) => {
    const g = new Graph(net);
    const out = findRoutes(g, { from: POS.A!, to: POS.C! }, inputs(when, night));
    if (!out.ok) throw new Error(out.message);
    return path(g, out.routes[0]!.edges);
  };

  it('takes the street lined with open bars at 23:30', () => {
    expect(run(at('23:30'), true)).toBe('ADEFC');
  });
  it('keeps the shorter way once the bars have closed', () => {
    expect(run(at('03:00'), true)).toBe('ABC');
  });
  it('keeps the shorter way by day', () => {
    expect(run(at('15:00'), false)).toBe('ABC');
  });
});

describe('passages after dark', () => {
  const names = ['', 'Passage Thiaffait'];
  const net = town(
    [
      { a: 'A', b: 'B', name: 1 },
      { a: 'B', b: 'C', name: 1 },
      { a: 'A', b: 'D', len: 50 },
      { a: 'D', b: 'E', len: 50 },
      { a: 'E', b: 'F', len: 50 },
      { a: 'F', b: 'C', len: 50 },
    ],
    names,
  );
  const run = (when: Date, night: boolean, n = net) => {
    const g = new Graph(n);
    const out = findRoutes(g, { from: POS.A!, to: POS.C! }, inputs(when, night));
    if (!out.ok) throw new Error(out.message);
    return path(g, out.routes[0]!.edges);
  };
  it('are used by day', () => {
    expect(run(at('15:00'), false)).toBe('ABC');
  });
  it('are avoided at night when a street goes round', () => {
    expect(run(at('22:00'), true)).toBe('ADEFC');
  });
  it('are still used at night when nothing else goes there', () => {
    const only = town([{ a: 'A', b: 'B', name: 1 }, { a: 'B', b: 'C', name: 1 }], names);
    expect(run(at('22:00'), true, only)).toBe('ABC');
  });
});
