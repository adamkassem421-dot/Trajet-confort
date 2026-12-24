import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { Flag, workAccess } from '../src/core/cost';
import { Graph, edgeId } from '../src/core/graph';
import { EdgeKind, SlopeSource, StairsInfo, SurfaceClass, type NetworkFile } from '../src/core/network';
import { isUntouchedDefault, presetById, NO_CONTEXT, PRESETS, type Profile, type WeatherAtTime } from '../src/core/profiles';
import { findRoutes, overlap } from '../src/core/router';
import { compareRoutes, dataMix, summarize } from '../src/core/summary';
import { openAt } from '../src/core/amenities';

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
  traffic?: number;
  lit?: number;
  shade?: number;
  benches?: number;
  accessPlan?: number;
  park?: number;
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
      traffic: col((s) => s.traffic ?? 1),
      shade: col((s) => s.shade ?? 0),
      heat: col(() => 2),
      benches: col((s) => s.benches ?? 0),
      lit: col((s) => s.lit ?? 1),
      accessPlan: col((s) => s.accessPlan ?? 0),
      park: col((s) => s.park ?? 0),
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
  conditions: { when: new Date('2026-12-15T10:00:00Z'), night: false, weather: null as WeatherAtTime | null },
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

describe('RTE-004: works and pedestrian access', () => {
  // A→B→C direct (edges 0, 1) is 200 m; the detour A→D→E→F→C is 400 m
  const net = town([{ a: 'A', b: 'B' }, { a: 'B', b: 'C' }, ...DETOUR]);
  const work = (type: string, note?: string) => ({ id: 'w1', name: 'Rue Test', detail: 'Travaux de voirie', type, ...(note ? { note } : {}), edges: [0] });
  const plan = (w: ReturnType<typeof work>, profile = presetById('quotidien'), when = '2026-12-15T10:00:00Z', light: 'day' | 'night' = 'day') => {
    const g = new Graph(net);
    const base = inputs(profile);
    const out = findRoutes(g, { from: POS.A!, to: POS.C! }, { ...base, conditions: { ...base.conditions, when: new Date(when), light, night: light === 'night' }, works: [w] });
    return { g, out };
  };

  it('classifies the Métropole perturbation types for someone on foot', () => {
    expect(workAccess({ name: 'x', type: 'Circulation interdite' })).toBe('unknown');
    expect(workAccess({ name: 'x', type: 'Circulation réduite' })).toBe('partial');
    expect(workAccess({ name: 'x', type: 'Circulation interdite', note: 'Cheminement piéton fermé, déviation par la rue Y' })).toBe('closed');
    expect(workAccess({ name: 'x', type: 'Circulation interdite', note: 'accès piétons maintenu' })).toBe('open');
    // a works *about* pedestrian crossings does not close the footway by itself
    expect(workAccess({ name: 'x', type: 'Circulation interdite', detail: 'Sécurisation traversées piétonnes' })).toBe('unknown');
  });

  it('never routes through a documented pedestrian closure, whatever the detour', () => {
    const { g, out } = plan(work('Circulation interdite', 'Trottoir fermé aux piétons'));
    if (!out.ok) throw new Error(out.message);
    for (const r of out.routes) expect(nodesOf(g, r.edges)).toBe('ADEFC');
  });

  it('says why when a documented closure leaves no way through', () => {
    const only = town([{ a: 'A', b: 'B' }, { a: 'B', b: 'C' }]);
    const g = new Graph(only);
    const out = findRoutes(g, { from: POS.A!, to: POS.C! }, { ...inputs(presetById('quotidien')), works: [work('Circulation interdite', 'piétons déviés')] });
    expect(out.ok).toBe(false);
    if (out.ok) return;
    expect(out.message).toMatch(/chantier fermé aux piétons \(Rue Test\)/);
  });

  it('keeps the generic message when the profile alone leaves no way through', () => {
    const only = town([{ a: 'A', b: 'B', stairs: StairsInfo.Verified }, { a: 'B', b: 'C' }]);
    const g = new Graph(only);
    const out = findRoutes(g, { from: POS.A!, to: POS.C! }, { ...inputs(presetById('fauteuil')), works: [work('Circulation interdite', 'piétons déviés')] });
    expect(out.ok).toBe(false);
    if (out.ok) return;
    expect(out.message).not.toMatch(/chantier/);
  });

  it('prefers a documented alternative to a road closed with unknown pedestrian access', () => {
    const { g, out } = plan(work('Circulation interdite'));
    if (!out.ok) throw new Error(out.message);
    expect(nodesOf(g, out.routes[0]!.edges)).toBe('ADEFC');
  });

  it('keeps a road with narrowed traffic usable for an everyday walk, flagged', () => {
    const { g, out } = plan(work('Circulation réduite'));
    if (!out.ok) throw new Error(out.message);
    expect(nodesOf(g, out.routes[0]!.edges)).toBe('ABC');
  });

  it('a daytime-only closure does not bind at night', () => {
    const { g, out } = plan(work('Circulation interdite de jour'), presetById('quotidien'), '2026-12-15T22:00:00Z', 'night');
    if (!out.ok) throw new Error(out.message);
    expect(nodesOf(g, out.routes[0]!.edges)).toBe('ABC');
  });
});

