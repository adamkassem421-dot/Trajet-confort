import { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import { frenchCredits } from '../mapCredits';
import type { GeoJSONSource, Map as MlMap, StyleSpecification } from 'maplibre-gl';
import type { LonLat } from '../../core/geo';
import type { NetworkFile } from '../../core/network';
import { resolveColour, type LinePattern } from './RouteSwatch';
import type { MapStyleId } from '../store';
import { BASEMAPS } from './basemaps';
import { MAP_ICONS, POI_LABELS, stopKind, type PoiKind } from './mapIcons';
// MapLibre 6 resolves its worker at run time, which the bundler cannot see: hand it the URL.
// (the package does not export this file, hence the path through node_modules)
import workerUrl from '../../../node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs?url';

maplibregl.setWorkerUrl(workerUrl);

export interface MapLine {
  coordinates: LonLat[];
  colour: string;
  selected: boolean;
  /** drawn solid when not given */
  pattern?: LinePattern;
}

export interface MapMarker {
  at: LonLat;
  kind: 'from' | 'to' | 'warn' | 'me' | 'pick' | 'report' | 'here' | 'stop';
  label: string;
}

type Pois = Pick<NetworkFile['pois'], 'benches' | 'toilets' | 'fountains'> & Partial<Pick<NetworkFile['pois'], 'stops' | 'heritage'>>;

interface Props {
  label: string;
  lines?: MapLine[];
  markers?: MapMarker[];
  /** works outlines, flat micro-degree rings */
  works?: number[][];
  /** points of interest shown when zoomed in */
  pois?: Pois;
  /** fit the view on these points when they change */
  fit?: LonLat[];
  onPick?: (at: LonLat) => void;
  pickHint?: string;
  centre?: LonLat;
  /** base map; "auto" follows the light or dark theme */
  basemap?: MapStyleId | 'auto';
  onBasemap?: (id: MapStyleId) => void;
  /** a small map without the base map menu or POI filters */
  preview?: boolean;
}

const LYON: LonLat = [4.8357, 45.764];
/** On the night map and on aerial photos, routes take their light, night colours whatever the theme. */
const ON_DARK: Record<string, string> = { 'var(--route-best)': '#6f9bff', 'var(--route-fast)': '#9aa6b8', 'var(--route-alt)': '#9aa6b8' };
const EMPTY: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };
const PATTERNS: LinePattern[] = ['dot', 'dash', 'solid'];
const DASHES: Record<LinePattern, number[] | undefined> = { solid: undefined, dash: [2, 1.6], dot: [0.1, 1.9] };


/** IGN orthophotos (Géoplateforme, Licence Ouverte 2.0): no key, CORS open, tiles in Web Mercator. */
const AERIAL: StyleSpecification = {
  version: 8,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: {
    ortho: {
      type: 'raster',
      tiles: [
        'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM&FORMAT=image/jpeg&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}',
      ],
      tileSize: 256,
      maxzoom: 19,
      attribution: '© IGN Géoplateforme (orthophotographies)',
    },
  },
  layers: [{ id: 'ortho', type: 'raster', source: 'ortho' }],
};

const STYLE_URL: Record<Exclude<MapStyleId, 'aerien'>, string> = {
  standard: 'https://tiles.openfreemap.org/styles/positron',
  couleur: 'https://tiles.openfreemap.org/styles/liberty',
  nuit: 'https://tiles.openfreemap.org/styles/dark',
  contraste: 'https://tiles.openfreemap.org/styles/positron',
};

/** The standard base map, tuned to the site: warm cream ground, sage parks, white streets. */
const PAINT_STANDARD: [string, string, string][] = [
  ['background', 'background-color', '#f6f1e6'],
  ['landuse_residential', 'fill-color', '#f1ebdf'],
  ['park', 'fill-color', '#dcebd2'],
  ['landcover_wood', 'fill-color', '#cfe2c4'],
  ['water', 'fill-color', '#bcd9de'],
  ['waterway', 'line-color', '#a9cbd1'],
  ['building', 'fill-color', '#ebe3d4'],
  ['building', 'fill-outline-color', '#ddd3c1'],
  ['road_area_pier', 'fill-color', '#f6f1e6'],
  ['road_pier', 'line-color', '#f6f1e6'],
  ['highway_path', 'line-color', '#ffffff'],
  ['highway_minor', 'line-color', '#ffffff'],
  ['highway_major_casing', 'line-color', '#dcd3c2'],
  ['highway-name-path', 'text-color', '#5a5f55'],
  ['highway-name-minor', 'text-color', '#5a5f55'],
  ['highway-name-major', 'text-color', '#3f453d'],
  ['water_name_point_label', 'text-color', '#2f5f66'],
  ['water_name_line_label', 'text-color', '#2f5f66'],
  ['label_other', 'text-color', '#3a4038'],
  ['label_village', 'text-color', '#232923'],
  ['label_town', 'text-color', '#232923'],
  ['label_city', 'text-color', '#232923'],
];

