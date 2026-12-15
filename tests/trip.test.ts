import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Graph } from '../src/core/graph';
import type { NetworkFile, WorksFile } from '../src/core/network';
import { NO_CONTEXT, presetById } from '../src/core/profiles';
import { activeWorks, planTrip, TRANSIT_SAVING_SECONDS, type Conditions, type TripRequest, type WeatherResult } from '../src/core/trip';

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
    isNight: (when) => when.getUTCHours() >= nightFromUtcHour || when.getUTCHours() < 7,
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

  it('arriving by a time: the start is the arrival minus the walk, and night is judged at the real start', async () => {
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
    expect(trip.night).toBe(false);
  });

  it('arriving just after nightfall is planned as a night walk only if the start is after dark', async () => {
    const early = await planTrip(network, request({ mode: 'arrive', instant: '2026-12-16T17:05:00Z' }), fixed(17));
    const late = await planTrip(network, request({ mode: 'arrive', instant: '2026-12-16T18:30:00Z' }), fixed(17));
    expect(early.night).toBe(false);
    expect(late.night).toBe(true);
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

  it('a short estimated slope on flat Place Bellecour is not shown as the steepest slope', async () => {
    const trip = await planTrip(network, request({ from: [4.831662, 45.757597], to: [4.833417, 45.767449] }), fixed());
    if (!trip.walk.ok) throw new Error('no route');
    for (const r of trip.walk.routes) expect(r.steepestUp?.grade ?? 0).toBeLessThan(12);
    // …but it is not hidden either: it is listed as a point to check
    expect(trip.walk.routes[0]!.warnings.some((w) => w.text.startsWith('Pente estimée') && w.text.includes('court passage'))).toBe(true);
  });

  it('arriving by a time when night falls during the guess: the start matches the route actually planned', async () => {
    // the guess (arrival minus 30 min) is by day, the real start (about 25 min before) is night
    const c: Conditions = { weatherAt: async () => MILD, isNight: (when) => when.getTime() >= Date.parse('2026-12-16T16:33:00Z') };
    const arrival = '2026-12-16T17:00:00Z';
    const trip = await planTrip(network, request({ mode: 'arrive', instant: arrival }), c);
    if (!trip.walk.ok) throw new Error('no route');
    expect(trip.night).toBe(c.isNight(new Date(trip.start)));
    const startToArrival = (Date.parse(arrival) - Date.parse(trip.start)) / 1000;
    // the start is the arrival minus one of the routes found, within a minute of rounding
    expect(Math.min(...trip.walk.routes.map((r) => Math.abs(startToArrival - r.duration)))).toBeLessThan(60);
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
