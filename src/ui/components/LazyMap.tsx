import { lazy, Suspense, type ComponentProps } from 'react';

// the map library is the heaviest part of the site: the form shows first, the map follows
const MapView = lazy(() => import('./MapView').then((m) => ({ default: m.MapView })));

export type { MapLine, MapMarker } from './MapView';

export function LazyMap(props: ComponentProps<typeof MapView>) {
  return (
    <Suspense fallback={<div className="map-wrap" role="region" aria-label={props.label} aria-busy="true" />}>
      <MapView {...props} />
    </Suspense>
  );
}
