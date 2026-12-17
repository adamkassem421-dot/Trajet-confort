import type { StyleSpecification } from 'maplibre-gl';

/** UX-002: the tile credits come in English (« Data from OpenStreetMap »); same links, French words. */
export function frenchCredits(_prev: StyleSpecification | undefined, next: StyleSpecification): StyleSpecification {
  const sources = Object.fromEntries(
    Object.entries(next.sources).map(([id, src]) => {
      const a = (src as { attribution?: string }).attribution;
      return [id, a ? { ...src, attribution: a.replace(/Data from/g, 'Données :') } : src];
    }),
  );
  return { ...next, sources } as StyleSpecification;
}