describe('RTE-005: data reliability behind the score', () => {
  const summaryOf = (specs: EdgeSpec[]) => {
    const net = town(specs);
    const g = new Graph(net);
    const out = findRoutes(g, { from: POS.A!, to: POS.C! }, inputs(presetById('quotidien')));
    if (!out.ok) throw new Error(out.message);
    return compareRoutes(out.routes.map((r, i) => summarize(g, r, inputs(presetById('quotidien')), i)))[0]!;
  };
  const effort = (s: ReturnType<typeof summaryOf>) => s.criteria.find((c) => c.key === 'effort')!;

  it('a measured slope counts as documented', () => {
    const s = summaryOf([{ a: 'A', b: 'B' }, { a: 'B', b: 'C' }]);
    expect(effort(s).documented).toBeCloseTo(1);
    expect(effort(s).estimated).toBe(0);
    expect(effort(s).coverage).toBeCloseTo(1);
  });

  it('an altitude-model slope is estimated, never documented, and weighs less', () => {
    const s = summaryOf([
      { a: 'A', b: 'B', slopeSource: SlopeSource.IgnElevation },
      { a: 'B', b: 'C' },
    ]);
    expect(effort(s).documented).toBeCloseTo(0.5);
    expect(effort(s).estimated).toBeCloseTo(0.5);
    // 100 m measured + 100 m modelled (≥ 50 m) at half weight
    expect(effort(s).coverage).toBeCloseTo(0.75);
    expect(s.globalDocumented).toBeLessThan(1);
    expect(s.globalEstimated).toBeGreaterThan(0);
  });

  it('a short estimated piece counts for less than a long modelled one', () => {
    const s = summaryOf([
      { a: 'A', b: 'B', slopeSource: SlopeSource.IgnElevation, len: 30 },
      { a: 'B', b: 'C', slopeSource: SlopeSource.IgnElevation },
    ]);
    // 30 m × 0.25 + 100 m × 0.5 over 130 m
    expect(effort(s).coverage).toBeCloseTo((30 * 0.25 + 100 * 0.5) / 130);
  });

  it('TRUST-002: a route with any estimated stretch never reads 100 % documented', () => {
    const s = summaryOf([
      { a: 'A', b: 'B', slopeSource: SlopeSource.IgnElevation, len: 5 },
      { a: 'B', b: 'C', len: 995 },
    ]);
    const text = dataMix(s.globalDocumented, s.globalEstimated);
    expect(text).not.toMatch(/^100 %/);
    expect(dataMix(0.995, 0.005)).toBe('99 % mesuré ou documenté');
    expect(dataMix(0.78, 0.2)).toBe('78 % mesuré ou documenté, 20 % estimé, 2 % sans donnée');
    expect(dataMix(0.6, 0.4)).toBe('60 % mesuré ou documenté, 40 % estimé');
  });

  it('no score when the reliable share is too low, even if every metre has an estimate', () => {
    const s = summaryOf([
      { a: 'A', b: 'B', slopeSource: SlopeSource.IgnElevation, len: 40 },
      { a: 'B', b: 'C', slopeSource: SlopeSource.IgnElevation, len: 40 },
    ]);
    expect(effort(s).estimated).toBeCloseTo(1);
    expect(effort(s).coverage).toBeCloseTo(0.25);
    // score and figures agree: the global score is only there above the threshold
    expect(s.globalScore === null).toBe(s.globalCoverage < 0.7);
  });
});

