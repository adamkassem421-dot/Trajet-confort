import { describe, expect, it } from 'vitest';
import { rideShape, type LinesFile } from '../src/services/lines';
import { constraintWords, stricterThanAsked } from '../src/ui/pages/WelcomePage';
import { LEGAL_MAX_SLOPE, LEGAL_MIN_SIDEWALK, rollingConstraints, NO_PERSONAL } from '../src/core/profiles';

// a straight north-south line, one vertex every ~111 m
const trace: [number, number][] = Array.from({ length: 11 }, (_, i) => [4.83, 45.76 + i * 0.001]);
const file: LinesFile = { builtAt: '2026-12-22', lines: { C: { colour: '#f39200', traces: [trace, [...trace].reverse()] } } };

describe('rideShape (UX-021)', () => {
  it('follows the real trace between the two stops, in the line colour', () => {
    const r = rideShape(file, 'C', [4.8301, 45.7605], [4.8301, 45.7675]);
    expect(r.exact).toBe(true);
    expect(r.colour).toBe('#f39200');
    // board, the vertices from about 45.761 to 45.768, alight: northbound order
    expect(r.coordinates.length).toBeGreaterThan(4);
    expect(r.coordinates[1]![1]).toBeLessThan(r.coordinates[r.coordinates.length - 2]![1]);
  });
  it('falls back to a straight segment when no trace passes near both stops', () => {
    const r = rideShape(file, 'C', [4.8301, 45.7605], [4.85, 45.7675]);
    expect(r.exact).toBe(false);
    expect(r.coordinates).toHaveLength(2);
  });
  it('has no colour for an unknown line or a missing file', () => {
    expect(rideShape(null, 'C', [4.83, 45.76], [4.83, 45.77]).colour).toBeNull();
    expect(rideShape(file, 'ZZ', [4.83, 45.76], [4.83, 45.77]).colour).toBeNull();
  });
});

describe('first visit deductions (PERS-006)', () => {
  it('says the wheelchair limits in words, from the same function the router uses', () => {
    const c = { ...rollingConstraints(NO_PERSONAL.constraints), avoidRough: true };
    const words = constraintWords(c, true, false).join(', ');
    expect(words).toContain('aucune marche');
    expect(words).toContain(`${LEGAL_MAX_SLOPE}\u00a0% au plus, en montée comme en descente`);
    expect(words).toContain(`${LEGAL_MIN_SIDEWALK.toLocaleString('fr-FR', { minimumFractionDigits: 2 })}\u00a0m`);
    expect(words).toContain('pavés évités');
  });
  it('says when the mode applies a stricter limit than the one typed, never a limit that does not apply (R-004, fauteuil F2)', () => {
    const typed = { ...NO_PERSONAL, rolling: true, constraints: { ...rollingConstraints(NO_PERSONAL.constraints), maxSlope: 8 } };
    const applied = { ...typed.constraints, maxSlope: LEGAL_MAX_SLOPE };
    expect(stricterThanAsked(typed, applied)).toBe(`une pente de ${LEGAL_MAX_SLOPE}\u00a0% au plus`);
    expect(stricterThanAsked(typed, typed.constraints)).toBeNull();
  });
  it('says nothing strict when there is no limit', () => {
    expect(constraintWords(NO_PERSONAL.constraints, false, false)).toEqual([]);
  });
});
