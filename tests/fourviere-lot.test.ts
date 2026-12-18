import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Graph } from '../src/core/graph';
import type { NetworkFile, WorksFile } from '../src/core/network';
import { hasToday, NO_CONTEXT, presetById, todayLabels, todayNote, todayShort, withToday } from '../src/core/profiles';
import { planTrip, type Conditions, type TripRequest } from '../src/core/trip';
import { reliefLine } from '../src/core/summary';

/**
 * Lot « Saint-Jean → Fourvière » (iteration-004/005): the route card must say where the
 * climb is (§100–101), and settings for this trip only must say what they changed.
 * Pass conditions and counterexamples were written from the cycle-1 findings before the fix.
 */
const dir = 'public/data/lyon-villeurbanne/';
const graph = new Graph(JSON.parse(readFileSync(`${dir}network.json`, 'utf8')) as NetworkFile);
const works = (JSON.parse(readFileSync(`${dir}works.json`, 'utf8')) as WorksFile).works;
const conditions: Conditions = {
  weatherAt: async () => ({ ok: true, weather: { temperature: 12, apparentTemperature: 11, precipitation: 0, precipitationProbability: 0, windSpeed: 8, weatherCode: 1, source: 'test', fetchedAt: '2026-12-18T08:00:00Z' } }),
  light: () => 'day',
};
const SAINT_JEAN: [number, number] = [4.827, 45.7608];
const FOURVIERE: [number, number] = [4.8226, 45.7623];
const req = (over: Partial<TripRequest> = {}): TripRequest => ({
  from: SAINT_JEAN,
  to: FOURVIERE,
  instant: '2026-12-18T10:00:00Z',
  mode: 'depart',
  profile: presetById('quotidien'),
  context: NO_CONTEXT,
  reports: [],
  ...over,
});

describe('relief line on the route card (§100–101)', () => {
  it('Saint-Jean → Fourvière: says the climb, where the steepest stretch is, and the steps', async () => {
    const a = await planTrip({ graph, works }, req(), conditions);
    if (!a.walk.ok) throw new Error('no route');
    const best = a.walk.routes[0]!;
    const line = reliefLine(best)!;
    expect(line).toMatch(/^Montée de \d+ m/);
    // located from street-section data only, with its distance from the start
    expect(best.steepestUp?.fromStart).toBeGreaterThan(0);
    expect(line).toMatch(/passage le plus raide \d+(,\d)? %/);
    expect(line).toMatch(/du départ|dès le départ/);
    if (best.steepestUp?.source === 'estimated') expect(line).toContain('(estimée)');
    if (best.stairsVerified > 0) expect(line).toContain('avec marches');
  });

  it('counterexample: without a located stretch, it never invents a place', () => {
    const line = reliefLine({ climb: 40, steepestUp: { grade: 9, source: 'estimated', at: [0, 0] }, stairsVerified: 0, stairsSuspected: 0 })!;
    expect(line).toBe('Montée de 40 m ; passage le plus raide 9 % (estimée).');
    expect(line).not.toMatch(/départ/);
  });

  it('counterexample: a flat route with no steps adds nothing to the card', () => {
    expect(reliefLine({ climb: 4, steepestUp: { grade: 2, source: 'measured', at: [0, 0] }, stairsVerified: 0, stairsSuspected: 0 })).toBeNull();
  });
});

describe('settings for this trip only say what they changed', () => {
  it('« plus fatigué » on Saint-Jean → Fourvière compares with an ordinary day', async () => {
    const a = await planTrip({ graph, works }, req({ context: { ...NO_CONTEXT, tired: true } }), conditions);
    if (!a.walk.ok) throw new Error('no route');
    expect(a.walk.today).toBeDefined();
    const note = todayNote({ ...NO_CONTEXT, tired: true }, a.walk.today, a.walk.routes[0]!)!;
    expect(note).toMatch(/^Pour ce trajet seulement \(plus fatigué\) : /);
    expect(note).toMatch(/même chemin|chemin différent/);
    expect(note).toContain('Votre profil n’a pas changé.');
  });

  it('no today setting: nothing to compare and nothing said', async () => {
    const a = await planTrip({ graph, works }, req(), conditions);
    if (!a.walk.ok) throw new Error('no route');
    expect(a.walk.today).toBeUndefined();
    expect(todayNote(NO_CONTEXT, undefined, a.walk.routes[0]!)).toBeNull();
  });

  it('same streets: says so, with the slower time', () => {
    const note = todayNote({ ...NO_CONTEXT, tired: true }, { samePath: true, durationWithout: 960, climbWithout: 85 }, { duration: 1080, climb: 85 })!;
    expect(note).toBe(
      'Pour ce trajet seulement (plus fatigué) : même chemin qu’un jour ordinaire, aucun trajet plus doux n’a été trouvé dans votre limite de détour. Temps compté : 18 min au lieu de 16 min, à un pas plus lent. Votre profil n’a pas changé.',
    );
  });

  it('no compatible walking route: says the setting could not change that', () => {
    expect(todayNote({ ...NO_CONTEXT, tired: true }, undefined, null)).toMatch(/sans effet ici, car aucun trajet à pied/);
  });
});

describe('todayShort (review R-002: the answer in one line)', () => {
  const tired = { ...NO_CONTEXT, tired: true };
  it('says same path and the time in one line', () => {
    expect(todayShort(tired, { samePath: true, durationWithout: 900, climbWithout: 85 }, { duration: 1080, climb: 85 })).toBe('Plus fatigué : même chemin, 18 min au lieu de 15.');
  });
  it('says a gentler path when the climb is lower', () => {
    expect(todayShort(tired, { samePath: false, durationWithout: 900, climbWithout: 85 }, { duration: 1080, climb: 60 })).toBe('Plus fatigué : chemin plus doux, 18 min au lieu de 15.');
  });
  it('is silent with no setting for today or no route', () => {
    expect(todayShort(NO_CONTEXT, undefined, { duration: 600, climb: 0 })).toBeNull();
    expect(todayShort(tired, undefined, null)).toBeNull();
  });
});

describe('limits loosened for this trip only (review R-002)', () => {
  const wheel = presetById('fauteuil')!;
  it('withToday loosens only what was pressed, and never tightens', () => {
    const p = withToday(wheel, { ...NO_CONTEXT, relax: { trip: 'a → b', maxSlope: 8 } });
    expect(p.constraints.maxSlope).toBe(8);
    expect(p.constraints.stairs).toBe(wheel.constraints.stairs);
    expect(p.constraints.minSidewalk).toBe(wheel.constraints.minSidewalk);
    expect(wheel.constraints.maxSlope).toBe(5); // the saved mode itself is untouched
  });
  it('says the loosened limit among the settings for this trip', () => {
    expect(todayLabels({ ...NO_CONTEXT, relax: { trip: 'a → b', maxSlope: 8 } })).toEqual(['pentes jusqu’à 8 %']);
    expect(hasToday({ ...NO_CONTEXT, relax: { trip: 'a → b', stairs: true } })).toBe(true);
  });

});