describe('RTE-001: toilets and drinking water act on the route', () => {
  // direct A→B→C 300 m; detour A→D→E→F→C 320 m, a toilet and a fountain at E
  const µ = (v: number) => Math.round(v * 1e6);
  const at = (k: string) => [µ(POS[k]![0]), µ(POS[k]![1])];
  const net = (info?: number[], where = 'E') => {
    const n = town([
      { a: 'A', b: 'B', len: 150 },
      { a: 'B', b: 'C', len: 150 },
      { a: 'A', b: 'D', len: 80 },
      { a: 'D', b: 'E', len: 80 },
      { a: 'E', b: 'F', len: 80 },
      { a: 'F', b: 'C', len: 80 },
    ]);
    n.pois.toilets = at(where);
    if (info) n.pois.toiletInfo = info;
    return n;
  };
  const withExtras = (base: Profile, extras: Partial<Profile['extras']>): Profile => ({ ...base, extras: { ...base.extras, ...extras } });
  const best = (n: NetworkFile, p: Profile, when = '2026-12-15T10:00:00Z') => {
    const g = new Graph(n);
    const base = inputs(p);
    const out = findRoutes(g, { from: POS.A!, to: POS.C! }, { ...base, conditions: { ...base.conditions, when: new Date(when) } });
    if (!out.ok) throw new Error(out.message);
    return { g, route: out.routes[0]!, base };
  };

  it('without the preference, the direct way wins', () => {
    const { g, route } = best(net([1, -1, -1]), presetById('quotidien'));
    expect(nodesOf(g, route.edges)).toBe('ABC');
  });

  it('with the preference, a short detour passes by the toilet', () => {
    const { g, route } = best(net([1, -1, -1]), withExtras(presetById('quotidien'), { toilets: true }));
    expect(nodesOf(g, route.edges)).toBe('ADEFC');
  });

  it('with the water preference, a short detour passes by a drinking-water point', () => {
    const n = net();
    n.pois.toilets = [];
    n.pois.fountains = at('E');
    const { g, route } = best(n, withExtras(presetById('quotidien'), { fountains: true }));
    expect(nodesOf(g, route.edges)).toBe('ADEFC');
  });

  it('a toilet closed at the time of walking does not attract', () => {
    // 10:00 UTC is 11:00 in Paris; open 18:00–22:00
    const { g, route } = best(net([1, 18 * 60, 22 * 60]), withExtras(presetById('quotidien'), { toilets: true }));
    expect(nodesOf(g, route.edges)).toBe('ABC');
  });

  it('for a wheelchair user, only a toilet documented as accessible attracts', () => {
    const p = withExtras(presetById('fauteuil'), { toilets: true });
    const unknown = best(net([-1, -1, -1]), p);
    const yes = best(net([1, -1, -1]), p);
    expect(nodesOf(yes.g, yes.route.edges)).toBe('ADEFC');
    expect(nodesOf(unknown.g, unknown.route.edges)).not.toBe('ADEFC');
  });

  it('opening hours that run past midnight are read correctly', () => {
    const info = { accessible: true, opens: 6 * 60, closes: 2 * 60 };
    expect(openAt(info, new Date('2026-12-15T00:30:00Z'))).toBe(true); // 01:30 Paris
    expect(openAt(info, new Date('2026-12-15T03:00:00Z'))).toBe(false); // 04:00 Paris
    expect(openAt({ accessible: null, opens: null, closes: null }, new Date())).toBeNull();
  });

  it('counts what is reachable on the network, not what is close as the crow flies', () => {
    const { g, route, base } = best(net([1, 6 * 60, 22 * 60]), withExtras(presetById('quotidien'), { toilets: true }));
    const s = summarize(g, route, base, 0);
    expect(s.amenities.toilets).toBe(1);
    expect(s.amenities.toiletsOpen).toBe(1);
    // a toilet 70 m from every path (halfway between the two rows, off the grid) is not reachable
    const off = net([1, -1, -1]);
    off.pois.toilets = [µ(4.82935), µ(45.75955)];
    const r2 = best(off, presetById('quotidien'));
    expect(summarize(r2.g, r2.route, r2.base, 0).amenities.toilets).toBe(0);
  });
});