/** High contrast: white ground, black streets outlined, strong water and parks, dark labels. */
const PAINT_CONTRAST: [string, string, string][] = [
  ['background', 'background-color', '#ffffff'],
  ['landuse_residential', 'fill-color', '#ffffff'],
  ['park', 'fill-color', '#b9dca8'],
  ['landcover_wood', 'fill-color', '#a6d090'],
  ['water', 'fill-color', '#7fb6e0'],
  ['building', 'fill-color', '#d9d9d9'],
  ['building', 'fill-outline-color', '#8a8a8a'],
  ['highway_path', 'line-color', '#3a3a3a'],
  ['highway_minor', 'line-color', '#6b6b6b'],
  ['highway_major_casing', 'line-color', '#000000'],
  ['highway-name-path', 'text-color', '#000000'],
  ['highway-name-minor', 'text-color', '#000000'],
  ['highway-name-major', 'text-color', '#000000'],
  ['label_other', 'text-color', '#000000'],
  ['label_city', 'text-color', '#000000'],
];

function paint(m: MlMap, list: [string, string, string][]) {
  for (const [layer, prop, value] of list) {
    if (!m.getLayer(layer)) continue;
    try {
      m.setPaintProperty(layer, prop as Parameters<MlMap['setPaintProperty']>[1], value);
    } catch {
      /* a property this layer does not take: keep the style's own */
    }
  }
}

function styleFor(id: MapStyleId): string | StyleSpecification {
  return id === 'aerien' ? AERIAL : STYLE_URL[id];
}

function ring(flat: number[]): LonLat[] {
  const r: LonLat[] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) r.push([flat[i]! / 1e6, flat[i + 1]! / 1e6]);
  if (r.length && (r[0]![0] !== r.at(-1)![0] || r[0]![1] !== r.at(-1)![1])) r.push(r[0]!);
  return r;
}

function points(flat: number[], kind: PoiKind, name = ''): GeoJSON.Feature[] {
  const out: GeoJSON.Feature[] = [];
  for (let i = 0; i + 1 < flat.length; i += 2)
    out.push({ type: 'Feature', properties: { kind, name, rank: RANK[kind] }, geometry: { type: 'Point', coordinates: [flat[i]! / 1e6, flat[i + 1]! / 1e6] } });
  return out;
}

/** Lower is drawn first when symbols compete for space: what people look for most wins. */
const RANK: Record<PoiKind, number> = { toilet: 1, fountain: 2, metro: 3, tram: 4, funicular: 4, lift: 3, bus: 6, heritage: 5, bench: 7, works: 0 };

export type PoiFilter = 'rest' | 'water' | 'transit' | 'heritage';
const FILTER_KINDS: Record<PoiFilter, PoiKind[]> = {
  rest: ['bench', 'toilet'],
  water: ['fountain'],
  transit: ['metro', 'tram', 'funicular', 'bus', 'lift'],
  heritage: ['heritage'],
};
const FILTER_LABELS: Record<PoiFilter, string> = { rest: 'Pauses', water: 'Eau potable', transit: 'Transports', heritage: 'Patrimoine' };

function fitTo(m: MlMap, pts: LonLat[], duration: number) {
  const box = m.getContainer();
  if (box.clientWidth < 50 || box.clientHeight < 50) return; // hidden (phone list view)
  const b = new maplibregl.LngLatBounds(pts[0], pts[0]);
  pts.forEach((p) => b.extend(p));
  const pad = Math.min(56, box.clientWidth / 8, box.clientHeight / 8);
  const phone = box.clientWidth < 600;
  const bottom = phone ? Math.min(120, box.clientHeight / 4) : pad;
  const top = phone ? Math.min(84, box.clientHeight / 5) : Math.max(pad, 72);
  m.fitBounds(b, { padding: { top, left: pad, right: pad, bottom }, maxZoom: 17, duration });
}

