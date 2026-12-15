/**
 * Physical effort models. Every constant here is cited on the Méthode page.
 *
 * Walking: Minetti A.E. et al. (2002), "Energy cost of walking and running at extreme
 * uphill and downhill slopes", Journal of Applied Physiology 93(3):1039-1046.
 * The polynomial gives the metabolic cost of walking in J·kg⁻¹·m⁻¹ for a gradient i
 * (rise/run, e.g. 0.10 for 10 %), measured between −0.45 and +0.45.
 *
 * Wheelchair: work against gravity plus rolling resistance, F = m·g·(sin θ + c_rr·cos θ).
 * Rolling-resistance coefficients per surface are order-of-magnitude values from
 * wheelchair propulsion studies; they are configuration, not certified values.
 */

export const G = 9.81;

/** Minetti 2002 walking cost (J·kg⁻¹·m⁻¹) for gradient i. Clamped to the measured range. */
export function walkingCost(i: number): number {
  const x = Math.max(-0.45, Math.min(0.45, i));
  return 280.5 * x ** 5 - 58.7 * x ** 4 - 76.8 * x ** 3 + 51.9 * x ** 2 + 19.6 * x + 2.5;
}

export const FLAT_WALKING_COST = walkingCost(0); // 2.5 J·kg⁻¹·m⁻¹

/** Effort of walking `length` metres at gradient i, expressed in flat-equivalent metres. */
export function walkingEffort(length: number, i: number): number {
  return (length * walkingCost(i)) / FLAT_WALKING_COST;
}

export type Surface = 'smooth' | 'medium' | 'rough' | 'unknown';

/** Rolling-resistance coefficient for a manual wheelchair, per surface class. */
export const ROLLING_RESISTANCE: Record<Surface, number> = {
  smooth: 0.012, // asphalt, smooth concrete
  medium: 0.02, // exposed-aggregate concrete, slabs
  rough: 0.04, // cobblestones, gravel, stabilised sand
  unknown: 0.02,
};

/**
 * Share of the downhill force a wheelchair user must hold back by braking, counted as effort.
 * Assumption (documented as such): braking on a descent is tiring but cheaper than climbing.
 */
export const BRAKING_SHARE = 0.5;

/** Work per kilogram (J·kg⁻¹) to roll a manual wheelchair over `length` metres at gradient i. */
export function wheelchairWork(length: number, i: number, surface: Surface): number {
  const theta = Math.atan(i);
  const crr = ROLLING_RESISTANCE[surface];
  const force = G * (Math.sin(theta) + crr * Math.cos(theta)); // N per kg
  const effective = force >= 0 ? force : -force * BRAKING_SHARE;
  return effective * length;
}

/** Work per kg on flat smooth ground, used to express wheelchair effort in flat-equivalent metres. */
export const FLAT_WHEELCHAIR_WORK_PER_M = G * ROLLING_RESISTANCE.smooth;

export interface ProfilePiece {
  /** horizontal length in metres */
  length: number;
  /** gradient in the direction of travel (rise/run) */
  grade: number;
}

export interface DirectionalEffort {
  /** flat-equivalent metres when walking */
  walk: number;
  /** flat-equivalent metres when rolling a manual wheelchair */
  wheel: number;
  /** total climb in metres */
  climb: number;
  /** total descent in metres */
  descent: number;
  /** steepest uphill gradient (≥ 0) */
  maxUp: number;
  /** steepest downhill gradient as a positive number */
  maxDown: number;
}

export function profileEffort(pieces: ProfilePiece[], surface: Surface): DirectionalEffort {
  let walk = 0;
  let wheel = 0;
  let climb = 0;
  let descent = 0;
  let maxUp = 0;
  let maxDown = 0;
  for (const p of pieces) {
    walk += walkingEffort(p.length, p.grade);
    wheel += wheelchairWork(p.length, p.grade, surface) / FLAT_WHEELCHAIR_WORK_PER_M;
    const dz = p.length * p.grade;
    if (dz > 0) climb += dz;
    else descent -= dz;
    if (p.grade > maxUp) maxUp = p.grade;
    if (-p.grade > maxDown) maxDown = -p.grade;
  }
  return { walk, wheel, climb, descent, maxUp, maxDown };
}

/** The same profile travelled in the opposite direction. */
export function reversePieces(pieces: ProfilePiece[]): ProfilePiece[] {
  return pieces.map((p) => ({ length: p.length, grade: -p.grade })).reverse();
}

/**
 * Groups consecutive points into pieces at least `minLength` long so that elevation noise
 * on very short segments does not produce absurd gradients.
 * `points` are [distanceAlongEdge (m), elevation (m)].
 */
export function smoothProfile(points: [number, number][], minLength = 10): ProfilePiece[] {
  const pieces: ProfilePiece[] = [];
  if (points.length < 2) return pieces;
  let startIdx = 0;
  for (let k = 1; k < points.length; k++) {
    const [d0, z0] = points[startIdx]!;
    const [d1, z1] = points[k]!;
    const len = d1 - d0;
    const isLast = k === points.length - 1;
    if (len >= minLength || isLast) {
      if (len > 0) pieces.push({ length: len, grade: (z1 - z0) / len });
      startIdx = k;
    }
  }
  // A short tail merged into the previous piece keeps the minimum length rule.
  if (pieces.length >= 2 && pieces.at(-1)!.length < minLength) {
    const tail = pieces.pop()!;
    const prev = pieces.pop()!;
    const len = prev.length + tail.length;
    pieces.push({ length: len, grade: (prev.length * prev.grade + tail.length * tail.grade) / len });
  }
  return pieces;
}