describe('RTE-002: distinct alternatives, or a reason why there is only one', () => {
  it('a single route says why no other is proposed', () => {
    const { out } = route(town([{ a: 'A', b: 'B' }, { a: 'B', b: 'C' }]), presetById('quotidien'));
    if (!out.ok) throw new Error(out.message);
    expect(out.routes).toHaveLength(1);
    expect(out.single).toMatch(/^Un seul trajet proposé : /);
  });

  it('proposed routes never share 70 % or more of their length, in either direction', () => {
    const { g, out } = route(town([{ a: 'A', b: 'B' }, { a: 'B', b: 'C' }, ...DETOUR]), presetById('quotidien'));
    if (!out.ok) throw new Error(out.message);
    for (const r of out.routes) for (const q of out.routes) if (r !== q) expect(overlap(g, r.edges, q.edges)).toBeLessThan(0.7);
    if (out.routes.length > 1) expect(out.single).toBeUndefined();
  });
});

describe('Lot 2: every functional setting changes the route (Given/When/Then)', () => {
  // A→B is a steep descent (an estimated 9 % climb from B to A), then B→C; the detour is flat
  const hill = () =>
    town([{ a: 'B', b: 'A', maxUp: 9, climb: 9, slopeSource: SlopeSource.IgnElevation }, { a: 'B', b: 'C' }, ...DETOUR]);
  const knees = (maxDown: number | null): Profile => {
    const p = presetById('quotidien');
    return { ...p, constraints: { ...p.constraints, maxSlope: 5, maxDown } };
  };

  it('Given a 5 % climb limit only, When the direct way goes steeply down, Then a walker still takes it', () => {
    const { g, out } = route(hill(), knees(null));
    if (!out.ok) throw new Error(out.message);
    expect(nodesOf(g, out.routes[0]!.edges)).toBe('ABC');
  });

  it('Given a 5 % descent limit (knees), When the direct way goes down 9 %, Then the route avoids it', () => {
    const { g, out } = route(hill(), knees(5));
    if (!out.ok) throw new Error(out.message);
    for (const r of out.routes) expect(nodesOf(g, r.edges)).toBe('ADEFC');
  });

  it('Given the stroller mode, When verified steps are on the direct way, Then they are never used', () => {
    const { g, out } = route(town([{ a: 'A', b: 'B', stairs: StairsInfo.Verified }, { a: 'B', b: 'C' }, ...DETOUR]), presetById('poussette'));
    if (!out.ok) throw new Error(out.message);
    for (const r of out.routes) expect(nodesOf(g, r.edges)).toBe('ADEFC');
  });

  it('Given the stroller mode, Then it is not treated as a wheelchair (effort and descents)', () => {
    const p = presetById('poussette');
    expect(p.mobility).toBe('pushing');
    // a 9 % descent is not a constraint for a stroller by default
    const { g, out } = route(hill(), p);
    if (!out.ok) throw new Error(out.message);
    expect(nodesOf(g, out.routes[0]!.edges)).toBe('ABC');
  });

  it('a stroller mode saved as "wheelchair" by an older version becomes "pushing"', async () => {
    const { normalizeProfile } = await import('../src/core/profiles');
    expect(normalizeProfile({ id: 'poussette', mobility: 'wheelchair' } as never).mobility).toBe('pushing');
    expect(normalizeProfile({ id: 'fauteuil', mobility: 'wheelchair' } as never).mobility).toBe('wheelchair');
  });

  it('the stricter of mode and personal needs keeps the descent limit', async () => {
    const { effectiveProfile, NO_PERSONAL } = await import('../src/core/profiles');
    const p = effectiveProfile(presetById('decouverte'), { ...NO_PERSONAL, constraints: { ...NO_PERSONAL.constraints, maxDown: 6 } });
    expect(p.constraints.maxDown).toBe(6);
  });
});

