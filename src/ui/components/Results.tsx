import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { RouteSummary } from '../../core/summary';
import { fmtDist, fmtDuration, fmtPct, plural, SCORE_COVERAGE_THRESHOLD, warningKinds } from '../../core/summary';
import { advantageSentence, comfortGapNote, comparisonRows, differenceSentence } from '../../core/compare';
import { nearbyAmenities, NEARBY_METRES } from '../../core/nearby';
import { crossesMidnight, frTime, schedule } from '../../core/time';
import { weatherLabel } from '../../services/weather';
import { useStore, type Outcome } from '../store';
import { Relief } from './Relief';
import { NoRoute } from './NoRoute';
import { TransitPanel } from './TransitPanel';
import { Score } from './Comfort';
import { RouteSwatch, ROUTE_COLOURS } from './RouteSwatch';

export { ROUTE_COLOURS };
export { Score } from './Comfort';

/** The relief of the chosen route reports the place being looked at, so the map can show it. */
export const InspectContext = createContext<(fraction: number | null) => void>(() => {});

const LIGHT_WORDS = { day: 'De jour', twilight: 'Au crépuscule', night: 'De nuit' } as const;

/**
 * Results with progressive disclosure: compact cards that compare at a glance, one details
 * panel for the chosen route, and a comparison table on demand.
 */
