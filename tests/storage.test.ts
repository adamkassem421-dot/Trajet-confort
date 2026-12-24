import { afterEach, describe, expect, it } from 'vitest';
import { clearAll } from '../src/services/storage';
import { tripId } from '../src/ui/lastTrip';
import type { Place } from '../src/services/geocode';

/** A minimal Web Storage, enough for the site's own keys. */
function fakeStorage(): Storage {
  const m = new Map<string, string>();
  return new Proxy({} as Storage, {
    get: (_t, k: string) =>
      ({ getItem: (x: string) => m.get(x) ?? null, setItem: (x: string, v: string) => void m.set(x, v), removeItem: (x: string) => void m.delete(x), clear: () => m.clear(), length: m.size })[k] ?? m.get(k),
    ownKeys: () => [...m.keys()],
    getOwnPropertyDescriptor: (_t, k: string) => (m.has(k) ? { enumerable: true, configurable: true, value: m.get(k) } : undefined),
  });
}

describe('« Effacer mes données »', () => {
  const g = globalThis as unknown as { localStorage?: Storage; sessionStorage?: Storage };
  afterEach(() => {
    delete g.localStorage;
    delete g.sessionStorage;
  });
  it('also empties this tab’s copies (last trip, guidance step, welcome draft), and only the site’s keys', () => {
    g.localStorage = fakeStorage();
    g.sessionStorage = fakeStorage();
    g.localStorage.setItem('ttc:personal', '{}');
    g.sessionStorage.setItem('ttc:last-trip', '{}');
    g.sessionStorage.setItem('ttc:guidance-resume', '{}');
    g.sessionStorage.setItem('ttc:welcomeDraft', '{}');
    g.sessionStorage.setItem('other-site', 'x');
    clearAll();
    expect(Object.keys(g.localStorage)).toEqual([]);
    expect(Object.keys(g.sessionStorage)).toEqual(['other-site']);
  });
});

describe('a saved guidance step belongs to one trip', () => {
  it('names the trip by its two places, and nothing without both', () => {
    const at = { label: 'Bellecour', detail: '', position: [4.83, 45.76], kind: 'place' } as unknown as Place;
    expect(tripId({ from: at, to: { ...at, label: 'Terreaux' } })).toBe('Bellecour → Terreaux');
    expect(tripId({ from: at, to: null })).toBe('');
    expect(tripId(null)).toBe('');
  });
});
