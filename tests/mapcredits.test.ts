import { describe, expect, it } from 'vitest';
import type { StyleSpecification } from 'maplibre-gl';
import { frenchCredits, OPENFREEMAP_CREDIT } from '../src/ui/mapCredits';

describe('UX-002: map credits in French', () => {
  it('keeps the links and the owners, translates the words', () => {
    const style = { version: 8, layers: [], sources: { omt: { type: 'vector', attribution: '<a href="https://openfreemap.org">OpenFreeMap</a> &copy; OpenMapTiles Data from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }, x: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } } } } as unknown as StyleSpecification;
    const out = frenchCredits(undefined, style).sources as Record<string, { attribution?: string }>;
    expect(out.omt!.attribution).toBe('<a href="https://openfreemap.org">OpenFreeMap</a> &copy; OpenMapTiles Données : <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>');
    expect(out.x!.attribution).toBeUndefined();
  });
  it('writes the French credit on an OpenFreeMap source that only names its TileJSON', () => {
    const style = { version: 8, layers: [], sources: { openmaptiles: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } } } as unknown as StyleSpecification;
    const out = frenchCredits(undefined, style).sources as Record<string, { attribution?: string }>;
    expect(out.openmaptiles!.attribution).toBe(OPENFREEMAP_CREDIT);
    expect(OPENFREEMAP_CREDIT).toContain('Données :');
    expect(OPENFREEMAP_CREDIT).not.toContain('Data from');
  });
  it('does not trust a look-alike host', () => {
    const style = { version: 8, layers: [], sources: { a: { type: 'vector', url: 'https://openfreemap.org.example.com/planet' }, b: { type: 'vector', url: 'https://example.com/?openfreemap.org' } } } as unknown as StyleSpecification;
    const out = frenchCredits(undefined, style).sources as Record<string, { attribution?: string }>;
    expect(out.a!.attribution).toBeUndefined();
    expect(out.b!.attribution).toBeUndefined();
  });
});
