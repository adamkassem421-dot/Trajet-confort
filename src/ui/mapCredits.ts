import type { StyleSpecification } from 'maplibre-gl';

/**
 * OpenFreeMap's credits, in French, with the same links and rights holders. The vector source only
 * names its TileJSON, whose credit (« Data from OpenStreetMap ») arrives later; a credit set in the
 * style wins over it, so it is written here.
 */
export const OPENFREEMAP_CREDIT =
  '<a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank" rel="noreferrer">© OpenMapTiles</a> Données : <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>';

/** UX-002: the tile credits come in English (« Data from OpenStreetMap »); same links, French words. */
export function frenchCredits(_prev: StyleSpecification | undefined, next: StyleSpecification): StyleSpecification {
  const sources = Object.fromEntries(
    Object.entries(next.sources).map(([id, src]) => {
      const s = src as { attribution?: string; url?: string };
      if (s.attribution) return [id, { ...src, attribution: s.attribution.replace(/Data from/g, 'Données :') }];
      if (s.url && isOpenFreeMap(s.url)) return [id, { ...src, attribution: OPENFREEMAP_CREDIT }];
      return [id, src];
    }),
  );
  return { ...next, sources } as StyleSpecification;
}

/** The host itself, not a substring of the address: « openfreemap.org.example.com » is not OpenFreeMap. */
function isOpenFreeMap(url: string): boolean {
  try {
    const host = new URL(url).hostname;
    return host === 'openfreemap.org' || host.endsWith('.openfreemap.org');
  } catch {
    return false;
  }
}
