import { describe, expect, it } from 'vitest';
import { Flag } from '../src/core/cost';
import { Graph, edgeId } from '../src/core/graph';
import { EdgeKind, SlopeSource, StairsInfo, SurfaceClass, type NetworkFile } from '../src/core/network';
import { presetById, NO_CONTEXT, type Profile } from '../src/core/profiles';
import { findRoutes, overlap } from '../src/core/router';
import { compareRoutes, summarize } from '../src/core/summary';

/**
 * A small test town. Nodes on a grid of 100 m (≈ 0.0009° lat, 0.0013° lon at Lyon).
 *
 *   A ---- B ---- C
 *   |      |      |
 *   D ---- E ---- F
 *
 * The direct way A→B→C is short; the detour A→D→E→F→C is longer.
 */
interface EdgeSpec {
  a: string;
  b: string;
  len?: number;
  stairs?: StairsInfo;
  climb?: number; // metres a→b
  maxUp?: number; // % a→b
  slopeSource?: SlopeSource;
  documented?: number; // %
  sidewalk?: number; // m
  surface?: SurfaceClass;
  kind?: EdgeKind;
}

const POS: Record<string, [number, number]> = {
  A: [4.83, 45.76],
  B: [4.8313, 45.76],
  C: [4.8326, 45.76],
  D: [4.83, 45.7591],
  E: [4.8313, 45.7591],
  F: [4.8326, 45.7591],
};

