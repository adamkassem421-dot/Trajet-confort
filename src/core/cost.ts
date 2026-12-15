/**
 * Edge evaluation: travel time, generalised cost and "à vérifier" flags for one profile,
 * one trip context and the conditions at the planned time.
 *
 * Order of rules (see the Méthode page):
 * 1. Verified conflicts with a hard constraint make the edge unusable.
 * 2. Missing data on a hard constraint keeps the edge usable with a strong penalty and a flag.
 * 3. Preferences add weighted penalties on top of travel time.
 */
import type { Graph } from './graph';
import { EdgeKind, SlopeSource, StairsInfo, SurfaceClass } from './network';
import type { Conditions, Profile, TripContext, Weight } from './profiles';

export const enum Flag {
  None = 0,
  StairsToVerify = 1,
  SlopeToVerify = 2,
  WidthToVerify = 4,
  Works = 8,
  Reported = 16,
  SurfaceToVerify = 32,
}

export interface ActiveWork {
  id: string;
  name: string;
  type: string;
  edges: number[];
}

export interface ActiveReport {
  id: string;
  category: ReportCategory;
  status: 'new' | 'confirmed';
  edge: number;
  /** where it was reported: the edge is found again from here, since edge numbers change when the network is rebuilt */
  at?: [number, number];
}

export type ReportCategory =
  | 'stairs'
  | 'uneven'
  | 'obstacle'
  | 'narrow'
  | 'works'
  | 'lift'
  | 'dark'
  | 'bench';

export interface CostInputs {
  profile: Profile;
  context: TripContext;
  conditions: Conditions;
  works: ActiveWork[];
  reports: ActiveReport[];
}

export interface EdgeEval {
  forbidden: boolean;
  /** seconds */
  time: number;
  /** generalised cost in seconds-equivalent */
  cost: number;
  flags: number;
}

/** Tobler (1993) hiking function, used as a relative walking-speed factor on slopes. */
export function toblerFactor(grade: number): number {
  const v = (g: number) => 6 * Math.exp(-3.5 * Math.abs(g + 0.05));
  return v(0) / v(grade);
}

const W = (w: Weight) => [0, 0.5, 1, 2][w]!;

/** Penalty multipliers for missing data on hard constraints and for hard "avoid" rules. */
export const PENALTY = {
  toVerify: 1.5, // +150 % of travel time
  toVerifyFixed: 60, // + 60 s
  avoidStairs: 2,
  suspectedStairsForbid: 3,
  estimatedSlopeTolerance: 0.02, // IGN altitudes are ±1.5 m: up to +2 points is "to verify", beyond is a conflict
};

export class CostModel {
  private works = new Map<number, ActiveWork>();
  private reports = new Map<number, ActiveReport[]>();
  readonly speed: number; // m/s

  constructor(
    private g: Graph,
    readonly inputs: CostInputs,
  ) {
    for (const w of inputs.works) for (const e of w.edges) this.works.set(e, w);
    for (const r of inputs.reports) {
      const list = this.reports.get(r.edge) ?? [];
      list.push(r);
      this.reports.set(r.edge, list);
    }
    const tiredFactor = inputs.context.tired ? 0.85 : 1;
    this.speed = (inputs.profile.pace * tiredFactor * 1000) / 3600;
  }

  workOn(e: number): ActiveWork | undefined {
    return this.works.get(e);
  }

  reportsOn(e: number): ActiveReport[] {
    return this.reports.get(e) ?? [];
  }

