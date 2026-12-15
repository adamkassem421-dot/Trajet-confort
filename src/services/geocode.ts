/** Address search with the IGN Géoplateforme completion service (free, no key, CORS enabled). */
import type { LonLat } from '../core/geo';

export interface Place {
  label: string;
  detail: string;
  position: LonLat;
  kind: 'address' | 'street' | 'place' | 'my-position';
}

const ENDPOINT = 'https://data.geopf.fr/geocodage/completion';

export async function searchPlaces(text: string, bbox: [number, number, number, number], signal?: AbortSignal): Promise<Place[]> {
  const q = text.trim();
  if (q.length < 3 || q.length > 180) return [];
  const params = new URLSearchParams({
    text: q,
    type: 'StreetAddress,PositionOfInterest',
    maximumResponses: '10',
    // a point near the centre of the area ranks local results first
    lonlat: `${(bbox[0] + bbox[2]) / 2},${(bbox[1] + bbox[3]) / 2}`,
  });
  // a weak connection must not hold the form: after 4 s the offline search takes over
  const timeout = AbortSignal.timeout(4000);
  const res = await fetch(`${ENDPOINT}?${params}`, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
  if (!res.ok) throw new Error(`Recherche d’adresse indisponible (${res.status})`);
  const data = (await res.json()) as { results?: { x: number; y: number; fulltext: string; kind?: string; city?: string; zipcode?: string; street?: string; poiType?: string[] }[] };
  return (data.results ?? [])
    .filter((r) => r.x >= bbox[0] && r.x <= bbox[2] && r.y >= bbox[1] && r.y <= bbox[3])
    .slice(0, 6)
    .map((r) => ({
      label: r.fulltext.split(',')[0] ?? r.fulltext,
      detail: [r.zipcode, r.city].filter(Boolean).join(' '),
      position: [r.x, r.y] as LonLat,
      kind: r.kind === 'housenumber' ? 'address' : r.kind === 'street' ? 'street' : 'place',
    }));
}
