import { describe, expect, it } from 'vitest';
import { checkPosition, checkTime, walkedSummary } from '../src/core/guidance';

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
