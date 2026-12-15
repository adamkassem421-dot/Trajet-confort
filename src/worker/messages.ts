import type { LonLat } from '../core/geo';
import type { NetworkFile, WorksFile } from '../core/network';
import type { TripRequest } from '../core/trip';

export type { LocalPlace } from '../core/search';
export type { TripAnswer, TripRequest, TransitView, WalkAnswer, WeatherResult } from '../core/trip';

export type WorkerRequest =
  | { id: number; type: 'init'; networkUrl: string; worksUrl: string }
  | { id: number; type: 'plan'; request: TripRequest }
  | { id: number; type: 'nearest-edge'; point: LonLat }
  | { id: number; type: 'search'; text: string; limit: number };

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