  /** Evaluate edge `e` travelled forward (a→b) or backward. `preferenceScale` 0..1 shrinks soft preferences. */
  evaluate(e: number, fwd: boolean, preferenceScale = 1): EdgeEval {
    const E = this.g.net.edges;
    const { profile, context, conditions } = this.inputs;
    const c = profile.constraints;
    const len = E.length[e]! / 10;
    const climb = (fwd ? E.climbAB[e]! : E.climbBA[e]!) / 10;
    const descent = (fwd ? E.climbBA[e]! : E.climbAB[e]!) / 10;
    const kind = E.kind[e]!;
    const stairs = E.stairs[e]!;
    let flags = Flag.None;
    let forbidden = false;

    // travel time
    const netGrade = len > 0 ? (climb - descent) / len : 0;
    let factor = toblerFactor(netGrade);
    if (stairs === StairsInfo.Verified) factor = Math.max(factor, 2);
    const time = (len / this.speed) * factor;

    let hard = 0; // seconds added by hard-constraint handling
    let soft = 0; // seconds added by preferences

    // ---- 1. stairs
    if (stairs === StairsInfo.Verified) {
      if (c.stairs === 'forbid') forbidden = true;
      else if (c.stairs === 'avoid') hard += time * PENALTY.avoidStairs + 60;
    } else if (stairs === StairsInfo.Suspected) {
      if (c.stairs === 'forbid') {
        hard += time * PENALTY.suspectedStairsForbid + 180;
        flags |= Flag.StairsToVerify;
      } else if (c.stairs === 'avoid') {
        hard += time * PENALTY.toVerify + PENALTY.toVerifyFixed;
        flags |= Flag.StairsToVerify;
      }
    }

    // ---- 2. slope
    if (c.maxSlope !== null && kind !== EdgeKind.Stairs) {
      const limit = c.maxSlope / 100;
      const src = E.slopeSource[e]!;
      const up = (fwd ? E.maxUpAB[e]! : E.maxUpBA[e]!) / 1000;
      const down = (fwd ? E.maxUpBA[e]! : E.maxUpAB[e]!) / 1000;
      // wheelchairs are limited both ways; walkers mostly by climbs
      const relevant = profile.mobility === 'wheelchair' ? Math.max(up, down) : up;
      if (src === SlopeSource.GrandLyonMeasured) {
        const documented = E.slopeDocumented[e]! / 1000;
        const worst = Math.max(documented, relevant);
        if (worst > limit + 0.005) forbidden = true;
      } else if (src === SlopeSource.IgnElevation) {
        if (relevant > limit + PENALTY.estimatedSlopeTolerance) forbidden = true;
        else if (relevant > limit) {
          hard += time * PENALTY.toVerify + PENALTY.toVerifyFixed;
          flags |= Flag.SlopeToVerify;
        }
      } else {
        hard += time * PENALTY.toVerify + PENALTY.toVerifyFixed;
        flags |= Flag.SlopeToVerify;
      }
    }

    // ---- 3. sidewalk width
    if (c.minSidewalk !== null) {
      const min = c.minSidewalk * 10;
      const widest = E.sidewalkMax[e]!;
      const speedLimit = E.speed[e]!;
      if (widest > 0) {
        // shared spaces (≤ 20 km/h) can be used without a sidewalk
        if (widest < min && !(speedLimit > 0 && speedLimit <= 20)) forbidden = true;
      } else if (kind !== EdgeKind.Virtual) {
        hard += time * PENALTY.toVerify * 0.5 + PENALTY.toVerifyFixed * 0.5;
        flags |= Flag.WidthToVerify;
      }
    }

    // ---- 4. surface
    const surface = E.surface[e]!;
    if (c.avoidRough) {
      if (surface === SurfaceClass.Rough) hard += time * (profile.mobility === 'wheelchair' ? 2 : 1);
      else if (surface === SurfaceClass.Unknown && kind !== EdgeKind.Virtual) {
        hard += time * 0.15;
        flags |= Flag.SurfaceToVerify;
      }
    }

    // ---- 5. works and reports
    const work = this.works.get(e);
    if (work) {
      flags |= Flag.Works;
      const blocking = work.type.startsWith('Circulation interdite');
      const sensitive = c.stairs === 'forbid' || c.minSidewalk !== null;
      hard += time * (sensitive ? (blocking ? 3 : 1.5) : blocking ? 0.6 : 0.2) + (sensitive ? 90 : 20);
    }
    for (const r of this.reports.get(e) ?? []) {
      flags |= Flag.Reported;
      const weight = r.status === 'confirmed' ? 1 : 0.4;
      const relevantToProfile =
        (r.category === 'stairs' && c.stairs !== 'allow') ||
        ((r.category === 'narrow' || r.category === 'obstacle') && c.minSidewalk !== null) ||
        (r.category === 'uneven' && c.avoidRough) ||
        r.category === 'works';
      if (r.category === 'stairs' && c.stairs === 'forbid' && r.status === 'confirmed') forbidden = true;
      hard += weight * (relevantToProfile ? time * 1.5 + 60 : time * 0.1);
    }

    if (forbidden) return { forbidden, time, cost: Infinity, flags };

    // ---- 6. preferences
    const crit = profile.criteria;
    const effortWeight = W(crit.effort) * (context.tired ? 2 : 1);
    if (effortWeight > 0 && len > 0) {
      const effort = (profile.mobility === 'wheelchair' ? (fwd ? E.wheelAB[e]! : E.wheelBA[e]!) : fwd ? E.walkAB[e]! : E.walkBA[e]!) / 10;
      const extra = Math.max(0, effort - len); // flat-equivalent metres above the flat walk
      soft += (extra / this.speed) * effortWeight;
    }
    if (crit.accessibility > 0 && profile.extras.preferAccessPlan && E.accessPlan[e] === 1) soft -= time * 0.1;

    const safetyWeight = W(crit.safety);
    if (safetyWeight > 0) {
      const traffic = E.traffic[e]!;
      if (!conditions.night) {
        if (traffic === 3) soft += time * 0.4 * safetyWeight;
        else if (traffic === 2) soft += time * 0.12 * safetyWeight;
      } else {
        const lit = E.lit[e]!;
        if (lit === 2) soft += time * 0.8 * safetyWeight;
        else if (lit === 0) soft += time * 0.25 * safetyWeight;
        if (context.livelyStreets && traffic <= 0) soft += time * 0.3 * safetyWeight;
      }
    }
    if (context.livelyStreets && !conditions.night) {
      const traffic = E.traffic[e]!;
      if (traffic <= 0) soft += time * 0.15;
    }

    const envWeight = W(crit.environment);
    if (envWeight > 0 && !conditions.night) {
      const t = conditions.weather?.apparentTemperature ?? null;
      const hot = t !== null && t >= 25;
      const shadeFactor = hot ? 0.6 : 0.15;
      soft += time * (1 - E.shade[e]! / 100) * shadeFactor * envWeight;
      if (hot && E.heat[e]! === 3) soft += time * 0.25 * envWeight;
      const wet = (conditions.weather?.precipitation ?? 0) > 0.2;
      if (wet && surface === SurfaceClass.Rough) soft += time * 0.4 * envWeight;
      if (wet && stairs !== StairsInfo.None) soft += time * 0.3 * envWeight;
    }

    if (profile.extras.benches || context.needBreaks) {
      if (E.benches[e]! > 0) soft -= Math.min(time * 0.2, 20);
      else if (len > 120) soft += time * 0.15;
    }

    // time weight: a strong time priority shrinks every preference
    const timeScale = [1.6, 1.2, 1, 0.6][crit.time]!;
    soft = Math.max(soft * timeScale * preferenceScale, -time * 0.5);
    const cost = Math.max(time * 0.3, time + hard + soft);
    return { forbidden, time, cost, flags };
  }
}
