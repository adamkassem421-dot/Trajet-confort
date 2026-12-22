import { useMemo, useState } from 'react';
import { alongLine } from '../../core/geo';
import { fmtDist, fmtDuration } from '../../core/summary';
import { LazyMap as MapView, type MapMarker } from '../components/LazyMap';
import { RouteDetails, ROUTE_COLOURS } from '../components/Results';
import { ROUTE_PATTERN } from '../components/RouteSwatch';
import { useStore } from '../store';

/**
 * The details of one route on their own screen (review R-003, UX-017): the route on a map at the
 * top, then relief, points to check, what is along the way, criteria and steps, in a wide column.
 */
export function DetailsPage({ index }: { index: number }) {
  const { outcome, mapStyle, setMapStyle } = useStore();
  const [inspected, setInspected] = useState<number | null>(null);
  const route = outcome?.answer.ok ? outcome.answer.routes[index] : undefined;
  const markers = useMemo(() => {
    if (!outcome || !route) return [];
    const m: MapMarker[] = [];
    if (outcome.plan.from) m.push({ at: outcome.plan.from.position, kind: 'from', label: `Départ : ${outcome.plan.from.label}` });
    if (outcome.plan.to) m.push({ at: outcome.plan.to.position, kind: 'to', label: `Arrivée : ${outcome.plan.to.label}` });
    route.warnings.forEach((w) => w.at && m.push({ at: w.at, kind: 'warn', label: w.text }));
    const here = inspected !== null ? alongLine(route.coordinates, inspected) : null;
    if (here) m.push({ at: here, kind: 'here', label: 'Passage regardé sur le relief' });
    return m;
  }, [outcome, route, inspected]);

  if (!outcome || !route || !outcome.answer.ok) {
    return (
      <div className="page">
        <h1>Détails du trajet</h1>
        <p>
          Aucun trajet n’est calculé pour l’instant. <a href="#/">Chercher un trajet</a>
        </p>
      </div>
    );
  }
  return (
    <div className="page page--wide details-page">
      <p>
        <a className="back-link" href="#/">
          Revenir au trajet
        </a>
      </p>
      <h1>
        {outcome.plan.from?.label} <span aria-hidden="true">→</span>
        <span className="visually-hidden"> jusqu’à </span> {outcome.plan.to?.label}
      </h1>
      <p className="lead">
        {route.title}, {fmtDuration(route.duration)}, {fmtDist(route.length)}, mode {outcome.mode.label}.
      </p>
      <div className="details-page__map">
        <MapView
          label="Carte du trajet"
          lines={[{ coordinates: route.coordinates, colour: ROUTE_COLOURS[route.role], pattern: ROUTE_PATTERN[route.role], selected: true }]}
          markers={markers}
          fit={route.coordinates}
          basemap={mapStyle}
          onBasemap={setMapStyle}
        />
      </div>
      <RouteDetails route={route} index={index} reasons={outcome.answer.reasons[index] ?? []} outcome={outcome} onInspect={setInspected} />
    </div>
  );
}