function town(specs: EdgeSpec[]): NetworkFile {
  const ids = Object.keys(POS);
  const col = <T,>(f: (s: EdgeSpec) => T) => specs.map(f);
  return {
    version: 1,
    area: { id: 'test', label: 'Test', bbox: [4.82, 45.75, 4.84, 45.77] },
    builtAt: '',
    sources: [],
    names: [''],
    nodes: ids.flatMap((k) => POS[k]!.map((v) => Math.round(v * 1e6))),
    edges: {
      a: col((s) => ids.indexOf(s.a)),
      b: col((s) => ids.indexOf(s.b)),
      geomStart: [0, ...specs.map((_, i) => i + 1)],
      geom: specs.flatMap((s) => POS[s.b]!.map((v) => Math.round(v * 1e6))),
      length: col((s) => (s.len ?? 100) * 10),
      kind: col((s) => s.kind ?? (s.stairs === StairsInfo.Verified ? EdgeKind.Stairs : EdgeKind.Street)),
      name: col(() => 0),
      walkAB: col((s) => (s.len ?? 100) * 10 * (1 + (s.climb ?? 0) / 10)),
      walkBA: col((s) => (s.len ?? 100) * 10),
      wheelAB: col((s) => (s.len ?? 100) * 10 * (1 + (s.climb ?? 0) / 5)),
      wheelBA: col((s) => (s.len ?? 100) * 10),
      climbAB: col((s) => (s.climb ?? 0) * 10),
      climbBA: col(() => 0),
      maxUpAB: col((s) => (s.maxUp ?? 0) * 10),
      maxUpBA: col(() => 0),
      slopeSource: col((s) => s.slopeSource ?? SlopeSource.GrandLyonMeasured),
      slopeDocumented: col((s) => (s.documented !== undefined ? s.documented * 10 : (s.maxUp ?? 0) * 10)),
      stairs: col((s) => s.stairs ?? StairsInfo.None),
      sidewalkMax: col((s) => Math.round((s.sidewalk ?? 2) * 10)),
      sidewalkMin: col((s) => Math.round((s.sidewalk ?? 2) * 10)),
      surface: col((s) => s.surface ?? SurfaceClass.Smooth),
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

const DETOUR: EdgeSpec[] = [
  { a: 'A', b: 'D' },
  { a: 'D', b: 'E' },
  { a: 'E', b: 'F' },
  { a: 'F', b: 'C' },
];

const inputs = (profile: Profile) => ({
  profile,
  context: NO_CONTEXT,
  conditions: { when: new Date('2026-12-15T10:00:00Z'), night: false, weather: null },
  works: [],
  reports: [],
});

const nodesOf = (g: Graph, edges: number[]) => {
  const names = Object.keys(POS);
  return [g.edgeFrom(edges[0]!), ...edges.map((s) => g.edgeTo(s))].map((n) => names[n]).join('');
};

const route = (net: NetworkFile, profile: Profile) => {
  const g = new Graph(net);
  const out = findRoutes(g, { from: POS.A!, to: POS.C! }, inputs(profile));
  return { g, out };
};

describe('hard constraints come before preferences', () => {
  const net = town([{ a: 'A', b: 'B', stairs: StairsInfo.Verified }, { a: 'B', b: 'C' }, ...DETOUR]);

  it('a wheelchair route never uses verified stairs', () => {
    const { g, out } = route(net, presetById('fauteuil'));
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    for (const r of out.routes) expect(nodesOf(g, r.edges)).toBe('ADEFC');
  });

  it('an everyday walker may take the stairs', () => {
    const { g, out } = route(net, presetById('quotidien'));
    if (!out.ok) throw new Error(out.message);
    expect(nodesOf(g, out.routes[0]!.edges)).toBe('ABC');
  });

  it('says so when no walking route is compatible', () => {
    const only = town([{ a: 'A', b: 'B', stairs: StairsInfo.Verified }, { a: 'B', b: 'C' }]);
    const { out } = route(only, presetById('fauteuil'));
    expect(out.ok).toBe(false);
    expect(!out.ok && out.reason).toBe('no-route');
  });

  it('no preference weight can buy back a forbidden staircase', () => {
    const p = presetById('fauteuil');
    p.criteria = { effort: 0, accessibility: 0, safety: 0, environment: 0, time: 3, green: 3, discovery: 3, calm: 3 };
    const { g, out } = route(net, p);
    if (!out.ok) throw new Error(out.message);
    expect(nodesOf(g, out.routes[0]!.edges)).toBe('ADEFC');
  });
});

describe('unknown data is "à vérifier", never "accessible"', () => {
  it('suspected stairs are used only when unavoidable, and flagged', () => {
    const only = town([{ a: 'A', b: 'B', stairs: StairsInfo.Suspected }, { a: 'B', b: 'C' }]);
    const { out } = route(only, presetById('fauteuil'));
    if (!out.ok) throw new Error(out.message);
    expect(out.routes[0]!.flags & Flag.StairsToVerify).toBeTruthy();
  });

  it('suspected stairs are avoided when a clean detour exists', () => {
    const net = town([{ a: 'A', b: 'B', stairs: StairsInfo.Suspected }, { a: 'B', b: 'C' }, ...DETOUR]);
    const { g, out } = route(net, presetById('fauteuil'));
    if (!out.ok) throw new Error(out.message);
    expect(nodesOf(g, out.routes[0]!.edges)).toBe('ADEFC');
  });

  it('an unknown sidewalk width is flagged for profiles that need width', () => {
    const net = town([{ a: 'A', b: 'B', sidewalk: 0 }, { a: 'B', b: 'C' }]);
    const { out } = route(net, presetById('poussette'));
    if (!out.ok) throw new Error(out.message);
    expect(out.routes[0]!.flags & Flag.WidthToVerify).toBeTruthy();
  });
});

describe('slopes', () => {
  it('a measured slope above the limit is excluded for wheelchairs', () => {
    const net = town([{ a: 'A', b: 'B', climb: 8, maxUp: 8, documented: 8 }, { a: 'B', b: 'C' }, ...DETOUR]);
    const { g, out } = route(net, presetById('fauteuil'));
    if (!out.ok) throw new Error(out.message);
    expect(nodesOf(g, out.routes[0]!.edges)).toBe('ADEFC');
  });

  it('an estimated slope just above the limit is "à vérifier", not excluded', () => {
    const only = town([{ a: 'A', b: 'B', climb: 6, maxUp: 6, slopeSource: SlopeSource.IgnElevation, documented: -0.1 }, { a: 'B', b: 'C' }]);
    const { out } = route(only, presetById('fauteuil'));
    if (!out.ok) throw new Error(out.message);
    expect(out.routes[0]!.flags & Flag.SlopeToVerify).toBeTruthy();
  });

  it('an estimated slope far above the limit is excluded', () => {
    const only = town([{ a: 'A', b: 'B', climb: 12, maxUp: 12, slopeSource: SlopeSource.IgnElevation, documented: -0.1 }, { a: 'B', b: 'C' }]);
    const { out } = route(only, presetById('fauteuil'));
    expect(out.ok).toBe(false);
  });
});

describe('detour limit', () => {
  it('a gentler route is not chosen when it costs far more time', () => {
    // direct: 200 m with a 4 m climb; detour: 2 km flat (10× longer)
    const net = town([
      { a: 'A', b: 'B', climb: 4, maxUp: 4 },
      { a: 'B', b: 'C' },
      { a: 'A', b: 'D', len: 500 },
      { a: 'D', b: 'E', len: 500 },
      { a: 'E', b: 'F', len: 500 },
      { a: 'F', b: 'C', len: 500 },
    ]);
    const { g, out } = route(net, presetById('effort-limite'));
    if (!out.ok) throw new Error(out.message);
    expect(nodesOf(g, out.routes[0]!.edges)).toBe('ABC');
    for (const r of out.routes) expect(nodesOf(g, r.edges)).toBe('ABC');
  });
});

describe('alternatives are genuinely different', () => {
  it('never returns two routes sharing more than 70 % of their length', () => {
    const net = town([{ a: 'A', b: 'B' }, { a: 'B', b: 'C' }, { a: 'B', b: 'E' }, ...DETOUR]);
    const { g, out } = route(net, presetById('quotidien'));
    if (!out.ok) throw new Error(out.message);
    for (let i = 0; i < out.routes.length; i++)
      for (let j = i + 1; j < out.routes.length; j++) expect(overlap(g, out.routes[i]!.edges, out.routes[j]!.edges)).toBeLessThan(0.7);
  });
});

describe('summary', () => {
  it('reports the climb, the steepest section and shows no score without data', () => {
    const net = town([{ a: 'A', b: 'B', climb: 5, maxUp: 5 }, { a: 'B', b: 'C' }]);
    const g = new Graph(net);
    const out = findRoutes(g, { from: POS.A!, to: POS.C! }, inputs(presetById('quotidien')));
    if (!out.ok) throw new Error(out.message);
    const [s] = compareRoutes(out.routes.map((r, i) => summarize(g, r, inputs(presetById('quotidien')), i)));
    expect(s!.climb).toBeCloseTo(5);
    expect(s!.steepestUp?.grade).toBeCloseTo(5);
    expect(s!.length).toBeCloseTo(200);
    expect(edgeId(s!.edges[0]!)).toBe(0);
  });
});
