import { describe, expect, it } from 'vitest';
import {
  FLAT_WALKING_COST,
  profileEffort,
  reversePieces,
  smoothProfile,
  walkingCost,
  walkingEffort,
  wheelchairWork,
} from '../src/core/effort';

describe('Minetti walking cost', () => {
  it('is 2.5 J/kg/m on flat ground', () => {
    expect(FLAT_WALKING_COST).toBeCloseTo(2.5, 5);
  });
  it('roughly doubles at +10 %', () => {
    const ratio = walkingCost(0.1) / walkingCost(0);
    expect(ratio).toBeGreaterThan(1.8);
    expect(ratio).toBeLessThan(2.3);
  });
  it('is cheapest on a gentle descent, around −10 %', () => {
    expect(walkingCost(-0.1)).toBeLessThan(walkingCost(0));
    expect(walkingCost(-0.1)).toBeLessThan(walkingCost(-0.3));
  });
  it('grows faster than linearly with the slope', () => {
    const at5 = walkingCost(0.05) - walkingCost(0);
    const at15 = walkingCost(0.15) - walkingCost(0);
    expect(at15).toBeGreaterThan(3 * at5);
  });
});

describe('short steep sections are never hidden in an average', () => {
  // The example from the brief: 15 m of rise over 1.5 km is 1 % on average,
  // but one short segment reaches 8 %.
  const pieces = [
    { length: 1400, grade: 5 / 1400 },
    { length: 100, grade: 0.08 },
  ];
  it('reports the steepest piece, not the average', () => {
    const e = profileEffort(pieces, 'smooth');
    expect(e.climb).toBeCloseTo(13, 5);
    expect(e.maxUp).toBeCloseTo(0.08, 5);
  });
  it('costs more than the same climb spread evenly', () => {
    const steep = profileEffort(pieces, 'smooth').walk;
    const even = walkingEffort(1500, 13 / 1500);
    expect(steep).toBeGreaterThan(even);
  });
});

describe('direction matters', () => {
  const up = [{ length: 200, grade: 0.07 }];
  it('climbing is harder than descending the same street', () => {
    const fwd = profileEffort(up, 'smooth');
    const back = profileEffort(reversePieces(up), 'smooth');
    expect(fwd.walk).toBeGreaterThan(back.walk);
    expect(fwd.maxUp).toBeCloseTo(0.07);
    expect(back.maxDown).toBeCloseTo(0.07);
  });
});

describe('wheelchair work', () => {
  it('rough surfaces cost more than smooth ones on the flat', () => {
    expect(wheelchairWork(100, 0, 'rough')).toBeGreaterThan(wheelchairWork(100, 0, 'smooth') * 2);
  });
  it('a 5 % climb costs several times the flat', () => {
    expect(wheelchairWork(100, 0.05, 'smooth')).toBeGreaterThan(4 * wheelchairWork(100, 0, 'smooth'));
  });
  it('a descent still costs braking effort', () => {
    expect(wheelchairWork(100, -0.06, 'smooth')).toBeGreaterThan(0);
  });
});

describe('smoothProfile', () => {
  it('merges points closer than the minimum length', () => {
    const pieces = smoothProfile([
      [0, 100],
      [3, 100.5],
      [12, 101],
      [30, 101],
    ]);
    expect(pieces.every((p) => p.length >= 10)).toBe(true);
    expect(pieces.reduce((s, p) => s + p.length, 0)).toBeCloseTo(30);
  });
  it('keeps a single piece for a short edge', () => {
    const pieces = smoothProfile([
      [0, 100],
      [6, 100.3],
    ]);
    expect(pieces).toHaveLength(1);
    expect(pieces[0]!.grade).toBeCloseTo(0.05);
  });
});
