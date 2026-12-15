import { describe, expect, it } from 'vitest';
import { alongLine, haversine } from '../src/core/geo';
import type { LonLat } from '../src/core/geo';

describe('alongLine', () => {
  const line: LonLat[] = [
    [4.83, 45.75],
    [4.84, 45.75],
    [4.84, 45.76],
  ];

  it('gives the ends at 0 and 1', () => {
    expect(alongLine(line, 0)).toEqual(line[0]);
    const end = alongLine(line, 1)!;
    expect(haversine(end, line[2]!)).toBeLessThan(0.01);
  });

  it('walks the right share of the length', () => {
    const total = haversine(line[0]!, line[1]!) + haversine(line[1]!, line[2]!);
    const p = alongLine(line, 0.5)!;
    // half the length lies past the corner: first leg, then part of the second
    const fromStart = haversine(line[0]!, line[1]!) + haversine(line[1]!, p);
    expect(Math.abs(fromStart - total / 2)).toBeLessThan(1);
  });

  it('clamps outside values and handles empty lines', () => {
    expect(alongLine(line, -2)).toEqual(line[0]);
    expect(alongLine([], 0.5)).toBeNull();
  });
});
