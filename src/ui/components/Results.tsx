import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { RouteSummary } from '../../core/summary';
import { fmtDist, fmtDuration, dataMix, fmtPct, plural, reliefLine, warningKinds } from '../../core/summary';
import { todayNote, todayShort } from '../../core/profiles';
import { advantageSentence, comfortGapNote, comparisonRows, differenceSentence } from '../../core/compare';
import { nearbyAmenities, NEARBY_METRES } from '../../core/nearby';
import { crossesMidnight, frTime, schedule } from '../../core/time';
import { weatherLabel } from '../../services/weather';
import { useStore, type Outcome } from '../store';
import { Relief } from './Relief';
import { NoRoute, RelaxedNote } from './NoRoute';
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
  const [explain, setExplain] = useState(false);

  useEffect(() => {
    setDetails(false);
    setCompare(false);
    setExplain(false);
    if (!outcome || !heading.current) return;
    heading.current.focus({ preventScroll: true });
    heading.current.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [outcome]);
  useEffect(() => {
    if (details) detailsHeading.current?.focus();
  }, [details, selected]);

  if (!outcome) return null;
  const { answer } = outcome;
  /** closing gives the focus back to the button that opened the details */
  function closeDetails(i: number) {
    setDetails(false);
    window.setTimeout(() => document.getElementById(`route-${i}-details`)?.focus(), 0);
  }
  const routes = answer.ok ? answer.routes : [];
  const best = routes[0];
  const todayText = answer.ok ? todayNote(outcome.context, answer.today, best ?? null) : null;
  const todayLine = answer.ok ? todayShort(outcome.context, answer.today, best ?? null) : null;
  return (
    <section aria-labelledby="results-title" className="results">
      <h2 id="results-title" tabIndex={-1} ref={heading}>
        {answer.ok ? (routes.length === 1 ? '1 trajet proposé' : `${routes.length} trajets proposés`) : 'Pas de trajet à pied adapté'}
      </h2>
      <Conditions outcome={outcome} />
      {answer.ok ? (
        <>
          {todayLine ? (
            // the answer first, in one line; the reasons only on request (review R-002)
            <div className="brief">
              <p className="brief__line">
                {todayLine}{' '}
                <button type="button" className="link-btn" aria-expanded={explain} aria-controls="brief-more" onClick={() => setExplain((e) => !e)}>
                  {explain ? 'Moins de détails' : 'Expliquer plus'}
                </button>
              </p>
              <div id="brief-more" hidden={!explain}>
                <p className="status status--note">{todayText}</p>
                {answer.single && <p className="status">{answer.single}</p>}
              </div>
            </div>
          ) : (
            answer.single && <p className="status">{answer.single}</p>
          )}
          <RelaxedNote outcome={outcome} />
          <GapNote end="from" gap={answer.snapFrom} moved={!!answer.moved?.from} />
          <GapNote end="to" gap={answer.snapTo} moved={!!answer.moved?.to} />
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
                detailsOpen={details && selected === i}
                onDetails={() => {
                  if (details && selected === i) return closeDetails(i);
                  setSelected(i);
                  setDetails(true);
                }}
              >
                {/* UX-003: the details open right under their card, not after the comparison */}
                {details && selected === i && (
                  <RouteDetails route={r} index={i} reasons={answer.reasons[i] ?? []} outcome={outcome} heading={detailsHeading} onClose={() => closeDetails(i)} />
                )}
              </RouteCard>
            ))}
          </ol>
          {routes.length > 1 && (
            <button type="button" className="btn btn--quiet btn--block compare-btn" aria-expanded={compare} aria-controls="compare-box" onClick={() => setCompare((c) => !c)}>
              {compare ? 'Masquer la comparaison' : 'Comparer les trajets'}
            </button>
          )}
          {compare && <Comparator routes={routes} />}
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
  // floored: a route with any estimated or unknown stretch never reads "100 % documenté"
  const mix = dataMix(route.globalDocumented, route.globalEstimated);
  if (route.globalScore === null)
    return (
      <span className="mark mark--none" title={`Données trop incertaines pour une note : ${mix}`}>
        Non noté<span className="visually-hidden"> : données trop incertaines, {mix}</span>
      </span>
    );
  return (
    <span className="mark">
      {/* UX-005: says what the number is, and where its detail is */}
      Confort selon vos réglages :{' '}
      <span className="mark__score">
        <b>{route.globalScore}</b>/100
      </span>
      <span className="visually-hidden">, données {mix}. Le détail est dans « Voir les détails ».</span>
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
  detailsOpen,
  children,
}: {
  route: RouteSummary;
  index: number;
  line: string | null;
  note?: string | null;
  outcome: Outcome;
  selected: boolean;
  onSelect: () => void;
  onDetails: () => void;
  detailsOpen: boolean;
  children?: React.ReactNode;
}) {
  const sched = schedule(outcome.plan.mode, new Date(outcome.requestedInstant), route.duration);
  const nextDay = crossesMidnight(sched.departure, sched.arrival);
  const titleId = `route-${index}-title`;
  const relief = reliefLine(route);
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
      {relief && <p className="route__relief">{relief}</p>}
      {line && <p className="route__line">{line}</p>}
      {note && <p className="route__note">{note}</p>}
      <div className="route__actions">
        <a className={selected ? 'btn' : 'btn btn--quiet'} href={`#/guidage/${index}`} aria-describedby={titleId}>
          Démarrer<span className="visually-hidden"> : {route.title}</span>
        </a>
        <button type="button" className="btn btn--quiet" id={`route-${index}-details`} aria-expanded={detailsOpen} onClick={onDetails}>
          {detailsOpen ? 'Masquer les détails' : 'Voir les détails'}
          <span className="visually-hidden"> : {route.title}</span>
        </button>
      </div>
      {children}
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
            {rows.map((row) => [
              // on a phone the criterion gets a full-width line above its values (UX-001);
              // screen readers keep the row header below, so this line is hidden from them
              <tr key={`${row.label}-label`} className="compare__label" aria-hidden="true">
                <td colSpan={routes.length + 1}>{row.label}</td>
              </tr>,
              <tr key={row.label}>
                <th scope="row">{row.label}</th>
                {row.values.map((v, i) => (
                  <td key={i} data-best={row.best === i || undefined}>
                    {v}
                    {row.best === i && <span className="visually-hidden"> (le mieux)</span>}
                  </td>
                ))}
              </tr>,
            ])}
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
      {/* inside its card (UX-003): no second title and no second close button at the top (CRIT-4) */}
      <h4 id="details-title" className="details__title" tabIndex={-1} ref={heading}>
        Détails du trajet<span className="visually-hidden"> : {route.title}</span>
      </h4>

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
          <span className="nearby__title">Depuis le chemin, à une rue au plus :</span> {amenitiesText(route.amenities, outcome.profile.mobility === 'wheelchair')}, {plural(near.benches, 'banc')} à moins de {NEARBY_METRES} m.{' '}
          {(outcome.profile.extras.benches || outcome.context.needBreaks) && route.longestWithoutBench > 0 && <>Plus long passage sans banc : {fmtDist(route.longestWithoutBench)}. </>}
          {outcome.profile.extras.toilets && route.amenities.toiletsOpen + route.amenities.toiletsHoursUnknown === 0 && <strong>Aucunes toilettes ouvertes à l’heure prévue sur ce chemin. </strong>}
          <span className="hint">Fonctionnement non garanti : les fontaines sont déclarées d’eau potable par Eau du Grand Lyon, sans information sur leur mise en service.</span>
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
        {/* at the end of a long panel, closing is here rather than back at the top */}
        <button type="button" className="btn btn--quiet" onClick={onClose}>
          Masquer les détails<span className="visually-hidden"> : {route.title}</span>
        </button>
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

/** "2 toilettes publiques (1 accessible en fauteuil ; ouvertes à l’heure prévue : 1, horaires inconnus : 1), 1 point d’eau potable" */
function amenitiesText(a: RouteSummary['amenities'], wheelchair: boolean): string {
  const parts: string[] = [];
  if (a.toilets > 0) {
    const detail: string[] = [];
    if (a.toiletsAccessible > 0 || wheelchair) detail.push(`${a.toiletsAccessible} ${a.toiletsAccessible >= 2 ? 'accessibles' : 'accessible'} en fauteuil`);
    const hours: string[] = [];
    if (a.toiletsOpen > 0) hours.push(`ouvertes à l’heure prévue : ${a.toiletsOpen}`);
    if (a.toiletsHoursUnknown > 0) hours.push(`horaires inconnus : ${a.toiletsHoursUnknown}`);
    const closed = a.toilets - a.toiletsOpen - a.toiletsHoursUnknown;
    if (closed > 0) hours.push(`fermées à l’heure prévue : ${closed}`);
    if (hours.length) detail.push(hours.join(', '));
    parts.push(`${plural(a.toilets, 'toilettes publiques', 'toilettes publiques')} (${detail.join(' ; ')})`);
  } else parts.push('aucunes toilettes publiques');
  parts.push(a.fountains > 0 ? plural(a.fountains, 'point d’eau potable', 'points d’eau potable') : 'aucun point d’eau potable');
  return parts.join(', ');
}

/** Beyond this, the walk between the requested point and the network is long enough to check. */
export const GAP_WARN = 150;
/** Below this, the gap is the ordinary distance from an address to its street: nothing is said. */
export const GAP_SAID = 60;

/**
 * The distance between the requested point and where the route really starts or ends (UX-007).
 * Its look follows its weight: a moved point (not usable with the person's settings) or a long
 * gap is a warning; an ordinary gap to the nearest street is a plain note.
 */
function GapNote({ end, gap, moved }: { end: 'from' | 'to'; gap: number; moved: boolean }) {
  const m = Math.round(gap);
  const start = end === 'from';
  if (moved && gap > 15)
    return (
      <p className="status status--warn">
        {start ? 'Le point de départ demandé n’est pas praticable avec vos réglages : le trajet commence à ' : 'La destination demandée n’est pas praticable avec vos réglages : le trajet s’arrête à '}
        {m} m, au passage praticable le plus proche.
      </p>
    );
  if (gap > GAP_WARN)
    return (
      <p className="status status--warn">
        {start ? `Le trajet commence à ${m} m du point demandé` : `Le trajet s’arrête à ${m} m du point demandé`} : cette portion n’est pas calculée, vérifiez-la avant de partir.
      </p>
    );
  if (gap > GAP_SAID)
    return <p className="status status--note">{start ? `Départ pris sur la rue la plus proche, à ${m} m du point demandé.` : `Arrivée prise sur la rue la plus proche, à ${m} m du point demandé.`}</p>;
  return null;
}