function themeIsDark() {
  return document.documentElement.dataset.theme === 'dark';
}

/**
 * The map is a visual complement: everything it shows is also given as text in the
 * panel next to it, so screen reader users lose nothing by skipping it.
 */
export { BASEMAPS };

export function MapView({ label, lines = [], markers = [], works = [], pois, fit, onPick, pickHint, centre, basemap = 'auto', onBasemap, preview }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const [ready, setReady] = useState(0); // increases each time the style (re)loads
  const [failed, setFailed] = useState(false);
  const [dark, setDark] = useState(themeIsDark);
  const [menu, setMenu] = useState(false);
  const [filters, setFilters] = useState<PoiFilter[]>(['rest', 'water', 'transit', 'heritage']);
  const [picked, setPicked] = useState<{ title: string; detail: string } | null>(null);
  const markerRefs = useRef<maplibregl.Marker[]>([]);
  const pickRef = useRef(onPick);
  pickRef.current = onPick;
  const fitRef = useRef(fit);
  fitRef.current = fit;
  const styleId: MapStyleId = basemap === 'auto' ? (dark ? 'nuit' : 'standard') : basemap;
  const styleRef = useRef(styleId);

  useEffect(() => {
    const on = () => setDark(themeIsDark());
    window.addEventListener('ttc-theme', on);
    return () => window.removeEventListener('ttc-theme', on);
  }, []);

  useEffect(() => {
    if (!box.current) return;
    let m: MlMap;
    try {
      m = new maplibregl.Map({
        container: box.current,
        // the style is set just after, through frenchCredits
        center: centre ?? LYON,
        zoom: 13,
        // the credits sit under the zoom buttons: at the bottom, the phone map sheet covers them
        attributionControl: false,
        locale: { 'NavigationControl.ZoomIn': 'Zoomer', 'NavigationControl.ZoomOut': 'Dézoomer', 'NavigationControl.ResetBearing': 'Remettre le nord en haut', 'AttributionControl.ToggleAttribution': 'Afficher ou masquer les sources de la carte', 'AttributionControl.MapFeedback': 'Signaler une erreur de carte' },
      });
    } catch {
      setFailed(true);
      return;
    }
    map.current = m;
    m.setStyle(styleFor(styleId), { diff: false, transformStyle: frenchCredits });
    // on a phone the credits start folded: MapLibre unfolds them once the sources say who they are
    // (folded once only: a person who opens them keeps them open)
    let folded = false;
    const collapseCredits = () => {
      const credits = box.current?.querySelector('.maplibregl-ctrl-attrib');
      if (folded || !credits?.classList.contains('maplibregl-compact-show')) return;
      if (box.current!.clientWidth < 600 || box.current!.clientHeight < 420) credits.classList.remove('maplibregl-compact-show');
      folded = true;
    };
    m.on('styledata', collapseCredits);
    m.on('sourcedata', collapseCredits);
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    m.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: 'Réseau piéton : IGN BD TOPO, Métropole de Lyon' }), 'bottom-left');
    collapseCredits();
    m.on('error', (e) => {
      if (String(e.error?.message ?? '').includes('WebGL')) setFailed(true);
    });
    // every base map change replaces the style: our layers are put back each time
    m.on('style.load', () => {
      installLayers(m, styleRef.current);
      setReady((r) => r + 1);
    });
    m.on('click', (e) => {
      // a generous hit area: a small pictogram is still easy to tap
      const r = 14;
      const hits = m.getLayer('pois')
        ? m.queryRenderedFeatures(
            [
              [e.point.x - r, e.point.y - r],
              [e.point.x + r, e.point.y + r],
            ],
            { layers: ['pois'] },
          )
        : [];
      const f = hits[0];
      if (f) {
        const kind = f.properties?.kind as PoiKind;
        setPicked({ title: String(f.properties?.name || POI_LABELS[kind].title), detail: POI_LABELS[kind].detail });
        return;
      }
      setPicked(null);
      pickRef.current?.([e.lngLat.lng, e.lngLat.lat]);
    });
    const resize = new ResizeObserver(() => {
      m.resize();
      const f = fitRef.current;
      if (f && f.length > 1) fitTo(m, f, 0);
    });
    resize.observe(box.current);
    return () => {
      resize.disconnect();
      m.remove();
      map.current = null;
      setReady(0);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // base map change: the camera, the routes, the markers and the GPS position stay as they are
  useEffect(() => {
    const m = map.current;
    if (!m || styleRef.current === styleId) return;
    styleRef.current = styleId;
    m.setStyle(styleFor(styleId), { diff: false, transformStyle: frenchCredits });
  }, [styleId]);

  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    const features: GeoJSON.Feature[] = lines.map((l, i) => ({
      type: 'Feature',
      properties: { colour: (styleId === 'nuit' || styleId === 'aerien') && ON_DARK[l.colour] ? ON_DARK[l.colour] : resolveColour(l.colour), selected: l.selected, pattern: l.pattern ?? 'solid', order: l.selected ? 100 : i },
      geometry: { type: 'LineString', coordinates: l.coordinates },
    }));
    (m.getSource('routes') as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features });
  }, [lines, ready, dark, styleId]);

  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    const polys = works.filter((w) => w.length >= 6).map((w) => ring(w));
    (m.getSource('works') as GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features: polys.map((r) => ({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [r] } })),
    });
  }, [works, ready]);

  useEffect(() => {
    const m = map.current;
    if (!m || !ready || !pois) return;
    const kinds = new Set(filters.flatMap((f) => FILTER_KINDS[f]));
    const all: GeoJSON.Feature[] = [
      ...points(pois.benches, 'bench'),
      ...points(pois.toilets, 'toilet'),
      ...points(pois.fountains, 'fountain'),
      ...(pois.stops ?? []).flatMap((s) => {
        const kind = stopKind(s.lines);
        const f: GeoJSON.Feature[] = [{ type: 'Feature', properties: { kind, name: `${s.name} (${s.lines.slice(0, 4).join(', ')})`, rank: RANK[kind] }, geometry: { type: 'Point', coordinates: [s.lon, s.lat] } }];
        if (s.lift) f.push({ type: 'Feature', properties: { kind: 'lift', name: `Ascenseur, ${s.name}`, rank: RANK.lift }, geometry: { type: 'Point', coordinates: [s.lon + 0.00004, s.lat] } });
        return f;
      }),
      ...(pois.heritage ?? []).map((h) => ({ type: 'Feature' as const, properties: { kind: 'heritage', name: h.name, rank: RANK.heritage }, geometry: { type: 'Point' as const, coordinates: [h.lon, h.lat] } })),
    ];
    (m.getSource('pois') as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: all.filter((f) => kinds.has(f.properties!.kind as PoiKind)) });
  }, [pois, ready, filters]);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    markerRefs.current.forEach((mk) => mk.remove());
    markerRefs.current = markers.map((mk) => {
      const el = document.createElement('div');
      el.className = `pin pin--${mk.kind}`;
      el.title = mk.label;
      el.setAttribute('aria-hidden', 'true');
      if (mk.kind === 'warn') {
        const span = document.createElement('span');
        span.textContent = '!';
        el.append(span);
      }
      const anchor = mk.kind === 'to' ? 'bottom' : 'center';
      return new maplibregl.Marker({ element: el, anchor }).setLngLat(mk.at).addTo(m);
    });
  }, [markers]);

  useEffect(() => {
    const m = map.current;
    if (!m || !fit || fit.length === 0) return;
    if (fit.length === 1) {
      m.easeTo({ center: fit[0], zoom: Math.max(m.getZoom(), 16) });
      return;
    }
    fitTo(m, fit, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 600);
  }, [fit]);

  useEffect(() => {
    const m = map.current;
    if (m) m.getCanvas().style.cursor = onPick ? 'crosshair' : '';
  }, [onPick, ready]);

  const current = BASEMAPS.find((b) => b.id === styleId)!;
  return (
    <div className="map-wrap" role="region" aria-label={label}>
      {failed ? (
        <p className="status status--warn map-failed">La carte ne peut pas s’afficher sur cet appareil. Les trajets restent décrits en texte dans le panneau.</p>
      ) : (
        <div ref={box} className="map" />
      )}
      {!preview && !failed && (
        <div className="map-tools">
          <button type="button" className="map-tool" aria-expanded={menu} aria-controls="basemap-menu" onClick={() => setMenu((o) => !o)}>
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round">
              <path d="m12 3 9 5-9 5-9-5 9-5Z" />
              <path d="m3 13 9 5 9-5" />
            </svg>
            <span>Fond : {current.label}</span>
          </button>
          {menu && (
            <div id="basemap-menu" className="map-menu">
              <fieldset>
                <legend>Fond de carte</legend>
                {BASEMAPS.map((b) => (
                  <label key={b.id} className="map-menu__item">
                    <input
                      type="radio"
                      name="basemap"
                      checked={styleId === b.id}
                      onChange={() => {
                        onBasemap?.(b.id);
                      }}
                    />
                    <span>{b.label}</span>
                  </label>
                ))}
              </fieldset>
              {pois && (
                <fieldset>
                  <legend>Équipements</legend>
                  {(Object.keys(FILTER_LABELS) as PoiFilter[]).map((f) => (
                    <label key={f} className="map-menu__item">
                      <input type="checkbox" checked={filters.includes(f)} onChange={(e) => setFilters(e.target.checked ? [...filters, f] : filters.filter((x) => x !== f))} />
                      <span>{FILTER_LABELS[f]}</span>
                    </label>
                  ))}
                  <p className="hint">Visibles en zoomant.</p>
                </fieldset>
              )}
              <p className="hint">{current.credit}</p>
            </div>
          )}
        </div>
      )}
      {picked && (
        <div className="map-callout" role="status">
          <p>
            <b>{picked.title}</b>
            <br />
            {picked.detail}
          </p>
          <button type="button" className="map-callout__close" onClick={() => setPicked(null)} aria-label="Fermer">
            ×
          </button>
        </div>
      )}
      {onPick && pickHint && <p className="map-hint">{pickHint}</p>}
    </div>
  );
}