describe('§10: each preference, alone, changes the route in a controlled town', () => {
  // direct A→B→C is 300 m; the detour A→D→E→F→C is 320 m. The direct way carries the bad
  // attribute, the detour the good one. Without the preference the direct way wins.
  const base = (): Profile => {
    const p = presetById('quotidien');
    return {
      ...p,
      criteria: { effort: 0, accessibility: 0, safety: 0, environment: 0, time: 1, green: 0, discovery: 0, calm: 0 },
      extras: { benches: false, toilets: false, fountains: false, preferAccessPlan: false },
    };
  };
  const townWith = (bad: Partial<EdgeSpec>, good: Partial<EdgeSpec> = {}) =>
    town([
      { a: 'A', b: 'B', len: 150, ...bad },
      { a: 'B', b: 'C', len: 150, ...bad },
      ...DETOUR.map((d) => ({ ...d, len: 80, ...good })),
    ]);
  const first = (net: NetworkFile, p: Profile, over: Partial<ReturnType<typeof inputs>> = {}) => {
    const g = new Graph(net);
    const out = findRoutes(g, { from: POS.A!, to: POS.C! }, { ...inputs(p), ...over });
    if (!out.ok) throw new Error(out.message);
    return nodesOf(g, out.routes[0]!.edges);
  };
  const night = { conditions: { when: new Date('2026-12-15T22:00:00Z'), night: true, light: 'night' as const, weather: null } };
  const summer = { conditions: { when: new Date('2026-07-15T10:00:00Z'), night: false, weather: null } };
  const cases: { name: string; net: NetworkFile; set: (p: Profile) => Profile; over?: Partial<ReturnType<typeof inputs>> }[] = [
    { name: 'calm (busy roads)', net: townWith({ traffic: 3 }), set: (p) => ({ ...p, criteria: { ...p.criteria, calm: 3 } }) },
    { name: 'safety by day (busy roads)', net: townWith({ traffic: 3 }), set: (p) => ({ ...p, criteria: { ...p.criteria, safety: 3 } }) },
    { name: 'lighting at night (unlit)', net: townWith({ lit: 4 }, { lit: 3 }), set: (p) => ({ ...p, criteria: { ...p.criteria, safety: 3 } }), over: night },
    { name: 'shade (no trees), in summer', net: townWith({ shade: 0 }, { shade: 100 }), set: (p) => ({ ...p, criteria: { ...p.criteria, environment: 3 } }), over: summer },
    { name: 'shade in winter only with the season rule off', net: townWith({ shade: 0 }, { shade: 100 }), set: (p) => ({ ...p, seasonal: false, criteria: { ...p.criteria, environment: 3 } }) },
    { name: 'benches (long stretches without)', net: townWith({}, { benches: 1 }), set: (p) => ({ ...p, extras: { ...p.extras, benches: true } }) },
    { name: 'access plan streets', net: townWith({}, { accessPlan: 1 }), set: (p) => ({ ...p, criteria: { ...p.criteria, accessibility: 1 }, extras: { ...p.extras, preferAccessPlan: true } }) },
    { name: 'avoid cobblestones', net: townWith({ surface: SurfaceClass.Rough }), set: (p) => ({ ...p, constraints: { ...p.constraints, avoidRough: true } }) },
    { name: 'green (parks)', net: townWith({}, { park: 100 }), set: (p) => ({ ...p, criteria: { ...p.criteria, green: 3 } }) },
    { name: 'lively streets today (quiet lanes)', net: townWith({ traffic: 0 }), set: (p) => p, over: { context: { ...NO_CONTEXT, livelyStreets: true } } },
  ];
  for (const c of cases) {
    it(`${c.name}: off → direct way, on → detour`, () => {
      expect(first(c.net, base(), c.over?.conditions ? { conditions: c.over.conditions } : {})).toBe('ABC');
      expect(first(c.net, c.set(base()), c.over)).toBe('ADEFC');
    });
  }
    // season rules (R-004)
    it('winter: tree cover is not sought, the direct way stays first', () => {
      const net = townWith({ shade: 0 }, { shade: 100 });
      const p = { ...base(), criteria: { ...base().criteria, environment: 3 as const } };
      expect(first(net, p)).toBe('ABC');
    });
    it('cold: time outside weighs more, never a longer way for it', () => {
      const net = townWith({ shade: 0 }, { shade: 100 });
      const p = { ...base(), criteria: { ...base().criteria, environment: 3 as const } };
      const cold = { conditions: { when: new Date('2026-01-10T10:00:00Z'), night: false, weather: { temperature: 0, apparentTemperature: -3, precipitation: 0, precipitationProbability: null, windSpeed: 10, weatherCode: 3, source: 'test', fetchedAt: '2026-01-10T08:00:00Z' } } };
      expect(first(net, p, cold)).toBe('ABC');
    });
});

describe('today only: avoid steps and cobblestones (INJ, iteration-003)', () => {
  it('Given no step constraint, When « éviter marches et pavés » is ticked for today, Then the route avoids them and the profile is unchanged', async () => {
    const { withToday } = await import('../src/core/profiles');
    const net = town([{ a: 'A', b: 'B', stairs: StairsInfo.Verified }, { a: 'B', b: 'C' }, ...DETOUR]);
    const p = presetById('quotidien');
    const today = withToday(p, { ...NO_CONTEXT, avoidSteps: true });
    expect(today.constraints.stairs).toBe('avoid');
    expect(today.constraints.avoidRough).toBe(true);
    expect(p.constraints.stairs).toBe('allow');
    const { g, out } = route(net, today);
    if (!out.ok) throw new Error(out.message);
    expect(nodesOf(g, out.routes[0]!.edges)).toBe('ADEFC');
    // never relaxes a stricter need
    expect(withToday(presetById('fauteuil'), { ...NO_CONTEXT, avoidSteps: true }).constraints.stairs).toBe('forbid');
  });
});

