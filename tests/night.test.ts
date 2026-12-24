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
interface Spec { a: string; b: string; len?: number; traffic?: number; shops?: number; venues?: number; bars?: number; late?: number; name?: number; stairs?: StairsInfo; kind?: EdgeKind; climb?: number }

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
      length: col(len), kind: col((s) => s.kind ?? (s.stairs === StairsInfo.Verified ? EdgeKind.Stairs : EdgeKind.Street)), name: col((s) => s.name ?? 0),
      walkAB: col((s) => len(s) * (1 + (s.climb ?? 0) / 10)), walkBA: col(len), wheelAB: col((s) => len(s) * (1 + (s.climb ?? 0) / 5)), wheelBA: col(len),
      climbAB: col((s) => (s.climb ?? 0) * 10), climbBA: col(() => 0), maxUpAB: col(() => 0), maxUpBA: col(() => 0),
      slopeSource: col(() => SlopeSource.GrandLyonMeasured), slopeDocumented: col(() => 0),
      stairs: col((s) => s.stairs ?? StairsInfo.None), sidewalkMax: col(() => 20), sidewalkMin: col(() => 20),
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
const inputs = (when: Date, night: boolean, profile = presetById('quotidien'), apparent: number | null = null) => ({
  profile,
  context: NO_CONTEXT,
  conditions: { when, night, light: night ? ('night' as const) : ('day' as const), weather: (apparent === null ? null : { apparentTemperature: apparent }) as WeatherAtTime | null },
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

describe('footpaths after dark', () => {
  const net = town([
    { a: 'A', b: 'B', kind: EdgeKind.Path },
    { a: 'B', b: 'C', kind: EdgeKind.Path },
    { a: 'A', b: 'D', len: 55 },
    { a: 'D', b: 'E', len: 55 },
    { a: 'E', b: 'F', len: 55 },
    { a: 'F', b: 'C', len: 55 },
  ]);
  const run = (when: Date, night: boolean) => {
    const g = new Graph(net);
    const out = findRoutes(g, { from: POS.A!, to: POS.C! }, inputs(when, night));
    if (!out.ok) throw new Error(out.message);
    return path(g, out.routes[0]!.edges);
  };
  it('a footpath is taken by day and a street a little longer at night', () => {
    expect(run(at('15:00'), false)).toBe('ABC');
    expect(run(at('22:00'), true)).toBe('ADEFC');
  });
});

describe('night and heat never buy more stairs for a profile that avoids them', () => {
  // direct way: a verified staircase on a busy street with bars; way round: longer and empty
  const LEN = 140; // long enough that the day avoids the stairs only just
  const net = town([
    { a: 'A', b: 'B', stairs: StairsInfo.Verified, traffic: 2, bars: 2 },
    { a: 'B', b: 'C', traffic: 2, bars: 2 },
    { a: 'A', b: 'D', len: LEN },
    { a: 'D', b: 'E', len: LEN },
    { a: 'E', b: 'F', len: LEN },
    { a: 'F', b: 'C', len: LEN },
  ]);
  const profile = presetById('effort-limite');
  const run = (when: Date, night: boolean, apparent: number | null = null) => {
    const g = new Graph(net);
    const out = findRoutes(g, { from: POS.A!, to: POS.C! }, inputs(when, night, profile, apparent));
    if (!out.ok) throw new Error(out.message);
    return path(g, out.routes[0]!.edges);
  };
  it('the stairs avoided by day stay avoided at night and in the heat', () => {
    expect(run(at('15:00'), false)).toBe('ADEFC');
    expect(run(at('23:00'), true)).toBe('ADEFC');
    expect(run(at('15:00'), false, 34)).toBe('ADEFC');
  });
});

describe('heat makes a climb weigh more', () => {
  const net = town([{ a: 'A', b: 'B', climb: 8 }, { a: 'B', b: 'C' }]);
  const g = new Graph(net);
  const cost = (apparent: number) => new CostModel(g, inputs(at('14:00'), false, presetById('poussette'), apparent)).evaluate(0, true).cost;
  it('the same climbing street costs more at 32 °C than at 18 °C, by day', () => {
    expect(cost(32)).toBeGreaterThan(cost(18));
    expect(cost(24)).toBeCloseTo(cost(18));
  });
});

describe('stairs and the weather, for everyone (Adam 24/12)', () => {
  const LEN = 80; // the way round is 60 % longer: mild weather keeps the stairs
  const net = town([
    { a: 'A', b: 'B', stairs: StairsInfo.Verified },
    { a: 'B', b: 'C' },
    { a: 'A', b: 'D', len: LEN },
    { a: 'D', b: 'E', len: LEN },
    { a: 'E', b: 'F', len: LEN },
    { a: 'F', b: 'C', len: LEN },
  ]);
  const run = (iso: string, apparent: number | null) => {
    const g = new Graph(net);
    const out = findRoutes(g, { from: POS.A!, to: POS.C! }, inputs(new Date(iso), false, presetById('quotidien'), apparent));
    if (!out.ok) throw new Error(out.message);
    return path(g, out.routes[0]!.edges);
  };
  it('a mild day keeps the short way with stairs', () => {
    expect(run('2026-05-12T09:00:00Z', 18)).toBe('ABC');
  });
  it('in the cold the stairs count a little more', () => {
    expect(run('2026-12-16T09:00:00Z', 2)).toBe('ADEFC');
  });
  it('in the heat of the afternoon too', () => {
    expect(run('2026-07-16T13:00:00Z', 32)).toBe('ADEFC');
  });
  it('a measured heat still counts with the season rules turned off', () => {
    const g = new Graph(net);
    const out = findRoutes(g, { from: POS.A!, to: POS.C! }, inputs(new Date('2026-07-16T13:00:00Z'), false, { ...presetById('quotidien'), seasonal: false }, 32));
    if (!out.ok) throw new Error(out.message);
    expect(path(g, out.routes[0]!.edges)).toBe('ADEFC');
  });
});
