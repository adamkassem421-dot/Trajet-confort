import { describe, expect, it } from 'vitest';
import { checkPosition, checkTime, matchRoute, walkedSummary } from '../src/core/guidance';

const BBOX: [number, number, number, number] = [4.768, 45.707, 4.921, 45.809];
const START: [number, number] = [4.8327, 45.7588]; // Bellecour

describe('checkPosition', () => {
  it('near the start: guidance can start', () => {
    expect(checkPosition([4.8333, 45.7590], 10, START, BBOX).kind).toBe('near');
  });
  it('a vague fix widens the tolerance', () => {
    // about 140 m away, 60 m accuracy
    expect(checkPosition([4.8345, 45.7588], 60, START, BBOX).kind).toBe('near');
    expect(checkPosition([4.8345, 45.7588], 5, START, BBOX).kind).toBe('far');
  });
  it('far from the start inside Lyon', () => {
    const c = checkPosition([4.8590, 45.7605], 15, START, BBOX); // Part-Dieu
    expect(c.kind).toBe('far');
    expect(c.distance).toBeGreaterThan(1500);
  });
  it('outside the covered area', () => {
    expect(checkPosition([2.3522, 48.8566], 15, START, BBOX).kind).toBe('outside'); // Paris
  });
  it('a fix too vague to judge is reported as such', () => {
    expect(checkPosition([4.8590, 45.7605], 1500, START, BBOX).kind).toBe('imprecise');
  });
});

describe('checkTime', () => {
  const planned = new Date('2026-12-15T16:30:00Z');
  it('within five minutes either side is on time', () => {
    expect(checkTime(planned, new Date('2026-12-15T16:26:00Z')).kind).toBe('on-time');
    expect(checkTime(planned, new Date('2026-12-15T16:34:00Z')).kind).toBe('on-time');
  });
  it('much earlier or later asks first', () => {
    expect(checkTime(planned, new Date('2026-12-15T14:00:00Z'))).toEqual({ kind: 'early', minutes: 150 });
    expect(checkTime(planned, new Date('2026-12-15T16:50:00Z'))).toEqual({ kind: 'late', minutes: 20 });
  });
});

describe('walkedSummary', () => {
  it('needs two positions and some distance', () => {
    expect(walkedSummary(null, null)).toBeNull();
    expect(walkedSummary({ at: 0, along: 0 }, { at: 60_000, along: 10 })).toBeNull();
    expect(walkedSummary({ at: 0, along: 100 }, { at: 600_000, along: 800 })).toEqual({ duration: 600, distance: 700 });
  });
});

describe('matchRoute (§12: a recalculation never silently swaps the chosen route)', () => {
  const r = (role: string, title: string, edges: number[], duration: number) => ({ role, title, edges, duration });
  const routes = [r('best', 'Le plus adapté à vous', [1, 2, 3], 600), r('fastest', 'Le plus rapide', [1, 4, 5], 480), r('alternative', 'Moins de marches', [6, 7, 3], 720)];

  it('keeps the same kind of route, not the first one', () => {
    const m = matchRoute(r('fastest', 'Le plus rapide', [9, 4], 540), routes);
    expect(m.index).toBe(1);
    expect(m.change).toBe('Trajet recalculé : environ 8 min au lieu de 9 min.');
  });
  it('a named alternative is found by its name', () => {
    expect(matchRoute(r('alternative', 'Moins de marches', [6], 700), routes).index).toBe(2);
  });
  it('says so when the chosen kind is no longer offered', () => {
    const m = matchRoute(r('alternative', 'Le moins pentu', [4, 5], 500), routes);
    expect(m.index).toBe(1); // shares the most streets
    expect(m.change).toContain('« Le moins pentu » n’est plus proposé');
    expect(m.change).toContain('« Le plus rapide »');
  });
  it('same duration is said plainly', () => {
    expect(matchRoute(r('best', 'Le plus adapté à vous', [1], 610), routes).change).toBe('Trajet recalculé : environ 10 min, comme prévu.');
  });
  it('no route: no index', () => {
    expect(matchRoute(r('best', 'x', [], 1), []).index).toBe(-1);
  });
});
