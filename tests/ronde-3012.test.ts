import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CostModel, type CostInputs } from '../src/core/cost';
import { Graph } from '../src/core/graph';
import { EdgeKind, SlopeSource, type NetworkFile } from '../src/core/network';
import { NO_CONTEXT, presetById, type WeatherAtTime } from '../src/core/profiles';
import { ALTERNATIVE_RULES, explainDifference, headlineUp, type RouteSummary } from '../src/core/summary';
import { differences } from '../src/core/compare';

/**
 * Guards for the fixes of the Wednesday round of 30/12 (auditeur routage, N3: the earlier tests
 * still passed with the defects put back).
 */
const net = JSON.parse(readFileSync('public/data/lyon-villeurbanne/network.json', 'utf8')) as NetworkFile;
const graph = new Graph(net);

describe('RTE-008: « mesurée » is always the Métropole’s own figure', () => {
  it('on every street and in both directions, a « measured » slope is the documented one and above 0', () => {
    const E = graph.net.edges;
    let measured = 0;
    for (let e = 0; e < E.length.length; e++) {
      for (const fwd of [true, false]) {
        const h = headlineUp(graph.net, e, fwd);
        if (h?.source !== 'measured') continue;
        measured++;
        expect(h.grade).toBeGreaterThan(0);
        expect(h.grade).toBe(E.slopeDocumented[e]! / 10);
      }
    }
    expect(measured).toBeGreaterThan(100);
  });

  it('Rue des Fantasques: 7 % measured uphill, the 24.7 % model reading is never « measured », the descent is not « 0 % measured »', () => {
    const E = graph.net.edges;
    const e = [...E.name].findIndex((n, i) => graph.net.names[n] === 'Rue des Fantasques' && E.slopeSource[i] === SlopeSource.GrandLyonMeasured && E.maxUpAB[i] === 247);
    expect(e).toBeGreaterThanOrEqual(0);
    expect(E.kind[e]).not.toBe(EdgeKind.Stairs);
    const up = headlineUp(graph.net, e, true)!;
    expect(up).toEqual({ grade: 7, source: 'measured' });
    const down = headlineUp(graph.net, e, false);
    expect(down?.source).not.toBe('measured');
  });
});

const weather = (apparent: number): WeatherAtTime => ({
  temperature: apparent + 2,
  apparentTemperature: apparent,
  precipitation: 0,
  precipitationProbability: 0,
  windSpeed: 5,
  weatherCode: 1,
  source: 'test',
  fetchedAt: '2026-12-30T08:00:00Z',
});
const inputs = (when: string, apparent: number, seasonal = true): CostInputs => {
  const p = presetById('quotidien');
  return {
    profile: { ...p, seasonal, criteria: { ...p.criteria, environment: 3 } },
    context: NO_CONTEXT,
    conditions: { when: new Date(when), night: false, light: 'day', weather: weather(apparent) },
    works: [],
    reports: [],
  };
};

