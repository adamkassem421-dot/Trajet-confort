import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Graph } from '../src/core/graph';
import type { NetworkFile, WorksFile } from '../src/core/network';
import { NO_CONTEXT, presetById } from '../src/core/profiles';
import { activeWorks, planTrip, TRANSIT_SAVING_SECONDS, type Conditions, type TripRequest, type WeatherResult } from '../src/core/trip';
import { nameAlternatives, type RouteSummary } from '../src/core/summary';

/**
 * The trip planner on the real Lyon + Villeurbanne network, with fixed weather and daylight
 * so the answers do not depend on the day the tests run.
 */
const dir = 'public/data/lyon-villeurbanne/';
const net = JSON.parse(readFileSync(`${dir}network.json`, 'utf8')) as NetworkFile;
const works = (JSON.parse(readFileSync(`${dir}works.json`, 'utf8')) as WorksFile).works;
const graph = new Graph(net);

const MILD: WeatherResult = {
  ok: true,
  weather: { temperature: 12, apparentTemperature: 11, precipitation: 0, precipitationProbability: 0, windSpeed: 8, weatherCode: 1, source: 'test', fetchedAt: '2026-12-15T08:00:00Z' },
};

/** Fixed conditions that record when they were asked; night from a given UTC hour. */
function fixed(nightFromUtcHour = 17): Conditions & { asked: Date[] } {
  const asked: Date[] = [];
  return {
    asked,
    weatherAt: async (when) => {
      asked.push(when);
      return MILD;
    },
    light: (when) => (when.getUTCHours() >= nightFromUtcHour || when.getUTCHours() < 7 ? 'night' : 'day'),
  };
}

const PLACES = {
  bellecour: [4.832, 45.7578],
  croixRousse: [4.8317, 45.7745],
  partDieu: [4.859, 45.7605],
  gratteCiel: [4.8806, 45.7697],
  confluence: [4.8183, 45.7406],
  teteDor: [4.8523, 45.7772],
} as const satisfies Record<string, [number, number]>;

function request(over: Partial<TripRequest>): TripRequest {
  return {
    from: [...PLACES.partDieu],
    to: [...PLACES.gratteCiel],
    profile: presetById('quotidien'),
    context: NO_CONTEXT,
    instant: '2026-12-16T10:00:00Z',
    mode: 'depart',
    reports: [],
    ...over,
  };
}

const network = { graph, works };

