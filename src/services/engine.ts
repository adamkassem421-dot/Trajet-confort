/** Promise-based client for the routing worker. */
import type { LonLat } from '../core/geo';
import type { InitAnswer, RouteAnswer, RouteQuery, TransitView, WorkerRequest, WorkerResponse } from '../worker/messages';

type Pending = { resolve: (v: unknown) => void; reject: (e: Error) => void };
type Distribute<T> = T extends unknown ? Omit<T, 'id'> : never;

class Engine {
  private worker: Worker | null = null;
  private seq = 0;
  private pending = new Map<number, Pending>();
  private ready: Promise<InitAnswer> | null = null;

  private send<T>(msg: Distribute<WorkerRequest>): Promise<T> {
    if (!this.worker) {
      this.worker = new Worker(new URL('../worker/router.worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (ev: MessageEvent<WorkerResponse>) => {
        const p = this.pending.get(ev.data.id);
        if (!p) return;
        this.pending.delete(ev.data.id);
        if (ev.data.ok) p.resolve(ev.data.result);
        else p.reject(new Error(ev.data.error));
      };
      // a worker that fails to load must not leave the interface waiting forever
      const fail = () => {
        for (const p of this.pending.values()) p.reject(new Error('le moteur de calcul n’a pas pu démarrer'));
        this.pending.clear();
        this.worker?.terminate();
        this.worker = null;
      };
      this.worker.onerror = fail;
      this.worker.onmessageerror = fail;
    }
    const id = ++this.seq;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
      this.worker!.postMessage({ ...msg, id });
    });
  }

  init(area = 'lyon-villeurbanne'): Promise<InitAnswer> {
    if (!this.ready) {
      const base = `${import.meta.env.BASE_URL}data/${area}/`;
      this.ready = this.send<InitAnswer>({ type: 'init', networkUrl: `${base}network.json`, worksUrl: `${base}works.json` });
      this.ready.catch(() => (this.ready = null));
    }
    return this.ready;
  }

  async route(query: RouteQuery): Promise<RouteAnswer> {
    await this.init();
    return this.send<RouteAnswer>({ type: 'route', query });
  }

  async transit(query: RouteQuery): Promise<TransitView | null> {
    await this.init();
    return this.send<TransitView | null>({ type: 'transit', query });
  }

  async nearestEdge(point: LonLat): Promise<number> {
    await this.init();
    return this.send<number>({ type: 'nearest-edge', point });
  }
}

export const engine = new Engine();
