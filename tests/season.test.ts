import { describe, expect, it } from 'vitest';
import { seasonAt } from '../src/core/season';

describe('seasonAt (Europe/Paris months)', () => {
  it('names the meteorological season', () => {
    expect(seasonAt(new Date('2026-12-24T01:00:00Z'))).toBe('winter');
    expect(seasonAt(new Date('2027-02-28T12:00:00Z'))).toBe('winter');
    expect(seasonAt(new Date('2027-03-01T12:00:00Z'))).toBe('spring');
    expect(seasonAt(new Date('2027-07-14T12:00:00Z'))).toBe('summer');
    expect(seasonAt(new Date('2027-10-01T12:00:00Z'))).toBe('autumn');
  });
  it('uses the Paris date, not UTC, at midnight', () => {
    // 30 Nov 23:30 UTC is already 1 December in Paris
    expect(seasonAt(new Date('2026-11-30T23:30:00Z'))).toBe('winter');
  });
});

describe('heat and climbing (Adam 24/12: « moins fatigant »)', () => {
  it('a climb counts more in the heat, by day only, and the surcharge is capped', async () => {
    const { heatEffortFactor, HEAT_EFFORT_MAX } = await import('../src/core/season');
    expect(heatEffortFactor(24, true)).toBe(1);
    expect(heatEffortFactor(30, true)).toBeCloseTo(1.2);
    expect(heatEffortFactor(45, true)).toBe(HEAT_EFFORT_MAX);
    expect(heatEffortFactor(35, false)).toBe(1);
    expect(heatEffortFactor(null, true)).toBe(1);
  });
});