describe('pauses: the longest stretch without a bench is known (END, iteration-003)', () => {
  it('counts the longest run of sections with no bench', () => {
    const net = town([{ a: 'A', b: 'B', len: 150 }, { a: 'B', b: 'C', len: 150, benches: 1 }]);
    const g = new Graph(net);
    const out = findRoutes(g, { from: POS.A!, to: POS.C! }, inputs(presetById('quotidien')));
    if (!out.ok) throw new Error(out.message);
    expect(summarize(g, out.routes[0]!, inputs(presetById('quotidien')), 0).longestWithoutBench).toBeCloseTo(150);
  });
});

describe('UX-006: « adapté à vous » only when something was personalised', () => {
  it('the shipped « Mon quotidien » with nothing for today is untouched', () => {
    expect(isUntouchedDefault(PRESETS[0]!, NO_CONTEXT)).toBe(true);
    // a saved copy with an explicit empty descent limit is still untouched
    const saved = { ...PRESETS[0]!, constraints: { maxDown: null, ...PRESETS[0]!.constraints }, updatedAt: '2026-12-17' };
    expect(isUntouchedDefault(saved, NO_CONTEXT)).toBe(true);
  });
  it('a changed criterion, another mode, or a need for today is personalisation', () => {
    const p = PRESETS[0]!;
    expect(isUntouchedDefault({ ...p, criteria: { ...p.criteria, green: 2 } }, NO_CONTEXT)).toBe(false);
    expect(isUntouchedDefault(PRESETS[1]!, NO_CONTEXT)).toBe(false);
    expect(isUntouchedDefault(p, { ...NO_CONTEXT, tired: true })).toBe(false);
    expect(isUntouchedDefault(p, { ...NO_CONTEXT, avoidSteps: true })).toBe(false);
  });
});

/*
 * Property-based tests (Part XXIII §6, fast-check): random towns and random preferences must never
 * break a strict constraint. A failure prints the smallest town that breaks it.
 */
describe('properties: strict constraints hold for any town and any preferences', () => {
  const edge = (a: string, b: string) =>
    fc.record({
      stairs: fc.constantFrom(StairsInfo.None, StairsInfo.Verified),
      len: fc.integer({ min: 20, max: 400 }),
      lit: fc.integer({ min: 0, max: 4 }),
      shade: fc.integer({ min: 0, max: 100 }),
      traffic: fc.integer({ min: 0, max: 3 }),
    }).map((e) => ({ a, b, ...e }));
  const towns = fc.tuple(edge('A', 'B'), edge('B', 'C'), edge('A', 'D'), edge('D', 'E'), edge('E', 'F'), edge('F', 'C'));
  const weight = fc.constantFrom(0, 1, 2, 3) as fc.Arbitrary<0 | 1 | 2 | 3>;
  const criteria = fc.record({ effort: weight, accessibility: weight, safety: weight, environment: weight, time: weight, green: weight, discovery: weight, calm: weight });

  it('a wheelchair route never takes verified stairs, whatever the weights or the season', () => {
    fc.assert(
      fc.property(towns, criteria, fc.boolean(), (specs, crit, seasonal) => {
        const net = town(specs);
        const { g, out } = route(net, { ...presetById('fauteuil'), criteria: crit, seasonal });
        if (!out.ok) return true; // saying « no compatible route » is allowed; a stair is not
        for (const r of out.routes) for (const e of r.edges) expect(g.net.edges.stairs[e]).not.toBe(StairsInfo.Verified);
        return true;
      }),
      { numRuns: 150 },
    );
  });

  it('every route starts at the start and ends at the destination', () => {
    fc.assert(
      fc.property(towns, criteria, (specs, crit) => {
        const { g, out } = route(town(specs), { ...presetById('quotidien'), criteria: crit });
        if (!out.ok) return true;
        for (const r of out.routes) {
          const path = nodesOf(g, r.edges);
          expect(path.startsWith('A') && path.endsWith('C')).toBe(true);
        }
        return true;
      }),
      { numRuns: 150 },
    );
  });
});
