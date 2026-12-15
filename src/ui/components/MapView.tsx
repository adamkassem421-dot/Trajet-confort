import { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import type { GeoJSONSource, Map as MlMap } from 'maplibre-gl';
import type { LonLat } from '../../core/geo';
// MapLibre 6 resolves its worker at run time, which the bundler cannot see: hand it the URL.
// (the package does not export this file, hence the path through node_modules)
import workerUrl from '../../../node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs?url';

maplibregl.setWorkerUrl(workerUrl);

export interface MapLine {
  coordinates: LonLat[];
  colour: string;
  selected: boolean;
  dashed?: boolean;
}

export interface MapMarker {
  at: LonLat;
  kind: 'from' | 'to' | 'warn' | 'me' | 'pick' | 'report';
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
      m.addSource('works', { type: 'geojson', data: EMPTY });
      m.addLayer({ id: 'works-fill', type: 'fill', source: 'works', paint: { 'fill-color': '#8f5400', 'fill-opacity': 0.18 } });
      m.addLayer({ id: 'works-line', type: 'line', source: 'works', paint: { 'line-color': '#8f5400', 'line-width': 1.5, 'line-dasharray': [2, 1] } });
      m.addSource('routes', { type: 'geojson', data: EMPTY });
      m.addLayer({
        id: 'routes-casing',
        type: 'line',
        source: 'routes',
        layout: { 'line-join': 'round', 'line-cap': 'round', 'line-sort-key': ['get', 'order'] },
        paint: { 'line-color': '#ffffff', 'line-width': ['case', ['get', 'selected'], 10, 6] },
      });
      m.addLayer({
        id: 'routes-line',
        type: 'line',
        source: 'routes',
        layout: { 'line-join': 'round', 'line-cap': 'round', 'line-sort-key': ['get', 'order'] },
        paint: {
          'line-color': ['get', 'colour'],
          'line-width': ['case', ['get', 'selected'], 6, 3],
          'line-opacity': ['case', ['get', 'selected'], 1, 0.7],
        },
      });
      m.addSource('pois', { type: 'geojson', data: EMPTY });
      m.addLayer({
        id: 'pois',
        type: 'circle',
        source: 'pois',
        minzoom: 15,
        paint: {
          'circle-radius': 4,
          'circle-color': ['match', ['get', 'kind'], 'bench', '#23703f', 'toilet', '#6b3fa0', '#0e6e7e'],
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 1.5,
        },
      });
      setReady(true);
    });
    m.on('click', (e) => pickRef.current?.([e.lngLat.lng, e.lngLat.lat]));
    return () => {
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
      properties: { colour: l.colour, selected: l.selected, order: l.selected ? 100 : i },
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
      const text = mk.kind === 'from' ? 'A' : mk.kind === 'to' ? 'B' : mk.kind === 'warn' ? '!' : '';
      if (text) {
        const span = document.createElement('span');
        span.textContent = text;
        el.append(span);
      }
      return new maplibregl.Marker({ element: el }).setLngLat(mk.at).addTo(m);
    });
  }, [markers]);

  useEffect(() => {
    const m = map.current;
    if (!m || !fit || fit.length === 0) return;
    if (fit.length === 1) {
      m.easeTo({ center: fit[0], zoom: Math.max(m.getZoom(), 16) });
      return;
    }
    const b = new maplibregl.LngLatBounds(fit[0], fit[0]);
    fit.forEach((p) => b.extend(p));
    m.fitBounds(b, { padding: 50, maxZoom: 17, duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 600 });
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
