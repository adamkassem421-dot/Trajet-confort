import type { ActiveReport } from '../core/cost';
import type { LonLat } from '../core/geo';
import type { NetworkFile, WorksFile } from '../core/network';
import type { Profile, TripContext, WeatherAtTime } from '../core/profiles';
import type { RouteSummary } from '../core/summary';
import type { TransitOption } from '../core/transit';

export interface RouteQuery {
  from: LonLat;
  to: LonLat;
  profile: Profile;
  context: TripContext;
  when: string; // ISO instant the walk starts
  night: boolean;
  weather: WeatherAtTime | null;
  reports: ActiveReport[];
}

export interface TransitView {
  option: TransitOption;
  walkTo: LonLat[];
  walkFrom: LonLat[];
}

export type RouteAnswer =
  | { ok: true; routes: RouteSummary[]; reasons: string[][]; referenceTime: number; snapFrom: number; snapTo: number; activeWorks: number }
  | { ok: false; reason: string; message: string; transit: TransitView | null };

export type WorkerRequest =
  | { id: number; type: 'init'; networkUrl: string; worksUrl: string }
  | { id: number; type: 'route'; query: RouteQuery }
  | { id: number; type: 'nearest-edge'; point: LonLat }
  | { id: number; type: 'transit'; query: RouteQuery };

export interface InitAnswer {
  area: NetworkFile['area'];
  sources: NetworkFile['sources'];
  builtAt: string;
  worksBuiltAt: string;
  pois: NetworkFile['pois'];
  works: WorksFile['works'];
  edges: number;
}

export type WorkerResponse = { id: number; ok: true; result: unknown } | { id: number; ok: false; error: string };
