import { describe, expect, it } from 'vitest';
import { crossesMidnight, fromParisLocal, parisParts, schedule } from '../src/core/time';

describe('Europe/Paris local times', () => {
  it('converts a winter time (UTC+1)', () => {
    const r = fromParisLocal('2026-12-15', '09:30');
    expect(r.ok && r.instant.toISOString()).toBe('2026-12-15T08:30:00.000Z');
  });
  it('converts a summer time (UTC+2)', () => {
    const r = fromParisLocal('2026-07-14', '18:00');
    expect(r.ok && r.instant.toISOString()).toBe('2026-07-14T16:00:00.000Z');
  });
  it('rejects a time skipped by the spring change', () => {
    const r = fromParisLocal('2027-03-28', '02:30');
    expect(r.ok).toBe(false);
    expect(!r.ok && r.reason).toBe('nonexistent');
  });
  it('rejects a time that happens twice in the autumn', () => {
    const r = fromParisLocal('2027-10-31', '02:30');
    expect(!r.ok && r.reason).toBe('ambiguous');
  });
  it('rejects malformed input', () => {
    expect(fromParisLocal('15/12/2026', '9h').ok).toBe(false);
  });
});

describe('schedule', () => {
  const start = new Date('2026-12-15T22:50:00Z'); // 23:50 in Paris
  it('rounds the duration up to the minute', () => {
    const s = schedule('depart', start, 61);
    expect(parisParts(s.arrival).time).toBe('23:52');
  });
  it('handles crossing midnight', () => {
    const s = schedule('depart', start, 20 * 60);
    expect(parisParts(s.arrival)).toEqual({ date: '2026-12-16', time: '00:10' });
    expect(crossesMidnight(s.departure, s.arrival)).toBe(true);
  });
  it('computes the departure for a required arrival', () => {
    const s = schedule('arrive', start, 25 * 60);
    expect(parisParts(s.departure).time).toBe('23:25');
  });
});
