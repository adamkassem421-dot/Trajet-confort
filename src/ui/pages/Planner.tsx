import { useMemo, useState } from 'react';
import type { LonLat } from '../../core/geo';
import type { RouteRole } from '../../core/router';
import { AddressField } from '../components/AddressField';
import { MapView, type MapLine, type MapMarker } from '../components/MapView';
import { Results, ROUTE_COLOURS } from '../components/Results';
import { planTrip } from '../plan';
import { nowPlan, useStore } from '../store';

export function Planner() {
  const { outcome, selected, network } = useStore();
  const [mapOpen, setMapOpen] = useState(false);

  const { lines, markers, fit } = useMemo(() => {
    const lines: MapLine[] = [];
    const markers: MapMarker[] = [];
    let fit: LonLat[] | undefined;
    if (outcome) {
      const { answer, plan } = outcome;
      if (answer.ok) {
        answer.routes.forEach((r, i) => lines.push({ coordinates: r.coordinates, colour: ROUTE_COLOURS[r.role], selected: i === selected }));
        const sel = answer.routes[selected];
        sel?.warnings.forEach((w) => w.at && markers.push({ at: w.at, kind: 'warn', label: w.text }));
        fit = answer.routes.flatMap((r) => [r.coordinates[0]!, r.coordinates.at(-1)!]).concat(sel ? sel.coordinates : []);
      } else if (outcome.transit) {
        lines.push({ coordinates: outcome.transit.walkTo, colour: ROUTE_COLOURS.best, selected: true });
        lines.push({ coordinates: outcome.transit.walkFrom, colour: ROUTE_COLOURS.best, selected: true });
        fit = [...outcome.transit.walkTo, ...outcome.transit.walkFrom];
      }
      if (plan.from) markers.push({ at: plan.from.position, kind: 'from', label: `Départ : ${plan.from.label}` });
      if (plan.to) markers.push({ at: plan.to.position, kind: 'to', label: `Arrivée : ${plan.to.label}` });
      if (!fit && plan.from && plan.to) fit = [plan.from.position, plan.to.position];
    }
    return { lines, markers, fit };
  }, [outcome, selected]);

  const works = useMemo(() => network?.works.map((w) => w.outline) ?? [], [network]);

  return (
    <div className="planner-layout">
      <div className="planner-column">
        <h1 className="visually-hidden">Trouver un trajet à pied adapté</h1>
        <PlannerForm />
        <button type="button" className="btn btn--quiet btn--block map-toggle" aria-expanded={mapOpen} aria-controls="map-pane" onClick={() => setMapOpen((o) => !o)}>
          {mapOpen ? 'Masquer la carte' : 'Afficher la carte'}
        </button>
        <Results />
      </div>
      <div id="map-pane" className={`map-pane${mapOpen ? ' is-open' : ''}`}>
        <MapView label="Carte des trajets" lines={lines} markers={markers} works={works} pois={network?.pois} fit={fit} />
        <MapLegend roles={outcome?.answer.ok ? outcome.answer.routes.map((r) => r.role) : outcome?.transit ? ['best'] : []} hasWorks={works.length > 0} />
      </div>
    </div>
  );
}

const LEGEND: Record<RouteRole, string> = { best: 'Le plus adapté', fastest: 'Le plus rapide', alternative: 'Autre possibilité' };

function MapLegend({ roles, hasWorks }: { roles: RouteRole[]; hasWorks: boolean }) {
  if (roles.length === 0) return null;
  return (
    <div className="map-legend" aria-hidden="true">
      <ul>
        {roles.map((r) => (
          <li key={r}>
            <i style={{ background: ROUTE_COLOURS[r] }} />
            {LEGEND[r]}
          </li>
        ))}
        {hasWorks && (
          <li>
            <i style={{ background: '#8f5400', opacity: 0.5 }} />
            Chantier en cours
          </li>
        )}
      </ul>
    </div>
  );
}

