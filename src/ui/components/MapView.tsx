import { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import type { GeoJSONSource, Map as MlMap } from 'maplibre-gl';
import type { LonLat } from '../../core/geo';
import type { LinePattern } from './RouteSwatch';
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
  kind: 'from' | 'to' | 'warn' | 'me' | 'pick' | 'report' | 'here';
  label: string;
}

interface Props {
  label: string;
  lines?: MapLine[];
  markers?: MapMarker[];
  /** works outlines, flat micro-degree rings */
  works?: number[][];
  /** points of interest shown when zoomed in */
  pois?: { benches: number[]; toilets: number[]; fountains: number[] };
  /** fit the view on these points when they change */
  fit?: LonLat[];
  onPick?: (at: LonLat) => void;
  pickHint?: string;
  centre?: LonLat;
}

const STYLE = 'https://tiles.openfreemap.org/styles/positron';
const LYON: LonLat = [4.8357, 45.764];
const EMPTY: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };
const PATTERNS: LinePattern[] = ['dot', 'dash', 'solid'];
const DASHES: Record<LinePattern, number[] | undefined> = { solid: undefined, dash: [2, 1.6], dot: [0.1, 1.9] };

/**
 * The base map, tuned to the site: a pale limestone ground, white streets and paths, parks in
 * sage (shade matters on foot), water a little bluer, labels in the site's ink. Layers the
 * style may not have are skipped.
 */
const MAP_PAINT: [string, string, string][] = [
  ['background', 'background-color', '#eceee8'],
  ['landuse_residential', 'fill-color', '#e6e9e2'],
  ['park', 'fill-color', '#d5e4cd'],
  ['landcover_wood', 'fill-color', '#cadcc0'],
  ['water', 'fill-color', '#b6d2d5'],
  ['waterway', 'line-color', '#a9c9cd'],
  ['building', 'fill-color', '#dfe2da'],
  ['building', 'fill-outline-color', '#cfd4ca'],
  ['road_area_pier', 'fill-color', '#eceee8'],
  ['road_pier', 'line-color', '#eceee8'],
  ['highway_path', 'line-color', '#ffffff'],
  ['highway_minor', 'line-color', '#ffffff'],
  ['highway_major_casing', 'line-color', '#d0d5cc'],
  ['highway-name-path', 'text-color', '#4f5e58'],
  ['highway-name-minor', 'text-color', '#4f5e58'],
  ['highway-name-major', 'text-color', '#3c4a45'],
  ['water_name_point_label', 'text-color', '#2f5f66'],
  ['water_name_line_label', 'text-color', '#2f5f66'],
  ['label_other', 'text-color', '#33413c'],
  ['label_village', 'text-color', '#13201c'],
  ['label_town', 'text-color', '#13201c'],
  ['label_city', 'text-color', '#13201c'],
];

function tuneBaseMap(m: MlMap) {
  for (const [layer, prop, value] of MAP_PAINT) {
    if (!m.getLayer(layer)) continue;
    try {
      m.setPaintProperty(layer, prop as Parameters<MlMap['setPaintProperty']>[1], value);
    } catch {
      /* a property this layer does not take: keep the style's own */
    }
  }
}

function poiFeatures(flat: number[], kind: string): GeoJSON.Feature[] {
  const out: GeoJSON.Feature[] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) {
    out.push({ type: 'Feature', properties: { kind }, geometry: { type: 'Point', coordinates: [flat[i]! / 1e6, flat[i + 1]! / 1e6] } });
  }
  return out;
}

function ring(flat: number[]): LonLat[] {
  const r: LonLat[] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) r.push([flat[i]! / 1e6, flat[i + 1]! / 1e6]);
  if (r.length && (r[0]![0] !== r.at(-1)![0] || r[0]![1] !== r.at(-1)![1])) r.push(r[0]!);
  return r;
}

function fitTo(m: MlMap, points: LonLat[], duration: number) {
  const box = m.getContainer();
  if (box.clientWidth < 50 || box.clientHeight < 50) return; // hidden (phone list view)
  const b = new maplibregl.LngLatBounds(points[0], points[0]);
  points.forEach((p) => b.extend(p));
  const pad = Math.min(56, box.clientWidth / 8, box.clientHeight / 8);
  // on a phone the "back to the list" button covers the top of the map
  const phone = box.clientWidth < 600;
  const bottom = phone ? Math.min(110, box.clientHeight / 4) : pad; // legend and sheet edge
  const top = phone ? Math.min(76, box.clientHeight / 5) : Math.max(pad, 80); // the legend covers the top
  const left = phone ? pad : Math.max(pad, 60);
  m.fitBounds(b, { padding: { top, left, right: pad, bottom }, maxZoom: 17, duration });
}

