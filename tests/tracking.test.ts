import { describe, expect, it } from 'vitest';
import { OffRouteDetector, RouteTracker } from '../src/core/tracking';
import type { LonLat } from '../src/core/geo';

// An L-shaped route in central Lyon: ~200 m east, then ~200 m north.
const A: LonLat = [4.83, 45.76];
const B: LonLat = [4.83256, 45.76];
const C: LonLat = [4.83256, 45.7618];

describe('RouteTracker', () => {
  const t = new RouteTracker([A, B, C]);

  it('measures the route length', () => {
    expect(t.length).toBeGreaterThan(390);
    expect(t.length).toBeLessThan(410);
  });

  it('places a point on the first leg', () => {
    const p = t.locate([4.83128, 45.76005]);
    expect(p.along).toBeGreaterThan(90);
    expect(p.along).toBeLessThan(110);
    expect(p.offset).toBeLessThan(10);
  });

  it('reports a large offset away from the route', () => {
    expect(t.locate([4.83, 45.762]).offset).toBeGreaterThan(150);
  });

  it('prefers the part just ahead when the route doubles back', () => {
    // out and back along the same street
    const back = new RouteTracker([A, B, A]);
    const mid: LonLat = [4.83128, 45.76];
    expect(back.locate(mid, 0).along).toBeLessThan(150);
    expect(back.locate(mid, 300).along).toBeGreaterThan(250);
  });
});

describe('OffRouteDetector', () => {
  it('needs several consecutive far fixes', () => {
    const d = new OffRouteDetector();
    expect(d.update(60, 10)).toBe(false);
    expect(d.update(60, 10)).toBe(false);
    expect(d.update(60, 10)).toBe(true);
  });
  it('resets when back on the route', () => {
    const d = new OffRouteDetector();
    d.update(60, 10);
    d.update(60, 10);
    d.update(5, 10);
    expect(d.update(60, 10)).toBe(false);
  });
  it('ignores imprecise fixes', () => {
    const d = new OffRouteDetector();
    for (let i = 0; i < 5; i++) expect(d.update(200, 150)).toBe(false);
  });
});