function PlannerForm() {
  const { plan, setPlan, profiles, activeProfile, setActiveProfileId, context, setContext, reports, setOutcome, network, networkError } = useStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const [when, setWhen] = useState<'now' | 'depart' | 'arrive'>('now');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const effective = when === 'now' ? { ...plan, ...nowPlan(), from: plan.from, to: plan.to, mode: 'depart' as const } : { ...plan, mode: when };
    setBusy(true);
    try {
      const res = await planTrip(effective, activeProfile, context, reports);
      if (res.ok) setOutcome(res.outcome);
      else setError({ message: res.message, field: res.field });
    } catch (err) {
      setError({ message: `Le calcul a échoué : ${(err as Error).message}. Rechargez la page puis réessayez.` });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate aria-describedby={error ? 'plan-error' : undefined}>
      {networkError && <p className="status status--warn">Le réseau piéton n’a pas pu être chargé ({networkError}). Vérifiez votre connexion puis rechargez la page.</p>}
      <AddressField label="Départ" value={plan.from} onChange={(from) => setPlan({ ...plan, from })} invalid={error?.field === 'from'} allowMyPosition />
      <div className="endpoint-swap">
        <button type="button" className="btn btn--quiet btn--small" onClick={() => setPlan({ ...plan, from: plan.to, to: plan.from })}>
          Inverser départ et arrivée
        </button>
      </div>
      <AddressField label="Arrivée" value={plan.to} onChange={(to) => setPlan({ ...plan, to })} invalid={error?.field === 'to'} />

      <fieldset>
        <legend>Quand ?</legend>
        <div className="choices">
          {(
            [
              ['now', 'Maintenant'],
              ['depart', 'Partir à'],
              ['arrive', 'Arriver pour'],
            ] as const
          ).map(([v, l]) => (
            <label className="choice" key={v}>
              <input type="radio" name="when" value={v} checked={when === v} onChange={() => setWhen(v)} />
              <span>{l}</span>
            </label>
          ))}
        </div>
        {when !== 'now' && (
          <div className="field-row" style={{ marginTop: '0.6rem' }}>
            <div>
              <label htmlFor="plan-date">Date</label>
              <input id="plan-date" type="date" value={plan.date} onChange={(e) => setPlan({ ...plan, date: e.target.value })} aria-invalid={error?.field === 'time' || undefined} />
            </div>
            <div>
              <label htmlFor="plan-time">Heure</label>
              <input id="plan-time" type="time" value={plan.time} onChange={(e) => setPlan({ ...plan, time: e.target.value })} aria-invalid={error?.field === 'time' || undefined} />
            </div>
          </div>
        )}
      </fieldset>

      <fieldset>
        <legend>Mon profil</legend>
        <div className="choices">
          {profiles.map((p) => (
            <label className="choice" key={p.id}>
              <input type="radio" name="profile" value={p.id} checked={activeProfile.id === p.id} onChange={() => setActiveProfileId(p.id)} aria-describedby="profile-desc" />
              <span>{p.label}</span>
            </label>
          ))}
        </div>
        <p id="profile-desc" className="hint" style={{ marginTop: '0.4rem' }}>
          {activeProfile.description} <a href="#/profil">Régler ce profil</a>
        </p>
      </fieldset>

      <fieldset>
        <legend>Aujourd’hui</legend>
        <label className="check">
          <input type="checkbox" checked={context.tired} onChange={(e) => setContext({ ...context, tired: e.target.checked })} />
          <span>Fatigue plus forte que d’habitude : moins de montée</span>
        </label>
        <label className="check">
          <input type="checkbox" checked={context.needBreaks} onChange={(e) => setContext({ ...context, needBreaks: e.target.checked })} />
          <span>Besoin de pauses : des bancs sur le chemin</span>
        </label>
        <label className="check">
          <input type="checkbox" checked={context.livelyStreets} onChange={(e) => setContext({ ...context, livelyStreets: e.target.checked })} />
          <span>Préférer des rues fréquentées et éclairées</span>
        </label>
        <p className="hint">Valable pour ce trajet seulement.</p>
      </fieldset>

      {error && (
        <p id="plan-error" className="error" role="alert">
          {error.message}
        </p>
      )}
      <button type="submit" className="btn btn--block" disabled={busy || (!network && !networkError)}>
        {busy ? 'Calcul en cours…' : !network && !networkError ? 'Chargement du réseau piéton…' : 'Trouver mon trajet'}
      </button>
    </form>
  );
}