describe('planTrip', () => {
  it('leaving at a time: the walk starts then, by day, with that weather', async () => {
    const c = fixed();
    const trip = await planTrip(network, request({}), c);
    expect(trip.walk.ok).toBe(true);
    expect(trip.start).toBe('2026-12-16T10:00:00.000Z');
    expect(trip.night).toBe(false);
    expect(trip.weather).toEqual(MILD);
    expect(trip.transitReason).toBeNull();
  });

  it('arriving by a time: the start is the arrival minus the walk, and the light is judged at both ends', async () => {
    // arrive 17:10 UTC; night from 17:00 UTC. The first guess (16:40) is day, the real start
    // (17:10 minus about 25 min) is day too: no re-plan, but conditions asked at the real start.
    const c = fixed(17);
    const trip = await planTrip(network, request({ mode: 'arrive', instant: '2026-12-16T17:10:00Z' }), c);
    expect(trip.walk.ok).toBe(true);
    if (!trip.walk.ok) return;
    const start = new Date(trip.start).getTime();
    const arrival = Date.parse('2026-12-16T17:10:00Z');
    expect(arrival - start).toBeGreaterThan(10 * 60_000);
    expect(arrival - start).toBeLessThan(60 * 60_000);
    expect(c.asked.at(-1)!.getTime()).toBe(start);
    // starts by day, arrives after dark: planned for the dark
    expect(trip.light.start).toBe('day');
    expect(trip.light.end).toBe('night');
    expect(trip.night).toBe(true);
  });

  it('a walk entirely by day is a day walk; one that ends after dark is planned for the dark', async () => {
    const day = await planTrip(network, request({ mode: 'arrive', instant: '2026-12-16T16:30:00Z' }), fixed(17));
    const across = await planTrip(network, request({ mode: 'arrive', instant: '2026-12-16T17:05:00Z' }), fixed(17));
    const late = await planTrip(network, request({ mode: 'arrive', instant: '2026-12-16T18:30:00Z' }), fixed(17));
    expect(day.night).toBe(false);
    expect(across.night).toBe(true);
    expect(across.light.start).toBe('day');
    expect(late.light).toEqual({ start: 'night', end: 'night', planned: 'night' });
  });

  it('a street report is found again from where it was made, whatever segment number it carried', async () => {
    const first = await planTrip(network, request({}), fixed());
    if (!first.walk.ok) throw new Error('no route');
    const best = first.walk.routes[0]!;
    const at = best.coordinates[Math.floor(best.coordinates.length / 2)]!;
    const trip = await planTrip(network, request({ reports: [{ id: 'r1', category: 'obstacle', status: 'confirmed', edge: 999_999_999, at }] }), fixed());
    if (!trip.walk.ok) throw new Error('no route');
    const texts = trip.walk.routes.flatMap((r) => r.warnings.map((w) => w.text));
    // either the report shows on a route, or the routes now avoid it: never ignored silently
    const avoided = trip.walk.routes.every((r) => !r.coordinates.some(([x, y]) => x === at[0] && y === at[1]));
    expect(texts.some((t) => t.startsWith('Signalement confirmé')) || avoided).toBe(true);
  });

  it('a wheelchair user with no compatible walk gets accessible public transport', async () => {
    const trip = await planTrip(network, request({ from: [...PLACES.bellecour], to: [...PLACES.croixRousse], profile: presetById('fauteuil') }), fixed());
    // the climb to the Croix-Rousse plateau is steeper than 5 % everywhere for a wheelchair
    expect(trip.walk.ok).toBe(false);
    expect(trip.transitReason).toBe('no-walk');
    expect(trip.transit?.option.legs.length).toBeGreaterThan(0);
  });

  it('a long walk (Confluence → Tête d’Or, over an hour) also offers faster public transport', async () => {
    const trip = await planTrip(network, request({ from: [...PLACES.confluence], to: [...PLACES.teteDor] }), fixed());
    if (!trip.walk.ok) throw new Error('no route');
    expect(trip.transitReason).toBe('faster');
    expect(trip.transit!.option.total).toBeLessThan(trip.walk.routes[0]!.duration - TRANSIT_SAVING_SECONDS);
  });

  it('a 30-minute walk does not suggest public transport', async () => {
    const trip = await planTrip(network, request({}), fixed());
    expect(trip.transit).toBeNull();
  });

  it('at night, a dark part is placed: its street and distance from the start, and a point on the map (R-004, persona nuit N2)', async () => {
    const trip = await planTrip(network, request({ from: [...PLACES.bellecour], to: [...PLACES.teteDor], instant: '2026-12-25T23:30:00Z' }), fixed());
    if (!trip.walk.ok) throw new Error('no route');
    const dark = trip.walk.routes.flatMap((r) => r.warnings).filter((w) => w.kind === 'night' && /éclair/.test(w.text));
    expect(dark.length).toBeGreaterThan(0);
    for (const w of dark) {
      expect(w.text).toMatch(/à environ .+ du départ/);
      expect(w.at).toBeDefined();
    }
  });

  it('with a stroller, the gentler way up to the Croix-Rousse is chosen over a quicker, steeper one (Adam 24/12)', async () => {
    const trip = await planTrip(network, request({ from: [4.8335, 45.7676], to: [...PLACES.croixRousse], profile: presetById('poussette') }), fixed());
    if (!trip.walk.ok) throw new Error('no route');
    const best = trip.walk.routes.find((r) => r.role === 'best')!;
    const others = trip.walk.routes.filter((r) => r !== best);
    // the best route's steepest piece is gentler than the quicker route's
    for (const r of others) expect(best.steepestUp?.grade ?? 0).toBeLessThan(r.steepestUp?.grade ?? 100);
    expect(best.steepestUp?.grade ?? 100).toBeLessThan(12);
  });

  it('with a stroller in 32 °C heat, the way up stays as gentle as at 18 °C (RTE-013, Adam 24/12)', async () => {
    const at = (t: number): Conditions => ({
      weatherAt: async () => ({ ok: true, weather: { ...MILD.weather!, temperature: t, apparentTemperature: t } }) as WeatherResult,
      light: () => 'day',
    });
    const req = request({ from: [4.8335, 45.7676], to: [...PLACES.croixRousse], profile: presetById('poussette'), instant: '2026-07-16T12:00:00Z' });
    const mild = await planTrip(network, req, at(18));
    const hot = await planTrip(network, req, at(32));
    if (!mild.walk.ok || !hot.walk.ok) throw new Error('no route');
    const gentlest = (rs: RouteSummary[]) => Math.min(...rs.map((r) => r.steepestUp?.grade ?? 0));
    // the heat makes climbs weigh more, so the gentlest way offered is never steeper than in mild weather
    expect(gentlest(hot.walk.routes)).toBeLessThanOrEqual(gentlest(mild.walk.routes) + 0.5);
    const best = hot.walk.routes.find((r) => r.role === 'best')!;
    expect(best.steepestUp?.grade ?? 0).toBeLessThanOrEqual(gentlest(mild.walk.routes) + 0.5);
  });

  it('a route labelled « Le plus rapide » is never slower than another route shown (auditeur routage, iteration-011)', async () => {
    const trip = await planTrip(network, request({ from: [4.824918, 45.747628], to: [4.84845, 45.759619], instant: '2026-12-16T22:30:00Z' }), fixed());
    if (!trip.walk.ok) throw new Error('no route');
    const fastest = trip.walk.routes.find((r) => r.role === 'fastest');
    if (fastest) for (const r of trip.walk.routes) expect(fastest.duration).toBeLessThanOrEqual(r.duration);
  });

  it('a slope the Métropole measured is never replaced by a short altitude-model reading labelled « mesurée » (R-004)', async () => {
    const trip = await planTrip(network, request({ from: [4.8335, 45.7676], to: [...PLACES.croixRousse], profile: presetById('poussette') }), fixed());
    if (!trip.walk.ok) throw new Error('no route');
    for (const r of trip.walk.routes) if (r.steepestUp?.source === 'measured') expect(r.steepestUp.grade).toBeLessThan(20);
  });

  it('a short estimated slope on flat Place Bellecour is not shown as the steepest slope', async () => {
    const trip = await planTrip(network, request({ from: [4.831662, 45.757597], to: [4.833417, 45.767449] }), fixed());
    if (!trip.walk.ok) throw new Error('no route');
    for (const r of trip.walk.routes) expect(r.steepestUp?.grade ?? 0).toBeLessThan(12);
    // …but it is not hidden either: it is listed as a point to check
    expect(trip.walk.routes[0]!.warnings.some((w) => w.text.startsWith('Pente estimée') && w.text.includes('court passage'))).toBe(true);
  });

  it('arriving by a time when night falls during the guess: the start matches the route actually planned', async () => {
    // the guess (arrival minus 30 min) is by day, the real start (about 25 min before) is night
    const c: Conditions = { weatherAt: async () => MILD, light: (when) => (when.getTime() >= Date.parse('2026-12-16T16:33:00Z') ? 'night' : 'day') };
    const arrival = '2026-12-16T17:00:00Z';
    const trip = await planTrip(network, request({ mode: 'arrive', instant: arrival }), c);
    if (!trip.walk.ok) throw new Error('no route');
    // planned for the darker of the start and the end of the walk
    expect(trip.night).toBe(c.light(new Date(trip.start)) === 'night' || c.light(new Date(arrival)) === 'night');
    const startToArrival = (Date.parse(arrival) - Date.parse(trip.start)) / 1000;
    // the start is the arrival minus one of the routes found, within a minute of rounding
    expect(Math.min(...trip.walk.routes.map((r) => Math.abs(startToArrival - r.duration)))).toBeLessThan(60);
  });

  it('a walk that starts by day and ends after dark is planned for the dark, and says so', async () => {
    // night from 17:10 UTC; the walk starts at 17:00 UTC and lasts well over 10 minutes
    const c: Conditions = { weatherAt: async () => MILD, light: (when) => (when.getTime() >= Date.parse('2026-12-16T17:10:00Z') ? 'night' : 'day') };
    const trip = await planTrip(network, request({ instant: '2026-12-16T17:00:00Z' }), c);
    if (!trip.walk.ok) throw new Error('no route');
    expect(trip.light).toEqual({ start: 'day', end: 'night', planned: 'night' });
    expect(trip.night).toBe(true);
  });

  it('every proposed route has a name its figures justify, never a meaningless one', async () => {
    const pairs: [number[], number[]][] = [
      [PLACES.bellecour, PLACES.croixRousse],
      [PLACES.partDieu, PLACES.gratteCiel],
      [PLACES.confluence, PLACES.bellecour],
    ];
    for (const [from, to] of pairs) {
      const trip = await planTrip(network, request({ from: from as [number, number], to: to as [number, number] }), fixed());
      if (!trip.walk.ok) continue;
      const titles = trip.walk.routes.map((r) => r.title);
      expect(titles).not.toContain('Autre possibilité');
      expect(new Set(titles).size).toBe(titles.length);
    }
  });

  it('the first instruction gives a compass direction', async () => {
    const trip = await planTrip(network, request({}), fixed());
    if (!trip.walk.ok) throw new Error('no route');
    expect(trip.walk.routes[0]!.steps[0]!.instruction).toMatch(/^Partez vers le (nord|sud|est|ouest)/);
  });
});