export function Results() {
  const { outcome, selected, setSelected } = useStore();
  const heading = useRef<HTMLHeadingElement>(null);
  const detailsHeading = useRef<HTMLHeadingElement>(null);
  const [details, setDetails] = useState(false);
  const [compare, setCompare] = useState(false);

  useEffect(() => {
    setDetails(false);
    setCompare(false);
    if (!outcome || !heading.current) return;
    heading.current.focus({ preventScroll: true });
    heading.current.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [outcome]);
  useEffect(() => {
    if (details) detailsHeading.current?.focus();
  }, [details, selected]);

  if (!outcome) return null;
  const { answer } = outcome;
  const routes = answer.ok ? answer.routes : [];
  const best = routes[0];
  return (
    <section aria-labelledby="results-title" className="results">
      <h2 id="results-title" tabIndex={-1} ref={heading}>
        {answer.ok ? (routes.length === 1 ? '1 trajet proposé' : `${routes.length} trajets proposés`) : 'Pas de trajet à pied adapté'}
      </h2>
      <Conditions outcome={outcome} />
      {answer.ok ? (
        <>
          {answer.snapFrom > 60 && <p className="status status--warn">Le trajet commence à {Math.round(answer.snapFrom)} m du point demandé, sur le passage praticable le plus proche.</p>}
          {answer.snapTo > 60 && <p className="status status--warn">Le trajet s’arrête à {Math.round(answer.snapTo)} m du point demandé, sur le passage praticable le plus proche.</p>}
          {outcome.transit && outcome.transitReason === 'faster' && (
            <TransitPanel
              transit={outcome.transit}
              title="Plus rapide en transports en commun"
              intro={`Ce trajet à pied est long. En TCL accessibles, comptez environ ${fmtDuration(outcome.transit.option.total)} au lieu de ${fmtDuration(routes[0]!.duration)} (temps à bord estimé, sans les horaires réels).`}
            />
          )}
          <ol className="routes">
            {routes.map((r, i) => (
              <RouteCard
                key={r.id}
                route={r}
                index={i}
                line={i === 0 ? (advantageSentence(r, routes.slice(1)) ?? answer.reasons[0]?.[0] ?? null) : differenceSentence(r, best!)}
                note={i === 0 ? comfortGapNote(r, routes.slice(1)) : null}
                outcome={outcome}
                selected={selected === i}
                onSelect={() => setSelected(i)}
                onDetails={() => {
                  setSelected(i);
                  setDetails(true);
                }}
              />
            ))}
          </ol>
          {routes.length > 1 && (
            <button type="button" className="btn btn--quiet btn--block compare-btn" aria-expanded={compare} aria-controls="compare-box" onClick={() => setCompare((c) => !c)}>
              {compare ? 'Masquer la comparaison' : 'Comparer les trajets'}
            </button>
          )}
          {compare && <Comparator routes={routes} />}
          {details && routes[selected] && (
            <RouteDetails route={routes[selected]!} index={selected} reasons={answer.reasons[selected] ?? []} outcome={outcome} heading={detailsHeading} onClose={() => setDetails(false)} />
          )}
        </>
      ) : (
        <NoRoute outcome={outcome} />
      )}
    </section>
  );
}

function Conditions({ outcome }: { outcome: Outcome }) {
  const w = outcome.weather;
  const { start, end, planned } = outcome.light;
  const changes = start !== end;
  return (
    <>
      <p className="conditions">
        <span className="chip" data-light={planned}>
          {LIGHT_WORDS[start]}
          {changes ? `, puis ${LIGHT_WORDS[end].toLowerCase()}` : ''}
        </span>
        <span className="chip">
          {w.ok ? `${weatherLabel(w.weather.weatherCode)}, ${Math.round(w.weather.temperature)} °C (ressenti ${Math.round(w.weather.apparentTemperature)} °C)` : w.message}
        </span>
      </p>
      {changes && (
        <p className="hint light-note">
          {end === 'day'
            ? 'Le jour se lève pendant le trajet.'
            : 'La lumière baisse pendant le trajet : le calcul retient la partie la plus sombre, l’éclairage des rues compte donc davantage.'}
        </p>
      )}
    </>
  );
}

/** Small comfort mark for the cards: the score only when the data supports it. */
function ComfortMark({ route }: { route: RouteSummary }) {
  // floor, not round: a route with any undocumented stretch never reads "100 % documenté"
  const known = Math.floor(route.globalCoverage * 100);
  if (route.globalScore === null)
    return (
      <span className="mark mark--none" title={`${known} % du trajet documenté, ${Math.round(SCORE_COVERAGE_THRESHOLD * 100)} % requis pour une note`}>
        Non noté<span className="visually-hidden"> : {known} % du trajet documenté, {Math.round(SCORE_COVERAGE_THRESHOLD * 100)} % requis</span>
      </span>
    );
  return (
    <span className="mark">
      <b>{route.globalScore}</b>/100 confort<span className="visually-hidden">, calculé sur {known} % de données documentées</span>
    </span>
  );
}

function RouteCard({
  route,
  index,
  line,
  note,
  outcome,
  selected,
  onSelect,
  onDetails,
}: {
  route: RouteSummary;
  index: number;
  line: string | null;
  note?: string | null;
  outcome: Outcome;
  selected: boolean;
  onSelect: () => void;
  onDetails: () => void;
}) {
  const sched = schedule(outcome.plan.mode, new Date(outcome.requestedInstant), route.duration);
  const nextDay = crossesMidnight(sched.departure, sched.arrival);
  const titleId = `route-${index}-title`;
  return (
    <li className="route" data-selected={selected} data-role={route.role} style={{ ['--route-colour' as string]: ROUTE_COLOURS[route.role] }} aria-labelledby={titleId}>
      <div className="route__head">
        <h3 className="route__title" id={titleId}>
          <button type="button" className="route__select" onClick={onSelect} aria-pressed={selected}>
            <RouteSwatch role={route.role} />
            {route.title}
          </button>
        </h3>
        <p className="route__duration">{fmtDuration(route.duration)}</p>
      </div>
      <p className="route__times">
        {outcome.plan.mode === 'arrive' ? `Départ ${frTime(sched.departure)}` : `Arrivée ${frTime(sched.arrival)}`}
        {nextDay ? ' (le lendemain)' : ''}, {fmtDist(route.length)}
      </p>
      <div className="route__marks">
        <ComfortMark route={route} />
        {route.warnings.length > 0 && (
          <span className="mark mark--warn">
            {plural(route.warnings.length, 'point')} à vérifier : {warningKinds(route.warnings)}
          </span>
        )}
      </div>
      {line && <p className="route__line">{line}</p>}
      {note && <p className="route__note">{note}</p>}
      <div className="route__actions">
        <a className={selected ? 'btn' : 'btn btn--quiet'} href={`#/guidage/${index}`} aria-describedby={titleId}>
          Démarrer<span className="visually-hidden"> : {route.title}</span>
        </a>
        <button type="button" className="btn btn--quiet" onClick={onDetails}>
          Voir les détails<span className="visually-hidden"> : {route.title}</span>
        </button>
      </div>
    </li>
  );
}

function Comparator({ routes }: { routes: RouteSummary[] }) {
  const rows = comparisonRows(routes);
  const best = routes[0]!;
  return (
    <section id="compare-box" className="compare" aria-labelledby="compare-title">
      <h3 id="compare-title">Comparaison</h3>
      <ul className="compare__sentences">
        {routes.slice(1).map((r) => (
          <li key={r.id}>
            <RouteSwatch role={r.role} width={24} />
            <span>
              <b>{r.title}</b> par rapport à « {best.title} » : {differenceSentence(r, best)?.replace(/^./, (c) => c.toLowerCase()) ?? 'pas de différence notable'}.
            </span>
          </li>
        ))}
      </ul>
      <div className="table-wrap" tabIndex={0} role="region" aria-labelledby="compare-title">
        <table className="compare__table">
          <thead>
            <tr>
              <th scope="col">
                <span className="visually-hidden">Critère</span>
              </th>
              {routes.map((r) => (
                <th scope="col" key={r.id}>
                  <RouteSwatch role={r.role} width={22} /> {r.title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label}>
                <th scope="row">{row.label}</th>
                {row.values.map((v, i) => (
                  <td key={i} data-best={row.best === i || undefined}>
                    {v}
                    {row.best === i && <span className="visually-hidden"> (le mieux)</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="hint">En gras : nettement meilleur que les autres trajets. Les écarts trop petits pour être ressentis ne sont pas mis en avant.</p>
    </section>
  );
}

function RouteDetails({
  route,
  index,
  reasons,
  outcome,
  heading,
  onClose,
}: {
  route: RouteSummary;
  index: number;
  reasons: string[];
  outcome: Outcome;
  heading: React.RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
}) {
  const { network } = useStore();
  const inspect = useContext(InspectContext);
  const near = useMemo(() => (network ? nearbyAmenities(route.coordinates, network.pois) : null), [route, network]);
  const darkTrip = outcome.light.planned !== 'day';
  return (
    <section className="details" aria-labelledby="details-title" style={{ ['--route-colour' as string]: ROUTE_COLOURS[route.role] }}>
      <div className="details__head">
        <h3 id="details-title" tabIndex={-1} ref={heading}>
          <RouteSwatch role={route.role} /> {route.title}
        </h3>
        <button type="button" className="btn btn--quiet btn--small" onClick={onClose}>
          Fermer les détails
        </button>
      </div>

      {reasons.length > 0 && (
        <ul className="reasons" aria-label={route.role === 'best' ? 'Pourquoi ce trajet' : 'Différences avec le trajet recommandé'}>
          {reasons.slice(0, 4).map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      )}

      <dl className="facts">
        <div>
          <dt>Montée / descente</dt>
          <dd>
            {Math.round(route.climb)} m / {Math.round(route.descent)} m
          </dd>
        </div>
        <div>
          <dt>Pente la plus raide</dt>
          <dd>
            {route.steepestUp ? fmtPct(route.steepestUp.grade) : 'inconnue'}
            {route.steepestUp && <span className="hint"> {route.steepestUp.source === 'measured' ? 'mesurée' : 'estimée'}</span>}
            {route.steepestUp?.source === 'measured' && route.warnings.some((w) => w.kind === 'slope') && (
              <span className="hint"> ; un passage plus raide est seulement estimé, voir les points à vérifier</span>
            )}
          </dd>
        </div>
        <div>
          <dt>Marches</dt>
          <dd>{stairsText(route)}</dd>
        </div>
        {darkTrip && (
          <div className="facts__wide">
            <dt>Éclairage public</dt>
            <dd>{lightingText(route)}</dd>
          </div>
        )}
      </dl>

      <Relief key={route.id} points={route.relief} climb={route.climb} descent={route.descent} onInspect={inspect} />

      {route.warnings.length > 0 && (
        <ul className="warnings" aria-label="Points à vérifier">
          {route.warnings.map((w) => (
            <li key={w.text}>{w.text}</li>
          ))}
        </ul>
      )}

      {near && (
        <p className="nearby">
          <span className="nearby__title">À moins de {NEARBY_METRES} m du chemin :</span> {plural(near.benches, 'banc')}, {plural(near.toilets, 'toilettes publiques', 'toilettes publiques')},{' '}
          {plural(near.fountains, 'point d’eau potable', 'points d’eau potable')}. <span className="hint">Fonctionnement et horaires non garantis.</span>
        </p>
      )}
      {route.heritage.length > 0 && (
        <p className="nearby">
          <span className="nearby__title">Sur le chemin :</span> {route.heritage.slice(0, 5).map((h) => h.name).join(', ')}
          {route.heritage.length > 5 ? ` et ${plural(route.heritage.length - 5, 'autre lieu', 'autres lieux')}` : ''}.
        </p>
      )}

      <details className="criteria-box">
        <summary>Confort, critère par critère</summary>
        <Score route={route} />
      </details>

      <details>
        <summary>Étapes ({route.steps.length})</summary>
        <ol className="steps">
          {route.steps.map((s, i) => (
            <li key={i}>
              {s.instruction}
              {s.distance > 0 && <span className="dist">, {fmtDist(s.distance)}</span>}
            </li>
          ))}
        </ol>
      </details>

      <div className="route__actions">
        <a className="btn" href={`#/guidage/${index}`}>
          Démarrer<span className="visually-hidden"> : {route.title}</span>
        </a>
        <a className="btn btn--quiet" href={`#/pourquoi/${index}`}>
          Pourquoi ce trajet ?<span className="visually-hidden"> ({route.title})</span>
        </a>
      </div>
    </section>
  );
}

/** Street lighting in plain words: what OpenStreetMap documents, what is only estimated. */
function lightingText(r: RouteSummary): string {
  const l = r.lighting;
  const total = l.documentedLit + l.documentedUnlit + l.estimatedLit + l.estimatedUnlit + l.unknown || 1;
  const pct = (m: number) => Math.round((100 * m) / total);
  const parts = [`${pct(l.documentedLit)} % éclairé selon OpenStreetMap`];
  if (l.documentedUnlit > 0) parts.push(`${pct(l.documentedUnlit)} % non éclairé selon OpenStreetMap`);
  const est = l.estimatedLit + l.estimatedUnlit;
  if (est > 0) parts.push(`${pct(est)} % estimé d’après le type de rue`);
  if (l.unknown > 0) parts.push(`${pct(l.unknown)} % inconnu`);
  return `${parts.join(', ')}. Un passage éclairé n’est pas une garantie de sécurité.`;
}

/** Stairs in plain words: known flights first, then places where a step is only possible. */
export function stairsText(r: Pick<RouteSummary, 'stairsVerified' | 'stairsSuspected'>): string {
  const known = r.stairsVerified === 0 ? 'Aucun escalier connu' : plural(r.stairsVerified, 'escalier');
  if (!r.stairsSuspected) return r.stairsVerified === 0 ? 'Aucune connue' : known;
  return `${known}, ${plural(r.stairsSuspected, 'passage avec marches possible', 'passages avec marches possibles')}`;
}
