import { describe, expect, it } from 'vitest';
import { advantageSentence, comfortGapNote, comparisonRows, differences, differenceSentence } from '../src/core/compare';
import { effectiveProfile, NO_PERSONAL, presetById } from '../src/core/profiles';
import type { RouteSummary } from '../src/core/summary';

const base = {
  role: 'best',
  title: 'Le plus adapté à vous',
  duration: 1200,
  length: 1500,
  climb: 30,
  steepestUp: { grade: 7, source: 'measured', at: [0, 0] },
  stairsVerified: 0,
  stairsSuspected: 0,
  busyRoadLength: 0,
  parkLength: 0,
  shadePercent: 20,
  heritage: [],
  benches: 2,
  warnings: [],
  globalScore: 70,
};
const mk = (o: object) => ({ ...base, ...o }) as unknown as RouteSummary;

describe('route comparison', () => {
  it('says the cost first, then the gain, in figures', () => {
    const ref = mk({});
    const gentle = mk({ duration: 1200 + 4 * 60, steepestUp: { grade: 3, source: 'measured', at: [0, 0] } });
    expect(differenceSentence(gentle, ref)).toBe('4 minutes supplémentaires, mais une pente maximale réduite de 7 % à 3 %');
  });

  it('says nothing when no difference is large enough to be felt', () => {
    const ref = mk({});
    const twin = mk({ duration: 1220, climb: 34, busyRoadLength: 80 });
    expect(differences(twin, ref)).toEqual([]);
    expect(differenceSentence(twin, ref)).toBeNull();
  });

  it('a faster route with more stairs is said as a gain then a cost', () => {
    const ref = mk({});
    const quick = mk({ duration: 1200 - 3 * 60, stairsVerified: 2 });
    expect(differenceSentence(quick, ref)).toBe('3 minutes de moins, mais 2 passages avec marches en plus');
  });

  it('marks the best value only when it clearly stands out', () => {
    const rows = comparisonRows([mk({}), mk({ duration: 1500, climb: 5 }), mk({ duration: 1210, climb: 28, globalScore: null })]);
    const time = rows.find((r) => r.label === 'Durée')!;
    expect(time.best).toBeNull(); // 1200 and 1210 s: no clear winner
    const climb = rows.find((r) => r.label === 'Montée')!;
    expect(climb.best).toBe(1);
    const comfort = rows.find((r) => r.label === 'Confort')!;
    expect(comfort.values[2]).toBe('Non noté');
    expect(comfort.best).toBeNull();
  });
});

import { nearbyAmenities } from '../src/core/nearby';
describe('amenities near a route', () => {
  it('counts points within 100 m of the path, not beyond', () => {
    // a 400 m path going east along latitude 45.76
    const path: [number, number][] = [
      [4.83, 45.76],
      [4.8351, 45.76],
    ];
    const near = [4832000, 45760500]; // about 55 m north of the path
    const far = [4832000, 45762000]; // about 220 m north
    const n = nearbyAmenities(path, { benches: [...near, ...far], toilets: far, fountains: near });
    expect(n).toEqual({ benches: 1, toilets: 0, fountains: 1 });
  });
});

describe('the recommended route explains itself', () => {
  const best = mk({ duration: 1200 + 2 * 60, steepestUp: { grade: 22, source: 'measured', at: [0, 0] }, globalScore: 81 });
  const fast = mk({ role: 'fastest', title: 'Le plus rapide', stairsVerified: 6, steepestUp: { grade: 18, source: 'measured', at: [0, 0] }, globalScore: 91 });

  it('leads with what it avoids, then what it costs', () => {
    expect(advantageSentence(best, [fast])).toBe('Par rapport à « le plus rapide » : 6 passages avec marches en moins, pour 2 minutes de plus.');
  });

  it('says why its comfort mark is lower when another route scores clearly higher', () => {
    expect(comfortGapNote(best, [fast])).toBe('Note de confort plus basse que « le plus rapide » (91), surtout pour une pente maximale de 22 % au lieu de 18 %.');
    expect(comfortGapNote(mk({ globalScore: 90 }), [fast])).toBeNull();
  });
});

describe('rolling in a wheelchair', () => {
  it('always rules out steps and fills in the accessible slope and width', () => {
    const p = effectiveProfile(presetById('quotidien'), { ...NO_PERSONAL, rolling: true });
    expect(p.constraints.stairs).toBe('forbid');
    expect(p.constraints.maxSlope).toBe(5);
    expect(p.constraints.minSidewalk).toBe(1.4);
    expect(p.mobility).toBe('wheelchair');
  });

  it('keeps a slope the person set themselves', () => {
    const p = effectiveProfile(presetById('quotidien'), { ...NO_PERSONAL, rolling: true, constraints: { ...NO_PERSONAL.constraints, maxSlope: 8 } });
    expect(p.constraints.maxSlope).toBe(8);
  });
});

describe('warningKinds (TRUST-001)', () => {
  it('names each kind of point to check once, in order of appearance', async () => {
    const { warningKinds } = await import('../src/core/summary');
    expect(
      warningKinds([
        { kind: 'works', text: 'Chantier : A' },
        { kind: 'slope', text: 'Pente estimée' },
        { kind: 'works', text: 'Chantier : B' },
      ]),
    ).toBe('chantier, pente');
    expect(warningKinds([])).toBe('');
  });
});

describe('estimated slopes in comparisons (iteration-003, PERSONA-BLIND-01)', () => {
  it('says « estimée » when one side of the comparison is an estimate', () => {
    const ref = mk({ steepestUp: { grade: 18, source: 'estimated', at: [0, 0] } });
    const r = mk({ steepestUp: { grade: 22, source: 'measured', at: [0, 0] } });
    expect(differenceSentence(r, ref)).toContain('22 % au lieu de 18 % (estimée)');
    expect(comparisonRows([r, ref]).find((x) => x.label === 'Pente la plus raide')!.values).toEqual(['22 %', '18 % (estimée)']);
  });
});

describe('possible steps are not called known steps (STR, iteration-003)', () => {
  it('says « avec marches possibles » when only suspected steps differ', () => {
    const ref = mk({ stairsVerified: 0, stairsSuspected: 0 });
    const r = mk({ stairsVerified: 0, stairsSuspected: 3 });
    expect(differences(r, ref).find((d) => d.key === 'stairs')!.text).toBe('3 passages avec marches possibles en plus');
    expect(comparisonRows([r, ref]).find((x) => x.label === 'Passages avec marches')!.values).toEqual(['0 connus, 3 possibles', '0']);
  });

  it('one minute is singular, and the gap matches the minutes shown on the two cards (R-004)', () => {
    const ref = mk({ duration: 18 * 60 - 10 });
    const one = mk({ duration: 19 * 60 });
    expect(differences(one, ref).find((d) => d.key === 'time')?.text).toBe('1 minute supplémentaire');
    const two = mk({ duration: 20 * 60 - 5 });
    // 17 min 50 s shows « 18 min », 19 min 55 s shows « 20 min »: the gap said is 2, never 3
    expect(differences(two, ref).find((d) => d.key === 'time')?.text).toBe('2 minutes supplémentaires');
  });
});
