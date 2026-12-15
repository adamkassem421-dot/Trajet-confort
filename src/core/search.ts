/**
 * Offline place search over the network itself: street names and public transport stops.
 * Used when the address service cannot be reached (no connection, service down).
 */
import type { LonLat } from './geo';
import type { Graph } from './graph';

export interface LocalPlace {
  label: string;
  context: string;
  position: LonLat;
}

interface Entry extends LocalPlace {
  key: string;
}

export function normalise(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’'\-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export class PlaceIndex {
  private entries: Entry[] = [];

  constructor(g: Graph) {
    const { names, edges, pois } = g.net;
    // each street: the middle of its longest segment
    const longest = new Map<number, number>();
    for (let e = 0; e < edges.name.length; e++) {
      const n = edges.name[e]!;
      if (n < 0 || !names[n]) continue;
      const cur = longest.get(n);
      if (cur === undefined || edges.length[e]! > edges.length[cur]!) longest.set(n, e);
    }
    for (const [n, e] of longest) {
      const geom = g.edgeGeometry(e);
      const mid = geom[Math.floor(geom.length / 2)]!;
      this.entries.push({ label: names[n]!, context: 'Rue', position: mid, key: normalise(names[n]!) });
    }
    const seen = new Set<string>();
    for (const s of pois.stops) {
      const key = normalise(s.name);
      if (seen.has(key)) continue;
      seen.add(key);
      this.entries.push({ label: s.name, context: `Arrêt TCL${s.lines.length ? ` (${s.lines.slice(0, 4).join(', ')})` : ''}`, position: [s.lon, s.lat], key });
    }
  }

  search(text: string, limit = 6): LocalPlace[] {
    const q = normalise(text);
    if (q.length < 3) return [];
    const words = q.split(' ');
    const scored: { e: Entry; score: number }[] = [];
    for (const e of this.entries) {
      if (!words.every((w) => e.key.includes(w))) continue;
      // whole text at the start of a word ranks first, then shorter names
      const at = e.key.indexOf(q);
      const score = (at === 0 ? 0 : at > 0 && e.key[at - 1] === ' ' ? 1 : 2) * 1000 + e.key.length;
      scored.push({ e, score });
    }
    scored.sort((a, b) => a.score - b.score);
    return scored.slice(0, limit).map(({ e }) => ({ label: e.label, context: e.context, position: e.position }));
  }
}
