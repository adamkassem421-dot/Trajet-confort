import { describe, expect, it } from 'vitest';
import type { StyleSpecification } from 'maplibre-gl';
import { frenchCredits } from '../src/ui/mapCredits';

describe('UX-002: map credits in French', () => {
  it('keeps the links and the owners, translates the words', () => {
    const style = { version: 8, layers: [], sources: { omt: { type: 'vector', attribution: '<a href="https://openfreemap.org">OpenFreeMap</a> &copy; OpenMapTiles Data from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }, x: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } } } } as unknown as StyleSpecification;
    const out = frenchCredits(undefined, style).sources as Record<string, { attribution?: string }>;
    expect(out.omt!.attribution).toBe('<a href="https://openfreemap.org">OpenFreeMap</a> &copy; OpenMapTiles Données : <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>');
    expect(out.x!.attribution).toBeUndefined();
  });
});
