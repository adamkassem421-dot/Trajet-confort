import { describe, expect, it } from 'vitest';
import { darker, lightPhase } from '../src/services/daylight';

// Lyon, real sun positions (SunCalc). Times are UTC instants.
describe('lightPhase', () => {
  it('winter: day at noon, twilight just after sunset, night later', () => {
    // 15 December: sunset in Lyon is about 16:57 Paris time (15:57 UTC), civil dusk about 17:31 (16:31 UTC)
    expect(lightPhase(new Date('2026-12-15T11:00:00Z'))).toBe('day');
    expect(lightPhase(new Date('2026-12-15T16:10:00Z'))).toBe('twilight');
    expect(lightPhase(new Date('2026-12-15T17:30:00Z'))).toBe('night');
  });
  it('summer evening at 21:00 Paris time is still day, 22:00 is twilight', () => {
    // 21 June: sunset about 21:28 Paris time (19:28 UTC), civil dusk about 22:04 (20:04 UTC)
    expect(lightPhase(new Date('2027-06-21T19:00:00Z'))).toBe('day');
    expect(lightPhase(new Date('2027-06-21T19:50:00Z'))).toBe('twilight');
    expect(lightPhase(new Date('2027-06-21T21:00:00Z'))).toBe('night');
  });
  it('the same clock time changes phase across the autumn clock change', () => {
    // 18:00 Paris time on 24 October 2026 (UTC+2) and on 25 October (UTC+1, after the change)
    expect(lightPhase(new Date('2026-10-24T16:00:00Z'))).not.toBe('night');
    expect(lightPhase(new Date('2026-10-25T17:00:00Z'))).not.toBe('day');
  });
  it('just after midnight is night, early dawn is twilight', () => {
    expect(lightPhase(new Date('2026-12-15T23:30:00Z'))).toBe('night');
    // 16 December: civil dawn about 07:44 Paris (06:44 UTC), sunrise about 08:17 (07:17 UTC)
    expect(lightPhase(new Date('2026-12-16T07:00:00Z'))).toBe('twilight');
  });
  it('darker picks the darker phase', () => {
    expect(darker('day', 'twilight')).toBe('twilight');
    expect(darker('night', 'day')).toBe('night');
  });
});