describe('RTE-007: winter and cold', () => {
  const E = graph.net.edges;
  const shaded = E.shade.findIndex((s, i) => s >= 80 && E.kind[i] !== EdgeKind.Stairs && E.length[i]! > 300);
  const bare = E.shade.findIndex((s, i) => s === 0 && E.kind[i] !== EdgeKind.Stairs && E.length[i]! > 300 && E.surface[i] === E.surface[shaded]);

  it('the cold makes each minute outside weigh more (the term the earlier tests did not catch)', () => {
    const mild = new CostModel(graph, inputs('2026-12-30T10:00:00Z', 8)).evaluate(bare, true);
    const cold = new CostModel(graph, inputs('2026-12-30T10:00:00Z', -3)).evaluate(bare, true);
    expect(cold.cost).toBeGreaterThan(mild.cost);
  });

  it('in winter a street with trees is not cheaper for its shade', () => {
    const m = new CostModel(graph, inputs('2026-12-30T10:00:00Z', 8));
    const perSecond = (e: number) => {
      const r = m.evaluate(e, true);
      return (r.cost - r.time) / r.time;
    };
    const summer = new CostModel(graph, inputs('2026-06-30T08:00:00Z', 20));
    const summerGap = (summer.evaluate(bare, true).cost - summer.evaluate(bare, true).time) / summer.evaluate(bare, true).time - (summer.evaluate(shaded, true).cost - summer.evaluate(shaded, true).time) / summer.evaluate(shaded, true).time;
    expect(summerGap).toBeGreaterThan(0); // the test streets do differ by shade in summer
    // in winter, what is left is the green criterion (trees as greenery), never the shade term
    expect(perSecond(bare) - perSecond(shaded)).toBeLessThan(summerGap);
  });

  const mk = (o: Partial<RouteSummary>): RouteSummary =>
    ({
      role: 'alternative',
      title: '',
      duration: 1200,
      climb: 0,
      effort: 1,
      steepestUp: null,
      stairsVerified: 0,
      stairsSuspected: 0,
      shadePercent: 0,
      shadeCounts: true,
      parkLength: 0,
      heritage: [],
      busyRoadLength: 0,
      unlitLength: 0,
      roughLength: 0,
      benches: 0,
      works: [],
      warnings: [],
      globalScore: null,
      ...o,
    }) as unknown as RouteSummary;

  it('in winter a shadier route is neither named « Plus ombragé » nor praised for its shade', () => {
    const shady = mk({ shadePercent: 30, shadeCounts: false });
    const ref = mk({ role: 'best', shadePercent: 0, shadeCounts: false });
    const rule = ALTERNATIVE_RULES.find((r) => r.title === 'Plus ombragé')!;
    expect(rule.holds(shady, [ref], false)).toBe(false);
    expect(explainDifference(shady, ref).join(' ')).not.toMatch(/ombre/);
    expect(differences(shady, ref).some((d) => d.key === 'shade')).toBe(false);
  });
  it('in summer it still is', () => {
    const shady = mk({ shadePercent: 30 });
    const ref = mk({ role: 'best', shadePercent: 0 });
    expect(ALTERNATIVE_RULES.find((r) => r.title === 'Plus ombragé')!.holds(shady, [ref], false)).toBe(true);
    expect(explainDifference(shady, ref).join(' ')).toMatch(/30 % à l’ombre/);
  });
});

describe('RTE-016: in winter only parks and gardens count as greenery (Adam, 31/12)', () => {
  const E = graph.net.edges;
  const p = presetById('quotidien');
  const greenInputs = (when: string, seasonal = true, green: 0 | 3 = 3): CostInputs => ({
    profile: { ...p, seasonal, criteria: { ...p.criteria, green, environment: 0 } },
    context: NO_CONTEXT,
    conditions: { when: new Date(when), night: false, light: 'day', weather: weather(8) },
    works: [],
    reports: [],
  });
  const tree = E.shade.findIndex((s, i) => s >= 80 && (E.park?.[i] ?? 0) === 0 && E.kind[i] !== EdgeKind.Stairs && E.length[i]! > 200);
  const bare = E.shade.findIndex((s, i) => s === 0 && (E.park?.[i] ?? 0) === 0 && E.kind[i] !== EdgeKind.Stairs && E.length[i]! > 200 && E.surface[i] === E.surface[tree] && E.lit[i] === E.lit[tree]);
  // the part of the cost the green preference adds on one street, per second walked
  const greenPart = (when: string, e: number, seasonal = true) => {
    const on = new CostModel(graph, greenInputs(when, seasonal, 3)).evaluate(e, true);
    const off = new CostModel(graph, greenInputs(when, seasonal, 0)).evaluate(e, true);
    return (on.cost - off.cost) / on.time;
  };
  it('in winter a tree-lined street is not cheaper than a bare one for greenery', () => {
    expect(greenPart('2026-12-31T10:00:00Z', tree)).toBeCloseTo(greenPart('2026-12-31T10:00:00Z', bare), 5);
  });
  it('the rest of the year, and with the season rules off, trees still count', () => {
    expect(greenPart('2026-05-15T08:00:00Z', tree)).toBeLessThan(greenPart('2026-05-15T08:00:00Z', bare));
    expect(greenPart('2026-12-31T10:00:00Z', tree, false)).toBeLessThan(greenPart('2026-12-31T10:00:00Z', bare, false));
  });
});