/** Puts our sources, layers and pictograms on top of whatever base map is loaded. */
function installLayers(m: MlMap, id: MapStyleId) {
  if (id === 'standard') paint(m, PAINT_STANDARD);
  if (id === 'contraste') paint(m, PAINT_CONTRAST);
  const night = id === 'nuit';
  for (const [name, image] of Object.entries(MAP_ICONS())) if (!m.hasImage(name)) m.addImage(name, image, { pixelRatio: 2 });
  m.addSource('works', { type: 'geojson', data: EMPTY });
  m.addLayer({ id: 'works-fill', type: 'fill', source: 'works', minzoom: 14, paint: { 'fill-color': night ? '#f2c46b' : '#9a5b00', 'fill-opacity': night ? 0.22 : 0.16 } });
  m.addLayer({ id: 'works-line', type: 'line', source: 'works', minzoom: 14, paint: { 'line-color': night ? '#f2c46b' : '#9a5b00', 'line-width': 1.5, 'line-dasharray': [2, 1] } });
  m.addSource('routes', { type: 'geojson', data: EMPTY });
  m.addLayer({
    id: 'routes-casing',
    type: 'line',
    source: 'routes',
    layout: { 'line-join': 'round', 'line-cap': 'round', 'line-sort-key': ['get', 'order'] },
    paint: { 'line-color': night || id === 'aerien' ? '#0d120f' : '#ffffff', 'line-width': ['case', ['get', 'selected'], 11, 7] },
  });
  for (const chosen of [false, true]) {
    for (const p of PATTERNS) {
      const dash = DASHES[p];
      m.addLayer({
        id: `routes-${chosen ? 'chosen' : 'other'}-${p}`,
        type: 'line',
        source: 'routes',
        filter: ['all', ['==', ['get', 'pattern'], p], ['==', ['get', 'selected'], chosen]],
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': ['get', 'colour'],
          'line-width': chosen ? 6 : 4,
          'line-opacity': chosen ? 1 : 0.8,
          ...(dash ? { 'line-dasharray': dash } : {}),
        },
      });
    }
  }
  m.addSource('pois', { type: 'geojson', data: EMPTY });
  m.addLayer({
    id: 'pois',
    type: 'symbol',
    source: 'pois',
    minzoom: 15,
    layout: {
      'icon-image': ['concat', 'poi-', ['get', 'kind']],
      'icon-size': ['interpolate', ['linear'], ['zoom'], 15, 0.75, 18, 1],
      // pictograms never pile up: the most useful one wins the space
      'icon-allow-overlap': false,
      'icon-padding': 3,
      'symbol-sort-key': ['get', 'rank'],
    },
  });
}
