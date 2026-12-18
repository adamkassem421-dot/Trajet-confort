import { memo, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import type { LonLat } from '../../core/geo';
import { alongLine } from '../../core/geo';
import { fmtDist, fmtDuration } from '../../core/summary';
import { frDate, frTime } from '../../core/time';
import { lightPhase, sunTimes } from '../../services/daylight';
import type { Place } from '../../services/geocode';
import { AddressField, type AddressHandle } from '../components/AddressField';
import { ProfileIcon } from '../components/ProfileIcon';
import { tripKey } from '../components/NoRoute';
import { LazyMap as MapView, type MapLine, type MapMarker } from '../components/LazyMap';
import { InspectContext, Results, ROUTE_COLOURS } from '../components/Results';
import { Score } from '../components/Comfort';
import { ROUTE_PATTERN, RouteSwatch } from '../components/RouteSwatch';
import { runPlan } from '../plan';
import { resolvedTheme } from '../theme';
import { nowPlan, useStore, type Plan, type When } from '../store';

/** The last search, kept for this tab only so a reload shows the same trip again. */
const LAST_KEY = 'ttc:last-trip';
interface LastTrip {
  plan: Plan;
  when: When;
}

type Run = (p: Plan, w: When) => void;

export function Planner() {
  const { outcome, selected, network, mapStyle, setMapStyle, identity, theme } = useStore();
  const [mapOpen, setMapOpen] = useState(false);
  const [inspected, setInspected] = useState<number | null>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const closeMap = useRef<HTMLButtonElement>(null);
  const run = useRef<Run | null>(null);

  useEffect(() => {
    if (mapOpen) closeMap.current?.focus();
  }, [mapOpen]);
  useEffect(() => {
    if (!mapOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && hideMap();
    window.addEventListener('keydown', onKey);
    // the overlay is modal: what lies behind it can be neither focused nor read
    const behind = [document.querySelector('.site-header'), document.querySelector('.planner-column'), document.querySelector('.skip-link')].filter(
      (el): el is HTMLElement => !!el,
    );
    behind.forEach((el) => (el.inert = true));
    // turning the phone or widening the window past the phone layout ends the overlay
    const wide = window.matchMedia('(min-width: 52.01rem)');
    const onWide = () => wide.matches && hideMap();
    wide.addEventListener('change', onWide);
    return () => {
      window.removeEventListener('keydown', onKey);
      wide.removeEventListener('change', onWide);
      behind.forEach((el) => (el.inert = false));
    };
  }, [mapOpen]);

  function hideMap() {
    setMapOpen(false);
    window.setTimeout(() => toggle.current?.focus(), 0);
  }

  const { lines, markers: baseMarkers, fit } = useMemo(() => {
    const lines: MapLine[] = [];
    const markers: MapMarker[] = [];
    let fit: LonLat[] | undefined;
    if (outcome) {
      const { answer, plan } = outcome;
      if (answer.ok) {
        answer.routes.forEach((r, i) =>
          lines.push({ coordinates: r.coordinates, colour: ROUTE_COLOURS[r.role], pattern: ROUTE_PATTERN[r.role], selected: i === selected }),
        );
        const sel = answer.routes[selected];
        sel?.warnings.forEach((w) => w.at && markers.push({ at: w.at, kind: 'warn', label: w.text }));
        fit = answer.routes
          .flatMap((r) => [r.coordinates[0]!, r.coordinates.at(-1)!])
          .concat(sel ? sel.coordinates : [])
          .concat([plan.from?.position, plan.to?.position].filter((p): p is LonLat => !!p));
      } else if (outcome.transit) {
        lines.push({ coordinates: outcome.transit.walkTo, colour: ROUTE_COLOURS.best, pattern: 'dot', selected: true });
        lines.push({ coordinates: outcome.transit.walkFrom, colour: ROUTE_COLOURS.best, pattern: 'dot', selected: true });
        fit = [...outcome.transit.walkTo, ...outcome.transit.walkFrom];
      }
      if (plan.from) markers.push({ at: plan.from.position, kind: 'from', label: `Départ : ${plan.from.label}` });
      if (plan.to) markers.push({ at: plan.to.position, kind: 'to', label: `Arrivée : ${plan.to.label}` });
      if (!fit && plan.from && plan.to) fit = [plan.from.position, plan.to.position];
    }
    return { lines, markers, fit };
  }, [outcome, selected]);

  // looking along the relief adds one marker on top; the lines and the view stay as they are
  const markers = useMemo(() => {
    const sel = outcome?.answer.ok ? outcome.answer.routes[selected] : undefined;
    const here = sel && inspected !== null ? alongLine(sel.coordinates, inspected) : null;
    return here ? [...baseMarkers, { at: here, kind: 'here' as const, label: 'Passage regardé sur le relief' }] : baseMarkers;
  }, [baseMarkers, inspected, outcome, selected]);

  useEffect(() => setInspected(null), [outcome, selected]);

  const works = useMemo(() => network?.works.map((w) => w.outline) ?? [], [network]);
  const routes = outcome?.answer.ok ? outcome.answer.routes : [];
  const walkLegs = !outcome?.answer.ok && !!outcome?.transit;
  // a trip after sunset is previewed on the night map, unless the person chose a base map
  const darkTrip = !!outcome && outcome.light.planned !== 'day';
  const basemap = mapStyle === 'auto' && darkTrip ? 'nuit' : mapStyle;
  const mapDark = basemap === 'nuit' || basemap === 'aerien' || (basemap === 'auto' && resolvedTheme(theme) === 'dark');

  if (!outcome) {
    return (
      <div className="home">
        <div className="home__main">
          <Greeting name={identity.name} />
          <Form runRef={run} />
        </div>
        <HomeAside run={run} />
      </div>
    );
  }

  return (
    <div className="planner-layout">
      <div className="planner-column">
        <h1 className="visually-hidden">Vos trajets à pied</h1>
        <Form runRef={run} />
        <button ref={toggle} type="button" className="btn btn--quiet btn--block map-toggle" aria-expanded={mapOpen} aria-controls="map-pane" onClick={() => setMapOpen(true)}>
          Voir les trajets sur la carte
        </button>
        <InspectContext.Provider value={setInspected}>
          <ResultsList />
        </InspectContext.Provider>
      </div>
      <div
        id="map-pane"
        className={`map-pane${mapOpen ? ' is-open' : ''}${mapOpen && outcome.answer.ok ? ' has-sheet' : ''}`}
        role={mapOpen ? 'dialog' : undefined}
        aria-modal={mapOpen || undefined}
        aria-label={mapOpen ? 'Carte des trajets' : undefined}
      >
        <button ref={closeMap} type="button" className="btn map-close" onClick={hideMap}>
          Revenir à la liste
        </button>
        <MapView label="Carte des trajets" lines={lines} markers={markers} works={works} pois={network?.pois} fit={fit} basemap={basemap} onBasemap={setMapStyle} />
        <MapLegend routes={routes.map((r) => ({ role: r.role, title: r.title }))} walkLegs={walkLegs} hasWorks={works.length > 0} night={darkTrip && basemap === 'nuit' && mapStyle === 'auto'} dark={mapDark} />
        {mapOpen && <MapSheet />}
      </div>
    </div>
  );
}

// the relief reports at pointer speed: the form and the list need not redraw for it
const ResultsList = memo(Results);

/** "Bonjour Adam, où allons-nous aujourd’hui ?": the name only when the person gave one. */
function Greeting({ name }: { name: string }) {
  const first = name.trim();
  return (
    <header className="greeting">
      <h1 className="greeting__title">{first ? `Bonjour ${first}, où allons-nous aujourd’hui ?` : 'Où allons-nous aujourd’hui ?'}</h1>
      <p className="greeting__lead">Le trajet à pied qui vous ressemble, à Lyon et Villeurbanne.</p>
    </header>
  );
}

/** A real trip for the example button: the climb that makes Lyon walks hard. */
const EXAMPLE: { from: Place; to: Place } = {
  from: { label: 'Place Bellecour', detail: 'Lyon 2e', position: [4.8327, 45.7588], kind: 'place' },
  to: { label: 'Place de la Croix-Rousse', detail: 'Lyon 4e', position: [4.8325, 45.7755], kind: 'place' },
};

/** What is around the form: today's light, saved places, recent trips, an example, the map. */
function HomeAside({ run }: { run: MutableRefObject<Run | null> }) {
  const { places, recents, keepHistory, personal, setPersonal, plan, network, mapStyle, setMapStyle } = useStore();
  const [map, setMap] = useState(false);
  const now = new Date();
  const sun = sunTimes(now);
  const phase = lightPhase(now);
  const go = (from: Place | null, to: Place) => run.current?.({ ...plan, from: from ?? plan.from, to }, 'now');

  return (
    <aside className="home__aside" aria-label="Pour commencer">
      {personal.onboarding === 'never' && (
        <section className="invite" aria-labelledby="invite-title">
          <h2 id="invite-title">Un trajet à votre façon</h2>
          <p>Votre rythme, ce qui compte pour vous et vos besoins particuliers, en quatre questions. Tout reste sur cet appareil.</p>
          <div className="invite__actions">
            <a className="btn" href="#/bienvenue">
              Personnaliser
            </a>
            <button type="button" className="btn btn--quiet" onClick={() => setPersonal({ ...personal, onboarding: 'skipped' })}>
              Plus tard
            </button>
          </div>
        </section>
      )}

      <section className="today-card" aria-labelledby="today-title">
        <h2 id="today-title">Aujourd’hui à Lyon</h2>
        <p>
          Lever du soleil à {frTime(sun.sunrise)}, coucher à {frTime(sun.sunset)}.
          {phase === 'night' && ' Il fait nuit : les rues éclairées comptent davantage dans le calcul.'}
          {phase === 'twilight' && ' C’est le crépuscule : l’éclairage des rues compte déjà davantage.'}
        </p>
        <p className="hint">La météo de votre trajet est donnée avec les résultats.</p>
      </section>

      {places.length > 0 && (
        <section aria-labelledby="places-title">
          <h2 id="places-title" className="aside-title">
            Mes lieux
          </h2>
          <ul className="quick-list">
            {places.map((p) => (
              <li key={p.id}>
                <button type="button" className="quick" onClick={() => go(null, p.place)} disabled={!network}>
                  <span className="quick__name">{p.name}</span>
                  <span className="quick__detail">{p.place.label}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="hint">Le départ reste celui du formulaire.</p>
        </section>
      )}

      {keepHistory && recents.length > 0 && (
        <section aria-labelledby="recents-title">
          <h2 id="recents-title" className="aside-title">
            Trajets récents
          </h2>
          <ul className="quick-list">
            {recents.slice(0, 4).map((r) => (
              <li key={r.at}>
                <button type="button" className="quick" onClick={() => go(r.from, r.to)} disabled={!network}>
                  <span className="quick__name">{r.to.label}</span>
                  <span className="quick__detail">depuis {r.from.label}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="example-title">
        <h2 id="example-title" className="aside-title">
          Pour essayer
        </h2>
        <button type="button" className="quick quick--example" onClick={() => run.current?.({ ...plan, ...EXAMPLE }, 'now')} disabled={!network}>
          <span className="quick__name">De Bellecour à la Croix-Rousse</span>
          <span className="quick__detail">La montée qui fait la réputation des pentes</span>
        </button>
      </section>

      <section className="map-access" aria-labelledby="map-access-title">
        <h2 id="map-access-title" className="aside-title">
          La carte
        </h2>
        <button type="button" className="btn btn--quiet btn--block" aria-expanded={map} aria-controls="home-map" onClick={() => setMap((m) => !m)}>
          {map ? 'Masquer la carte' : 'Explorer la carte'}
        </button>
        {map && (
          <div id="home-map" className="map-wrap--inline">
            <MapView label="Carte de Lyon et Villeurbanne" pois={network?.pois} basemap={mapStyle} onBasemap={setMapStyle} />
          </div>
        )}
      </section>
    </aside>
  );
}

/**
 * On a phone, the map opens full screen with a sheet at the bottom: switch between the routes
 * and see the essentials without going back to the list.
 */
function MapSheet() {
  const { outcome, selected, setSelected } = useStore();
  const [expanded, setExpanded] = useState(false);
  const drag = useRef<number | null>(null);
  const dragged = useRef(false);
  if (!outcome?.answer.ok) return null;
  const routes = outcome.answer.routes;
  const route = routes[selected] ?? routes[0]!;
  return (
    <section className="map-sheet" data-expanded={expanded} aria-label="Trajets">
      <button
        type="button"
        className="map-sheet__handle"
        aria-expanded={expanded}
        aria-controls="map-sheet-more"
        onClick={() => {
          // a swipe already chose; the click that follows it changes nothing
          if (dragged.current) dragged.current = false;
          else setExpanded((e) => !e);
        }}
        onPointerDown={(e) => {
          drag.current = e.clientY;
          dragged.current = false;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerUp={(e) => {
          if (drag.current === null) return;
          const dy = e.clientY - drag.current;
          drag.current = null;
          if (Math.abs(dy) > 24) {
            dragged.current = true;
            setExpanded(dy < 0);
          }
        }}
      >
        <span className="map-sheet__grip" aria-hidden="true" />
        {expanded ? 'Moins de détails' : 'Plus de détails'}
      </button>
      {routes.length > 1 && (
        <div className="map-sheet__switch" role="group" aria-label="Choisir le trajet">
          {routes.map((r, i) => (
            <button key={r.id} type="button" aria-pressed={i === selected} onClick={() => setSelected(i)}>
              <RouteSwatch role={r.role} width={22} />
              <span>{r.title}</span>
              <b>{fmtDuration(r.duration)}</b>
            </button>
          ))}
        </div>
      )}
      <div className="map-sheet__summary">
        <p className="map-sheet__title">
          <RouteSwatch role={route.role} />
          {route.title}, {fmtDuration(route.duration)}, {fmtDist(route.length)}
        </p>
        <Score route={route} detailed={false} compact />
        <a className="btn btn--block map-sheet__go" href={`#/guidage/${selected}`}>
          Démarrer
        </a>
      </div>
      <div id="map-sheet-more" hidden={!expanded}>
        {route.warnings.length > 0 && (
          <ul className="warnings" aria-label="Points à vérifier">
            {route.warnings.slice(0, 4).map((w) => (
              <li key={w.text}>{w.text}</li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

/** The legend names the routes exactly as the cards do: one name per route, everywhere. */
function MapLegend({ routes, walkLegs, hasWorks, night, dark }: { routes: { role: 'best' | 'fastest' | 'alternative'; title: string }[]; walkLegs: boolean; hasWorks: boolean; night: boolean; dark: boolean }) {
  if (routes.length === 0 && !walkLegs) return null;
  return (
    <div className="map-legend" data-dark={dark || undefined} aria-hidden="true">
      <ul>
        {routes.map((r) => (
          <li key={r.title} className="map-legend__route">
            <RouteSwatch role={r.role} width={28} />
            {r.title}
          </li>
        ))}
        {walkLegs && (
          <li>
            <RouteSwatch role="best" pattern="dot" width={28} />
            Marche vers et depuis l’arrêt
          </li>
        )}
        {hasWorks && (
          <li className="map-legend__extra">
            <i className="map-legend__works" />
            Chantier en cours
          </li>
        )}
        <li className="map-legend__extra map-legend__note">Équipements et arrêts visibles en zoomant</li>
        {night && <li className="map-legend__extra map-legend__note">Carte de nuit : trajet après le coucher du soleil</li>}
      </ul>
    </div>
  );
}

const Form = memo(PlannerForm);

/** Modes for moving with a constraint: never hidden from the form. */
const MOVING_NEEDS = ['poussette', 'fauteuil', 'mobilite-reduite'];

function whenText(when: When, plan: Plan): string {
  if (when === 'now') return 'Partir maintenant';
  const day = plan.date === nowPlan().date ? 'aujourd’hui' : `le ${frDate(plan.date)}`;
  return `${when === 'depart' ? 'Partir' : 'Arriver'} ${day} à ${plan.time.replace(':', '\u00a0h\u00a0')}`;
}

function PlannerForm({ runRef }: { runRef: MutableRefObject<Run | null> }) {
  const {
    plan,
    setPlan,
    when,
    setWhen,
    profiles,
    shownModes,
    activeProfile,
    effective,
    setActiveProfileId,
    personal,
    context,
    setContext,
    reports,
    outcome,
    setOutcome,
    network,
    networkError,
    addRecent,
    places,
    setPlaces,
    notify,
  } = useStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; field?: string; code?: 'past' } | null>(null);
  const [editing, setEditing] = useState(false);
  const [pickMode, setPickMode] = useState(false);
  const modeToggle = useRef<HTMLButtonElement>(null);
  const [pickWhen, setPickWhen] = useState(when !== 'now');
  const fromField = useRef<AddressHandle>(null);
  const toField = useRef<AddressHandle>(null);
  const dateField = useRef<HTMLInputElement>(null);
  const editBtn = useRef<HTMLButtonElement>(null);
  const restored = useRef<LastTrip | null>(null);
  const compact = !!outcome && !editing;

  // a reload in the same tab brings the last trip back
  useEffect(() => {
    if (outcome) return;
    try {
      const raw = sessionStorage.getItem(LAST_KEY);
      if (!raw) return;
      const last = JSON.parse(raw) as LastTrip;
      restored.current = last;
      setPlan(last.plan);
      setWhen(last.when);
    } catch {
      /* ignore a damaged entry */
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!network || !restored.current) return;
    const last = restored.current;
    restored.current = null;
    void go(last.plan, last.when, false);
  }, [network]); // eslint-disable-line react-hooks/exhaustive-deps

  // results follow the mode, the person's needs and this trip's settings: no stale routes after a change
  const settingsKey = JSON.stringify([effective, context]);
  const tried = useRef<string | null>(null);
  useEffect(() => {
    if (!outcome || busy) return;
    if (JSON.stringify([outcome.profile, outcome.context]) === settingsKey) return;
    if (tried.current === settingsKey) return; // already tried and failed: wait for the person
    tried.current = settingsKey;
    void go(outcome.plan, outcome.when ?? when, false);
  }, [settingsKey, busy, outcome]); // eslint-disable-line react-hooks/exhaustive-deps

  runRef.current = (p, w) => {
    if (busy || !network) return;
    setPlan(p);
    setWhen(w);
    void go(p, w, true);
  };

  function effectivePlan(p: Plan, w: When): Plan {
    return w === 'now' ? { ...p, ...nowPlan(), from: p.from, to: p.to, mode: 'depart' } : { ...p, mode: w };
  }

  const runId = useRef(0);
  async function go(p: Plan, w: When, moveFocus: boolean) {
    const id = ++runId.current;
    setError(null);
    setBusy(true);
    try {
      // a limit loosened for one trip never carries over to another (review R-002)
      let ctx = context;
      if (ctx.relax && ctx.relax.trip !== tripKey(p)) {
        ctx = { ...ctx, relax: undefined };
        setContext(ctx);
      }
      const res = await runPlan(effectivePlan(p, w), activeProfile, effective, ctx, reports);
      if (id !== runId.current) return; // a newer search has started: its answer wins
      if (res.ok) {
        setOutcome({ ...res.outcome, when: w });
        // a re-run after a setting change keeps the form open, so a second box can be ticked straight after
        if (moveFocus) setEditing(false);
        if (p.from && p.to) addRecent({ at: new Date().toISOString(), from: p.from, to: p.to, modeId: activeProfile.id });
        try {
          sessionStorage.setItem(LAST_KEY, JSON.stringify({ plan: p, when: w } satisfies LastTrip));
        } catch {
          /* private mode: the trip just won't survive a reload */
        }
      } else {
        setError({ message: res.message, field: res.field, code: res.code });
        if (res.field === 'time') setPickWhen(true);
        if (moveFocus) focusField(res.field);
      }
    } catch (err) {
      if (id !== runId.current) return;
      setError({ message: `Le calcul a échoué : ${(err as Error).message}. Rechargez la page puis réessayez.` });
    } finally {
      if (id === runId.current) setBusy(false);
    }
  }

  function focusField(field?: string) {
    window.setTimeout(() => {
      if (field === 'from') fromField.current?.focus();
      else if (field === 'to') toField.current?.focus();
      else if (field === 'time') dateField.current?.focus();
    }, 0);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);
    // text typed but no suggestion chosen: take the first suggestion
    const from = await fromField.current?.commit();
    const to = await toField.current?.commit();
    setBusy(false);
    const typedText = (f: typeof fromField) => !!f.current?.typed();
    if (!from) {
      setError({ message: typedText(fromField) ? 'Aucun lieu trouvé pour ce départ : essayez une autre orthographe, une rue ou un arrêt proche.' : 'Indiquez un point de départ : adresse, lieu ou arrêt.', field: 'from' });
      return focusField('from');
    }
    if (!to) {
      setError({ message: typedText(toField) ? 'Aucun lieu trouvé pour cette arrivée : essayez une autre orthographe, une rue ou un arrêt proche.' : 'Indiquez une destination : adresse, lieu ou arrêt.', field: 'to' });
      return focusField('to');
    }
    const p = { ...plan, from, to };
    setPlan(p);
    await go(p, when, true);
  }

  function leaveNow() {
    if (busy) return;
    setWhen('now');
    setPickWhen(false);
    if (plan.from && plan.to) void go(plan, 'now', true);
  }

  function keepDestination() {
    const to = outcome?.plan.to;
    if (!to) return;
    if (places.some((p) => p.place.label === to.label)) return notify(`« ${to.label} » est déjà dans vos lieux.`);
    setPlaces([...places, { id: crypto.randomUUID(), name: to.label, place: to }]);
    notify(`« ${to.label} » est ajouté à vos lieux, sur cet appareil. Renommez-le dans Mon espace.`);
  }

  // the modes for moving with a constraint are always offered, whatever the person chose to show
  const modes = profiles.filter((p) => !MOVING_NEEDS.includes(p.id) && (shownModes.includes(p.id) || p.id === activeProfile.id));
  const needModes = profiles.filter((p) => MOVING_NEEDS.includes(p.id));
  const todayCount = [context.tired, context.needBreaks, context.livelyStreets, context.avoidSteps].filter(Boolean).length;
  const needs = needsText(personal);

  if (compact && outcome) {
    const kept = !!outcome.plan.to && places.some((p) => p.place.label === outcome.plan.to!.label);
    return (
      <section className="trip-summary" aria-label="Votre recherche">
        <p className="trip-summary__route">
          <span className="trip-summary__dot" aria-hidden="true" />
          <span>
            <span className="visually-hidden">De </span>
            {outcome.plan.from?.label}
          </span>
          <span className="trip-summary__line" aria-hidden="true" />
          <span className="trip-summary__end" aria-hidden="true" />
          <span className="trip-summary__to">
            <span className="visually-hidden">à </span>
            {outcome.plan.to?.label}
          </span>
        </p>
        <p className="trip-summary__meta">
          {whenText(outcome.when ?? 'now', outcome.plan)}, mode {outcome.mode.label}
          {todayCount > 0 ? `, ${todayCount} réglage${todayCount > 1 ? 's' : ''} pour ce trajet` : ''}
        </p>
        <div className="trip-summary__actions">
          <button
            ref={editBtn}
            type="button"
            className="btn btn--quiet btn--small"
            onClick={() => {
              setEditing(true);
              window.setTimeout(() => toField.current?.focus(), 0);
            }}
          >
            Modifier le trajet
          </button>
          {!kept && (
            <button type="button" className="btn btn--quiet btn--small" onClick={keepDestination}>
              Garder cette destination
            </button>
          )}
        </div>
        {busy && (
          <p className="hint" role="status">
            Nouveau calcul en cours…
          </p>
        )}
      </section>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="planner-form">
      {networkError && <p className="status status--warn">Le réseau piéton n’a pas pu être chargé ({networkError}). Vérifiez votre connexion puis rechargez la page.</p>}
      <div className="trip-card">
        <AddressField label="Départ" value={plan.from} onChange={(from) => setPlan({ ...plan, from })} invalid={error?.field === 'from'} errorId="plan-error" allowMyPosition handle={fromField} onType={() => error?.field === 'from' && setError(null)} />
        <button
          type="button"
          className="btn btn--quiet icon-btn swap-btn"
          onClick={() => setPlan({ ...plan, from: plan.to, to: plan.from })}
          aria-label="Inverser départ et arrivée"
          title="Inverser départ et arrivée"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M7 4v16M7 4 3.5 7.5M7 4l3.5 3.5M17 20V4M17 20l-3.5-3.5M17 20l3.5-3.5" />
          </svg>
        </button>
        <AddressField label="Arrivée" value={plan.to} onChange={(to) => setPlan({ ...plan, to })} invalid={error?.field === 'to'} errorId="plan-error" handle={toField} onType={() => error?.field === 'to' && setError(null)} />
      </div>

      <div className="setting">
        <div className="setting__row">
          <span className="setting__icon" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <circle cx="12" cy="12" r="8.5" />
              <path d="M12 7.5V12l3 2" />
            </svg>
          </span>
          <span className="setting__value" id="when-value">
            {whenText(when, plan)}
          </span>
          <button type="button" className="link-btn" aria-expanded={pickWhen} aria-controls="when-box" aria-describedby="when-value" onClick={() => setPickWhen((o) => !o)}>
            {pickWhen ? 'Fermer' : 'Modifier'}
            <span className="visually-hidden"> l’heure de départ</span>
          </button>
        </div>
        {pickWhen && (
          <fieldset id="when-box" className="setting__box">
            <legend className="visually-hidden">Quand partez-vous ?</legend>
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
                  <input
                    ref={dateField}
                    id="plan-date"
                    type="date"
                    value={plan.date}
                    onChange={(e) => setPlan({ ...plan, date: e.target.value })}
                    aria-invalid={error?.field === 'time' || undefined}
                    aria-describedby={error?.field === 'time' ? 'plan-error' : undefined}
                  />
                </div>
                <div>
                  <label htmlFor="plan-time">Heure</label>
                  <input
                    id="plan-time"
                    type="time"
                    value={plan.time}
                    onChange={(e) => setPlan({ ...plan, time: e.target.value })}
                    aria-invalid={error?.field === 'time' || undefined}
                    aria-describedby={error?.field === 'time' ? 'plan-error' : undefined}
                  />
                </div>
              </div>
            )}
          </fieldset>
        )}
      </div>

      <div className="setting">
        <div className="setting__row">
          <span className="setting__icon setting__icon--mode" aria-hidden="true">
            <ProfileIcon id={activeProfile.id} size={22} />
          </span>
          <span className="setting__value" id="mode-value">
            <span className="setting__label">Mode</span> {activeProfile.label}
          </span>
          <button ref={modeToggle} type="button" className="link-btn" aria-expanded={pickMode} aria-controls="mode-box" aria-describedby="mode-value" onClick={() => setPickMode((o) => !o)}>
            {pickMode ? 'Fermer' : 'Modifier'}
            <span className="visually-hidden"> le mode</span>
          </button>
        </div>
        {pickMode && (
          <fieldset id="mode-box" className="setting__box">
            <legend className="visually-hidden">Mode de déplacement</legend>
            <div className="tiles">
              {modes.map((p) => (
                <label className="tile" key={p.id}>
                  <input
                    type="radio"
                    name="profile"
                    value={p.id}
                    checked={activeProfile.id === p.id}
                    onChange={() => setActiveProfileId(p.id)}
                    onClick={(e) => {
                      // A pointer choice closes the list; arrow keys (detail 0) only move the choice.
                      if (e.detail > 0) {
                        setPickMode(false);
                        modeToggle.current?.focus();
                      }
                    }}
                  />
                  <span>
                    <ProfileIcon id={p.id} />
                    {p.label}
                  </span>
                </label>
              ))}
            </div>
            <p className="mode-group" id="mode-needs-title">Pour se déplacer avec une contrainte</p>
            <div className="tiles" role="group" aria-labelledby="mode-needs-title">
              {needModes.map((p) => (
                <label className="tile" key={p.id}>
                  <input
                    type="radio"
                    name="profile"
                    value={p.id}
                    checked={activeProfile.id === p.id}
                    onChange={() => setActiveProfileId(p.id)}
                    onClick={(e) => {
                      // A pointer choice closes the list; arrow keys (detail 0) only move the choice.
                      if (e.detail > 0) {
                        setPickMode(false);
                        modeToggle.current?.focus();
                      }
                    }}
                  />
                  <span>
                    <ProfileIcon id={p.id} />
                    {p.label}
                  </span>
                </label>
              ))}
            </div>
            <p className="hint profile-desc">
              <a href="#/espace">Gérer mes modes</a> : en afficher d’autres, les régler.
            </p>
          </fieldset>
        )}
        <p className="hint setting__note">{activeProfile.description}</p>
        {needs && (
          <p className="hint setting__note">
            Toujours appliqué : {needs}. <a href="#/espace">Mes besoins</a>
          </p>
        )}
      </div>

      <details className="today" open={todayCount > 0 || undefined}>
        <summary>
          <span className="today__label">Pour ce trajet seulement</span>
          {todayCount > 0 && <span className="chip">{todayCount} choisi{todayCount > 1 ? 's' : ''}</span>}
        </summary>
        <fieldset>
          <legend className="visually-hidden">Réglages pour ce trajet</legend>
          <label className="check">
            <input type="checkbox" checked={context.tired} onChange={(e) => setContext({ ...context, tired: e.target.checked })} />
            <span>Plus fatigué que d’habitude : moins de montée</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={context.needBreaks} onChange={(e) => setContext({ ...context, needBreaks: e.target.checked })} />
            <span>Besoin de pauses : des bancs sur le chemin</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={context.livelyStreets} onChange={(e) => setContext({ ...context, livelyStreets: e.target.checked })} />
            <span>Préférer des rues fréquentées et éclairées</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={!!context.avoidSteps} onChange={(e) => setContext({ ...context, avoidSteps: e.target.checked })} />
            <span>Éviter les marches et les pavés aujourd’hui</span>
          </label>
        </fieldset>
      </details>

      <div className="submit-bar">
        {error && (
          <div className="error" role="alert">
            <p id="plan-error">{error.message}</p>
            {error.code === 'past' && (
              <button type="button" className="btn btn--small" onClick={leaveNow}>
                Partir maintenant
              </button>
            )}
          </div>
        )}
        <button type="submit" className="btn btn--block btn--go" disabled={busy || (!network && !networkError)}>
          {busy ? 'Calcul en cours…' : !network && !networkError ? 'Chargement du réseau piéton…' : 'Trouver mon trajet'}
        </button>
        {outcome && (
          <button
            type="button"
            className="link-btn submit-bar__cancel"
            onClick={() => {
              setEditing(false);
              window.setTimeout(() => editBtn.current?.focus(), 0);
            }}
          >
            Garder les trajets affichés
          </button>
        )}
      </div>
    </form>
  );
}

/** The person's permanent needs, in a few words, so it is clear they apply to every mode. */
function needsText(p: ReturnType<typeof useStore>['personal']): string {
  const out: string[] = [];
  if (p.rolling) out.push('en fauteuil roulant');
  if (p.constraints.stairs === 'forbid') out.push('sans escaliers');
  else if (p.constraints.stairs === 'avoid') out.push('escaliers évités');
  if (p.constraints.maxSlope !== null) out.push(`${p.rolling ? 'pente' : 'montée'} de ${p.constraints.maxSlope.toLocaleString('fr-FR')} % au plus`);
  if (!p.rolling && p.constraints.maxDown != null) out.push(`descente de ${p.constraints.maxDown.toLocaleString('fr-FR')} % au plus`);
  if (p.constraints.minSidewalk !== null) out.push(`trottoirs de ${p.constraints.minSidewalk.toLocaleString('fr-FR')} m au moins`);
  if (p.constraints.avoidRough) out.push('pavés évités');
  if (p.breaks) out.push('bancs sur le chemin');
  return out.join(', ');
}