describe('activeWorks', () => {
  const w = { id: 'w', name: 'Rue test', detail: '', type: 'Travaux', start: '2026-12-10', end: '2026-12-15', edges: [1], outline: [] };
  it('uses the day in Lyon, not in UTC', () => {
    // 23:30 UTC on the 15th is already the 16th in Lyon: the works have ended
    expect(activeWorks([w], new Date('2026-12-15T23:30:00Z'))).toHaveLength(0);
    expect(activeWorks([w], new Date('2026-12-15T22:30:00Z'))).toHaveLength(1);
    expect(activeWorks([w], new Date('2026-12-09T12:00:00Z'))).toHaveLength(0);
  });
});

describe('nameAlternatives', () => {
  const base = { role: 'alternative', title: 'x', parkLength: 0, heritage: [], stairsVerified: 0, stairsSuspected: 0, steepestUp: { grade: 4 }, effort: 1000, climb: 20, shadePercent: 20, busyRoadLength: 0, works: [], benches: 0 };
  const mk = (o: object) => ({ ...base, ...o }) as unknown as RouteSummary;
  it('names an alternative after what it does better than every other route', () => {
    const best = mk({ role: 'best', title: 'Le plus adapté à vous', steepestUp: { grade: 8 } });
    const alt = mk({ steepestUp: { grade: 3 } });
    expect(nameAlternatives([best, alt], false).map((r) => r.title)).toEqual(['Le plus adapté à vous', 'Le moins pentu']);
  });
  it('drops an alternative with no notable advantage', () => {
    const best = mk({ role: 'best', title: 'Le plus adapté à vous' });
    expect(nameAlternatives([best, mk({})], false)).toHaveLength(1);
  });
  it('never calls a route shaded after dark', () => {
    const best = mk({ role: 'best', title: 'Le plus adapté à vous' });
    expect(nameAlternatives([best, mk({ shadePercent: 60 })], true)).toHaveLength(1);
  });
});

