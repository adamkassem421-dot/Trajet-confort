/** Address search with the IGN Géoplateforme completion service (free, no key, CORS enabled). */
import type { LonLat } from '../core/geo';

export interface Place {
  label: string;
  detail: string;
  position: LonLat;
  kind: 'address' | 'street' | 'place' | 'my-position';
  /** outside the area the walking network covers: it can be chosen, but no route can be computed */
  outside?: boolean;
}

export function insideArea(p: LonLat, bbox: [number, number, number, number]): boolean {
  return p[0] >= bbox[0] && p[0] <= bbox[2] && p[1] >= bbox[1] && p[1] <= bbox[3];
}

const POI_TYPES: Record<string, string> = {
  'arrêt de bus': 'Arrêt de bus',
  'station de métro': 'Station de métro',
  'gare': 'Gare',
  'parc': 'Parc',
  'musée': 'Musée',
  'église': 'Église',
  'hôpital': 'Hôpital',
  'mairie': 'Mairie',
};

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
  const seen = new Set<string>();
  const out: Place[] = [];
  for (const r of data.results ?? []) {
    const label = r.fulltext.split(',')[0] ?? r.fulltext;
    const type = (r.poiType ?? []).map((t) => POI_TYPES[t.toLowerCase()] ?? '').find(Boolean);
    // enough context to tell two similar places apart: kind of place, street, postcode and town
    const street = r.street && !label.includes(r.street) ? r.street : '';
    const detail = [type, street, [r.zipcode, r.city].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    const key = `${label.toLowerCase()}|${detail.toLowerCase()}`;
    if (seen.has(key)) continue;
    // the same name a few metres apart is one place
    if (out.some((o) => o.label.toLowerCase() === label.toLowerCase() && Math.abs(o.position[0] - r.x) < 0.0015 && Math.abs(o.position[1] - r.y) < 0.0011)) continue;
    seen.add(key);
    const position: LonLat = [r.x, r.y];
    out.push({
      label,
      detail,
      position,
      kind: r.kind === 'housenumber' ? 'address' : r.kind === 'street' ? 'street' : 'place',
      outside: !insideArea(position, bbox),
    });
  }
  // places inside the covered area first
  return out.sort((a, b) => Number(a.outside ?? false) - Number(b.outside ?? false)).slice(0, 6);
}