/**
 * The map is a visual complement: everything it shows is also given as text in the
 * panel next to it, so screen reader users lose nothing by skipping it.
 */
export function MapView({ label, lines = [], markers = [], works = [], pois, fit, onPick, pickHint, centre }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const markerRefs = useRef<maplibregl.Marker[]>([]);
  const pickRef = useRef(onPick);
  pickRef.current = onPick;
  const fitRef = useRef(fit);
  fitRef.current = fit;

  useEffect(() => {
    if (!box.current) return;
    let m: MlMap;
    try {
      m = new maplibregl.Map({
        container: box.current,
        style: STYLE,
        center: centre ?? LYON,
        zoom: 13,
        attributionControl: { compact: true, customAttribution: 'Réseau piéton : IGN BD TOPO, Métropole de Lyon' },
        locale: { 'NavigationControl.ZoomIn': 'Zoomer', 'NavigationControl.ZoomOut': 'Dézoomer', 'NavigationControl.ResetBearing': 'Remettre le nord en haut' },
      });
    } catch {
      setFailed(true);
      return;
    }
    map.current = m;
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    m.on('error', (e) => {
      if (String(e.error?.message ?? '').includes('WebGL')) setFailed(true);
    });
    m.on('load', () => {
      tuneBaseMap(m);
      // credits stay one tap away instead of covering the bottom of a small map
      if (box.current && box.current.clientWidth < 600) box.current.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
      m.addSource('works', { type: 'geojson', data: EMPTY });
      m.addLayer({ id: 'works-fill', type: 'fill', source: 'works', minzoom: 14, paint: { 'fill-color': '#9a5b00', 'fill-opacity': 0.16 } });
      m.addLayer({ id: 'works-line', type: 'line', source: 'works', minzoom: 14, paint: { 'line-color': '#9a5b00', 'line-width': 1.5, 'line-dasharray': [2, 1] } });
      m.addSource('routes', { type: 'geojson', data: EMPTY });
      m.addLayer({
        id: 'routes-casing',
        type: 'line',
        source: 'routes',
        layout: { 'line-join': 'round', 'line-cap': 'round', 'line-sort-key': ['get', 'order'] },
        paint: { 'line-color': '#ffffff', 'line-width': ['case', ['get', 'selected'], 11, 7] },
      });
      // one layer per line pattern, other routes below and the chosen one on top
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
        type: 'circle',
        source: 'pois',
        minzoom: 16,
        paint: {
          'circle-radius': 3.5,
          'circle-color': ['match', ['get', 'kind'], 'bench', '#2d6a3e', 'toilet', '#39424a', '#4a90c2'],
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 1.5,
        },
      });
      setReady(true);
    });
    m.on('click', (e) => pickRef.current?.([e.lngLat.lng, e.lngLat.lat]));
    // the panel beside the map changes width (text size, phone overlay): keep the map filling its box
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
      setReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    const features: GeoJSON.Feature[] = lines.map((l, i) => ({
      type: 'Feature',
      properties: { colour: l.colour, selected: l.selected, pattern: l.pattern ?? 'solid', order: l.selected ? 100 : i },
      geometry: { type: 'LineString', coordinates: l.coordinates },
    }));
    (m.getSource('routes') as GeoJSONSource).setData({ type: 'FeatureCollection', features });
  }, [lines, ready]);

  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    const features: GeoJSON.Feature[] = works
      .filter((w) => w.length >= 6)
      .map((w) => ({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring(w)] } }));
    (m.getSource('works') as GeoJSONSource).setData({ type: 'FeatureCollection', features });
  }, [works, ready]);

  useEffect(() => {
    const m = map.current;
    if (!m || !ready || !pois) return;
    const features = [...poiFeatures(pois.benches, 'bench'), ...poiFeatures(pois.toilets, 'toilet'), ...poiFeatures(pois.fountains, 'fountain')];
    (m.getSource('pois') as GeoJSONSource).setData({ type: 'FeatureCollection', features });
  }, [pois, ready]);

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
      // the arrival is a pin standing on its point; the others are centred on it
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

  return (
    <div className="map-wrap" role="region" aria-label={label}>
      {failed ? (
        <p className="status status--warn map-failed">La carte ne peut pas s’afficher sur cet appareil. Les trajets restent décrits en texte dans le panneau.</p>
      ) : (
        <div ref={box} className="map" />
      )}
      {onPick && pickHint && <p className="map-hint">{pickHint}</p>}
    </div>
  );
}