describe('modes and personal constraints', () => {
  it('a discovery walk never brings back stairs the person excluded', async () => {
    const { effectiveProfile, NO_PERSONAL } = await import('../src/core/profiles');
    const mode = presetById('decouverte');
    const personal = { ...NO_PERSONAL, constraints: { stairs: 'forbid' as const, maxSlope: 6, minSidewalk: null, avoidRough: false } };
    const p = effectiveProfile(mode, personal);
    expect(p.constraints.stairs).toBe('forbid');
    expect(p.constraints.maxSlope).toBe(6);
    expect(p.criteria.discovery).toBe(3);
  });
  it('the stricter rule wins on every constraint', async () => {
    const { stricter } = await import('../src/core/profiles');
    expect(stricter({ stairs: 'avoid', maxSlope: 8, minSidewalk: 0.9, avoidRough: false }, { stairs: 'allow', maxSlope: 5, minSidewalk: 1.4, avoidRough: true })).toEqual({ stairs: 'avoid', maxSlope: 5, maxDown: null, minSidewalk: 1.4, avoidRough: true });
    expect(stricter({ stairs: 'allow', maxSlope: null, maxDown: 7, minSidewalk: null, avoidRough: false }, { stairs: 'allow', maxSlope: null, maxDown: 4, minSidewalk: null, avoidRough: false }).maxDown).toBe(4);
  });
  it('a mode saved by an older version keeps its settings and gains the new criteria', async () => {
    const { normalizeProfile } = await import('../src/core/profiles');
    const old = { id: 'fauteuil', label: 'Fauteuil roulant', criteria: { effort: 2, accessibility: 3, safety: 1, environment: 1, time: 1 }, constraints: { stairs: 'forbid', maxSlope: 6, minSidewalk: 1.2, avoidRough: true } };
    const p = normalizeProfile(old as never);
    expect(p.constraints.maxSlope).toBe(6);
    expect(p.constraints.minSidewalk).toBe(1.2);
    expect(p.criteria.effort).toBe(2);
    expect(p.criteria.green).toBe(0);
    expect(p.label).toBe('En fauteuil roulant');
  });
  it('the slow pace habit lowers the walking speed, the name never matters', async () => {
    const { effectiveProfile, NO_PERSONAL } = await import('../src/core/profiles');
    const p = effectiveProfile(presetById('quotidien'), { ...NO_PERSONAL, pace: 'slow' });
    expect(p.pace).toBeLessThan(presetById('quotidien').pace);
  });
  it('the discovery mode passes more heritage places than the everyday mode', async () => {
    const req = (id: string) => request({ from: PLACES.bellecour as [number, number], to: [4.8274, 45.7622] as [number, number], profile: presetById(id) });
    const a = await planTrip(network, req('quotidien'), fixed(23));
    const b = await planTrip(network, req('decouverte'), fixed(23));
    if (!a.walk.ok || !b.walk.ok) throw new Error('no route');
    expect(b.walk.routes[0]!.heritage.length).toBeGreaterThanOrEqual(a.walk.routes[0]!.heritage.length);
  });
});

describe('RTE-003: Fourvière in a wheelchair', () => {
  it('proposes the F2 funicular and says where the usable walk ends, without relaxing the slope limit', async () => {
    const a = await planTrip(network, request({ from: [4.827, 45.7608], to: [4.8226, 45.7623], profile: presetById('fauteuil') }), fixed(23));
    // no walking route: the slopes up the hill are above the 5 % limit
    expect(a.walk.ok).toBe(false);
    expect(a.transit?.option.legs.map((l) => l.line)).toEqual(['F2']);
    // the basilica point sits on a steep garden path: the walk stops short, and the gap is given
    expect(a.transit!.endGap).toBeGreaterThan(25);
    expect(a.transit!.endGap).toBeLessThan(80);
    expect(presetById('fauteuil').constraints.maxSlope).toBe(5);
  });
});

