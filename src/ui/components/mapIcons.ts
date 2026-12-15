/**
 * Map pictograms, drawn once on a canvas and handed to MapLibre as images.
 * Each one is a round plate with a white glyph and a white ring, so it stays readable
 * on every base map (cream, colour, night, aerial photos, high contrast).
 * Shape and glyph carry the meaning; colour only helps.
 */

export type PoiKind = 'bench' | 'toilet' | 'fountain' | 'metro' | 'tram' | 'funicular' | 'bus' | 'lift' | 'heritage' | 'works';

export const POI_LABELS: Record<PoiKind, { title: string; detail: string }> = {
  bench: { title: 'Banc', detail: 'Banc public recensé par la Métropole de Lyon.' },
  toilet: { title: 'Toilettes publiques', detail: 'Horaires et accessibilité non garantis : à vérifier sur place.' },
  fountain: {
    title: 'Point d’eau potable',
    detail: 'Borne fontaine d’eau potable gérée par Eau du Grand Lyon. Son fonctionnement n’est pas garanti (gel, entretien).',
  },
  metro: { title: 'Station de métro', detail: 'Réseau TCL. L’état des ascenseurs n’est pas connu en temps réel.' },
  tram: { title: 'Arrêt de tramway', detail: 'Réseau TCL.' },
  funicular: { title: 'Funiculaire', detail: 'Réseau TCL.' },
  bus: { title: 'Arrêt de bus', detail: 'Réseau TCL.' },
  lift: { title: 'Ascenseur', detail: 'Ascenseur de station recensé par le SYTRAL. Une panne reste possible.' },
  heritage: { title: 'Lieu de patrimoine', detail: 'Source : ONLYLYON Tourisme (Apidae).' },
  works: { title: 'Chantier', detail: 'Chantier déclaré à la Métropole de Lyon.' },
};

/** Lines A, B, C, D are metro; F1 and F2 the funiculars; T1… the tramways; the rest buses. */
export function stopKind(lines: string[]): PoiKind {
  if (lines.some((l) => /^[ABCD]$/.test(l))) return 'metro';
  if (lines.some((l) => /^F\d$/.test(l))) return 'funicular';
  if (lines.some((l) => /^T\d+$/.test(l))) return 'tram';
  return 'bus';
}

interface Glyph {
  plate: string;
  /** square plates for transport, round for amenities: the shape alone tells the families apart */
  square?: boolean;
  /** stroked paths in a 24 × 24 box */
  stroke?: string[];
  /** filled paths in a 24 × 24 box */
  fill?: string[];
  /** a letter instead of a drawing */
  letter?: string;
}

const GLYPHS: Record<PoiKind, Glyph> = {
  bench: { plate: '#176443', stroke: ['M5 10h14', 'M5 14h14', 'M7 14v4', 'M17 14v4', 'M7 10V8', 'M17 10V8'] },
  toilet: { plate: '#3B4A6B', fill: ['M8 5.2a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2Z', 'M16 5.2a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2Z'], stroke: ['M8 10v8', 'M6 11h4', 'M16 10l-2.4 5h4.8L16 10Z', 'M16 15v3'] },
  fountain: { plate: '#1D6A93', fill: ['M12 4.5c2.6 3.6 4.6 6.4 4.6 9a4.6 4.6 0 0 1-9.2 0c0-2.6 2-5.4 4.6-9Z'] },
  metro: { plate: '#232923', square: true, letter: 'M' },
  tram: { plate: '#232923', square: true, letter: 'T' },
  funicular: { plate: '#232923', square: true, letter: 'F' },
  bus: { plate: '#4F574D', square: true, stroke: ['M7 6h10a1 1 0 0 1 1 1v9H6V7a1 1 0 0 1 1-1Z', 'M6 12h12', 'M8 16v2', 'M16 16v2'] },
  lift: { plate: '#232923', square: true, stroke: ['M6 5h12v14H6Z'], fill: ['M9 10.5 12 7.5l3 3Z', 'M9 13.5l3 3 3-3Z'] },
  heritage: { plate: '#7A4A23', stroke: ['M5 19h14', 'M6 10h12', 'M12 5 18 9H6l6-4Z', 'M8 10v7', 'M12 10v7', 'M16 10v7'] },
  works: { plate: '#8A5A00', stroke: ['M12 5 20 19H4L12 5Z'], fill: ['M11.1 10h1.8l-.3 5h-1.2Z', 'M12 16.2a.9.9 0 1 1 0 1.8.9.9 0 0 1 0-1.8Z'] },
};

const SIZE = 30; // css pixels
const RATIO = 2;

function draw(g: Glyph): ImageData {
  const px = SIZE * RATIO;
  const canvas = document.createElement('canvas');
  canvas.width = px;
  canvas.height = px;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(RATIO, RATIO);
  const c = SIZE / 2;
  const r = SIZE / 2 - 1.5;
  ctx.beginPath();
  if (g.square) ctx.roundRect(1.5, 1.5, SIZE - 3, SIZE - 3, 7);
  else ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.fillStyle = g.plate;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.save();
  // glyph box: 24 units drawn in 18 css pixels, centred
  const k = 18 / 24;
  ctx.translate(c - 12 * k, c - 12 * k);
  ctx.scale(k, k);
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = 2.1;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const d of g.stroke ?? []) ctx.stroke(new Path2D(d));
  for (const d of g.fill ?? []) ctx.fill(new Path2D(d));
  if (g.letter) {
    ctx.font = '800 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(g.letter, 12, 13);
  }
  ctx.restore();
  return ctx.getImageData(0, 0, px, px);
}

let cache: Record<string, ImageData> | null = null;

/** `poi-<kind>` → image, at pixel ratio 2. */
export function MAP_ICONS(): Record<string, ImageData> {
  if (cache) return cache;
  cache = {};
  for (const [kind, g] of Object.entries(GLYPHS)) cache[`poi-${kind}`] = draw(g);
  return cache;
}
