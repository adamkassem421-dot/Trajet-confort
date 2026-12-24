import { memo, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import type { LonLat } from '../../core/geo';
import { alongLine } from '../../core/geo';
import { fmtDist, fmtDuration } from '../../core/summary';
import { frDate, frTime } from '../../core/time';
import { lightPhase } from '../../services/daylight';
import type { Place } from '../../services/geocode';
import { AddressField, type AddressHandle } from '../components/AddressField';
import { ProfileIcon } from '../components/ProfileIcon';
import { tripKey } from '../components/NoRoute';
import { LazyMap as MapView, type MapLine, type MapMarker } from '../components/LazyMap';
import { InspectContext, Results, ROUTE_COLOURS } from '../components/Results';
import { Score } from '../components/Comfort';
import { ROUTE_PATTERN, RouteSwatch } from '../components/RouteSwatch';
import { runPlan } from '../plan';
import { loadLines, rideShape, type LinesFile } from '../../services/lines';
import { SHOW_MAP_EVENT } from '../components/TransitPanel';
import { SeasonNote } from '../components/SeasonNote';
import { resolvedTheme } from '../theme';
import { nowPlan, useStore, type Plan, type When } from '../store';

import { GUIDE_KEY, LAST_KEY, readSession, tripId, writeSession, type GuideResume, type LastTrip } from '../lastTrip';
import type { TripContext } from '../../core/profiles';
import { stricterThanAsked } from '../needsWords';

type Run = (p: Plan, w: When) => void;

export function Planner() {
  const { outcome, selected, network, mapStyle, setMapStyle, identity, theme, transitPick, transitFocus } = useStore();
  const [lineShapes, setLineShapes] = useState<LinesFile | null>(null);
  useEffect(() => {
    if (outcome?.transit && !lineShapes) void loadLines().then(setLineShapes);
  }, [outcome, lineShapes]);
  // a step of the TCL panel asks for the map: on a phone it opens over the list
  useEffect(() => {
    const show = () => {
      if (window.matchMedia('(max-width: 52rem)').matches) setMapOpen(true);
    };
    window.addEventListener(SHOW_MAP_EVENT, show);
    return () => window.removeEventListener(SHOW_MAP_EVENT, show);
  }, []);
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
        // one route on the map, the one shown in the results (R-003): no second line to decode
        const sel = answer.routes[selected];
        if (sel) lines.push({ coordinates: sel.coordinates, colour: ROUTE_COLOURS[sel.role], pattern: 'solid', selected: true });
        sel?.warnings.forEach((w) => w.at && markers.push({ at: w.at, kind: 'warn', label: w.text }));
        fit = (sel ? sel.coordinates : [])
          .concat([plan.from?.position, plan.to?.position].filter((p): p is LonLat => !!p));
      }
      // TCL (no walk at all, or faster than a long walk): the walks dotted, each ride on its real line
      // in its TCL colour, the stops marked; a step chosen in the panel centres the map on it (UX-021)
      const tv = outcome.transit ? ([outcome.transit, outcome.transit.alternative][transitPick] ?? outcome.transit) : null;
      if (tv && (!answer.ok || transitFocus)) {
        const rides = tv.option.legs.map((l) => rideShape(lineShapes, l.line, [l.board.lon, l.board.lat], [l.alight.lon, l.alight.lat]));
        if (answer.ok) lines.length = 0;
        lines.push({ coordinates: tv.walkTo, colour: ROUTE_COLOURS.best, pattern: 'dot', selected: true });
        rides.forEach((r) => lines.push({ coordinates: r.coordinates, colour: r.colour ?? ROUTE_COLOURS.best, pattern: r.exact ? 'solid' : 'dash', selected: true }));
        lines.push({ coordinates: tv.walkFrom, colour: ROUTE_COLOURS.best, pattern: 'dot', selected: true });
        tv.option.legs.forEach((l) => {
          markers.push({ at: [l.board.lon, l.board.lat], kind: 'stop', label: `Arrêt ${l.board.name} (${l.line})` });
          markers.push({ at: [l.alight.lon, l.alight.lat], kind: 'stop', label: `Arrêt ${l.alight.name} (${l.line})` });
        });
        const f = transitFocus;
        fit = !f ? [...tv.walkTo, ...rides.flatMap((r) => r.coordinates), ...tv.walkFrom] : f.kind === 'walk-to' ? tv.walkTo : f.kind === 'walk-from' ? tv.walkFrom : rides[f.leg]?.coordinates;
        if (!fit?.length) fit = [...tv.walkTo, ...tv.walkFrom];
      }
      if (plan.from) markers.push({ at: plan.from.position, kind: 'from', label: `Départ : ${plan.from.label}` });
      if (plan.to) markers.push({ at: plan.to.position, kind: 'to', label: `Arrivée : ${plan.to.label}` });
      if (!fit && plan.from && plan.to) fit = [plan.from.position, plan.to.position];
    }
    return { lines, markers, fit };
  }, [outcome, selected, transitPick, transitFocus, lineShapes]);

  // looking along the relief adds one marker on top; the lines and the view stay as they are
  const markers = useMemo(() => {
    const sel = outcome?.answer.ok ? outcome.answer.routes[selected] : undefined;
    const here = sel && inspected !== null ? alongLine(sel.coordinates, inspected) : null;
    return here ? [...baseMarkers, { at: here, kind: 'here' as const, label: 'Passage regardé sur le relief' }] : baseMarkers;
  }, [baseMarkers, inspected, outcome, selected]);

  useEffect(() => setInspected(null), [outcome, selected]);

  const works = useMemo(() => network?.works.map((w) => w.outline) ?? [], [network]);
  const routes = outcome?.answer.ok ? outcome.answer.routes : [];
  const walkLegs = !!outcome?.transit && (!outcome.answer.ok || !!transitFocus);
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
          Voir sur la carte
        </button>
        <InspectContext.Provider value={setInspected}>
          <ResultsList />
        </InspectContext.Provider>
      </div>
      <div
        id="map-pane"
        className={`map-pane${mapOpen ? ' is-open' : ''}${mapOpen && outcome.answer.ok && !walkLegs ? ' has-sheet' : ''}`}
        role={mapOpen ? 'dialog' : undefined}
        aria-modal={mapOpen || undefined}
        aria-label={mapOpen ? 'Carte des trajets' : undefined}
      >
        <button ref={closeMap} type="button" className="btn map-close" onClick={hideMap}>
          Revenir à la liste
        </button>
        <MapView label="Carte des trajets" lines={lines} markers={markers} works={works} pois={network?.pois} fit={fit} basemap={basemap} onBasemap={setMapStyle} />
        <MapLegend routes={walkLegs ? [] : routes.filter((_, i) => i === selected).map((r) => ({ role: r.role, title: r.title }))} walkLegs={walkLegs} hasWorks={works.length > 0} night={darkTrip && basemap === 'nuit' && mapStyle === 'auto'} dark={mapDark} />
        {mapOpen && !walkLegs && <MapSheet />}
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

/** On a wide screen the home shows the map of Lyon beside the form. */
function useWide() {
  const query = '(min-width: 52.01rem)';
  const [wide, setWide] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => setWide(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return wide;
}

/** Beside the form: one note about the moment, saved places, recent trips, the map (R-003: less on screen). */
function HomeAside({ run }: { run: MutableRefObject<Run | null> }) {
  const { places, recents, keepHistory, plan, network, mapStyle, setMapStyle } = useStore();
  const [map, setMap] = useState(false);
  const wide = useWide();
  const phase = lightPhase(new Date());
  const go = (from: Place | null, to: Place) => run.current?.({ ...plan, from: from ?? plan.from, to }, 'now');

  return (
    <aside className="home__aside" aria-label="Raccourcis">
      {phase !== 'day' && (
        <p className="moment">
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" />
          </svg>
          {phase === 'night'
            ? 'Il fait nuit : le calcul préfère les rues éclairées, les grands axes et les rues où des bars ou des restaurants ouvrent en général à cette heure, et évite les passages. Ces indices viennent de la Métropole de Lyon et d’OpenStreetMap, sans le jour de la semaine, et peuvent manquer.'
            : 'C’est le crépuscule : l’éclairage des rues compte déjà davantage, sans rien à activer. L’éclairage vient d’OpenStreetMap et peut manquer.'}
        </p>
      )}
      <SeasonNote />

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
        </section>
      )}

      {keepHistory && recents.length > 0 && (
        <section aria-labelledby="recents-title">
          <h2 id="recents-title" className="aside-title">
            Trajets récents
          </h2>
          <ul className="quick-list">
            {recents.slice(0, 3).map((r) => (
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

      <section className="map-access" aria-label="La carte">
        {!wide && (
          <button type="button" className="link-btn map-access__toggle" aria-expanded={map} aria-controls="home-map" onClick={() => setMap((m) => !m)}>
            {map ? 'Masquer la carte' : 'Explorer la carte de Lyon'}
          </button>
        )}
        {(map || wide) && (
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
          Suivre le trajet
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
            Vers l’arrêt et depuis l’arrêt
          </li>
        )}
        {walkLegs && (
          <li>
            <i className="map-legend__stop" />
            Arrêt TCL, ligne à sa couleur officielle
          </li>
        )}
        {hasWorks && (
          <li className="map-legend__extra">
            <i className="map-legend__works" />
            Chantier en cours
          </li>
        )}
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
  const [pickWhen, setPickWhen] = useState(false);
  const [pickToday, setPickToday] = useState(false);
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
      if (last.context) setContext(last.context);
    } catch {
      /* ignore a damaged entry */
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!network || !restored.current) return;
    const last = restored.current;
    restored.current = null;
    void go(last.plan, last.when, false, last.context).then((ok) => {
      // « Reprendre le guidage » after a reload: the trip is back, so is the guidance
      const resume = readSession<GuideResume>(GUIDE_KEY);
      if (!resume?.pending) return;
      if (ok && resume.trip === tripId(last.plan)) location.hash = `#/guidage/${resume.index}`;
      // the trip could not be recalculated: no guidance opens later by surprise (verifier, GUIDE-004)
      else writeSession(GUIDE_KEY, { ...resume, pending: false });
    });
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
  async function go(p: Plan, w: When, moveFocus: boolean, ctxOverride?: TripContext): Promise<boolean> {
    const id = ++runId.current;
    setError(null);
    setBusy(true);
    try {
      // a limit loosened for one trip never carries over to another (review R-002)
      let ctx = ctxOverride ?? context;
      if (ctx.relax && ctx.relax.trip !== tripKey(p)) {
        ctx = { ...ctx, relax: undefined };
        setContext(ctx);
      }
      const res = await runPlan(effectivePlan(p, w), activeProfile, effective, ctx, reports);
      if (id !== runId.current) return false; // a newer search has started: its answer wins
      if (res.ok) {
        setOutcome({ ...res.outcome, when: w });
        // a re-run after a setting change keeps the form open, so a second box can be ticked straight after
        if (moveFocus) setEditing(false);
        if (p.from && p.to) addRecent({ at: new Date().toISOString(), from: p.from, to: p.to, modeId: activeProfile.id });
        try {
          sessionStorage.setItem(LAST_KEY, JSON.stringify({ plan: p, when: w, context: ctx } satisfies LastTrip));
          // a saved guidance step belongs to one trip only
          const g = readSession<GuideResume>(GUIDE_KEY);
          if (g && g.trip !== tripId(p)) writeSession(GUIDE_KEY, null);
        } catch {
          /* private mode: the trip just won't survive a reload */
        }
        return true;
      } else {
        setError({ message: res.message, field: res.field, code: res.code });
        if (res.field === 'time') setPickWhen(true);
        if (moveFocus) focusField(res.field);
      }
    } catch (err) {
      if (id !== runId.current) return false;
      setError({ message: `Le calcul a échoué : ${(err as Error).message}. Rechargez la page puis réessayez.` });
    } finally {
      if (id === runId.current) setBusy(false);
    }
    return false;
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
    notify(`« ${to.label} » est ajouté à vos lieux, sur cet appareil. Renommez-le dans Mon profil.`);
  }

  // the modes for moving with a constraint are always offered, whatever the person chose to show
  const modes = profiles.filter((p) => !MOVING_NEEDS.includes(p.id) && (shownModes.includes(p.id) || p.id === activeProfile.id));
  const needModes = profiles.filter((p) => MOVING_NEEDS.includes(p.id));
  const todayCount = [context.tired, context.needBreaks, context.livelyStreets, context.avoidSteps].filter(Boolean).length;
  const needs = needsText(personal);
  // the line never shows a limit that is not the one applied (wheelchair persona F1, PERS-009)
  const stricter = stricterThanAsked(personal, effective.constraints);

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

      {/* R-003: three plain options on one row instead of three boxes; each opens its own panel */}
      <div className="trip-options">
        <button type="button" className="option-pill" aria-expanded={pickWhen} aria-controls="when-box" onClick={() => { setPickWhen((o) => !o); setPickMode(false); setPickToday(false); }}>
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <circle cx="12" cy="12" r="8.5" />
            <path d="M12 7.5V12l3 2" />
          </svg>
          <span>{whenText(when, plan)}</span>
          <span className="visually-hidden"> : modifier l’heure de départ</span>
        </button>
        <button ref={modeToggle} type="button" className="option-pill" aria-expanded={pickMode} aria-controls="mode-box" onClick={() => { setPickMode((o) => !o); setPickWhen(false); setPickToday(false); }}>
          <ProfileIcon id={activeProfile.id} size={18} />
          <span>{activeProfile.label}</span>
          <span className="visually-hidden"> : modifier le mode</span>
        </button>
        <button type="button" className="option-pill" aria-expanded={pickToday} aria-controls="today-box" onClick={() => { setPickToday((o) => !o); setPickWhen(false); setPickMode(false); }}>
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
            <circle cx="16" cy="7" r="2" />
            <circle cx="10" cy="17" r="2" />
          </svg>
          <span>Pour ce trajet{todayCount > 0 ? ` (${todayCount})` : ''}</span>
          <span className="visually-hidden"> seulement : réglages</span>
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
              <div className="field-row" style={{ marginTop: 'var(--space-8)' }}>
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
              <a href="#/profil">Gérer mes modes</a> : en afficher d’autres, les régler.
            </p>
          </fieldset>
        )}
      {pickToday && (
        <fieldset id="today-box" className="setting__box today">
          <legend>Pour ce trajet seulement</legend>
          <label className="check">
            <input type="checkbox" checked={context.tired} onChange={(e) => setContext({ ...context, tired: e.target.checked })} />
            <span>Plus fatigué que d’habitude : moins de montée</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={context.needBreaks} onChange={(e) => setContext({ ...context, needBreaks: e.target.checked })} />
            <span>Besoin de pauses : des bancs sur le chemin</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={context.livelyStreets} onChange={(e) => setContext({ ...context, livelyStreets: e.target.checked })} aria-describedby="lively-hint" />
            <span>Préférer les rues ouvertes à la circulation, plutôt que passages et sentiers</span>
          </label>
          {/* the number of passers-by is not measured: only the kind of street is known (persona nuit N1) */}
          <p id="lively-hint" className="hint field--indent">
            Le nombre de passants n’est pas mesuré : nous nous fondons sur le type de rue.
          </p>
          <label className="check">
            <input type="checkbox" checked={!!context.avoidSteps} onChange={(e) => setContext({ ...context, avoidSteps: e.target.checked })} />
            <span>Éviter les marches et les pavés aujourd’hui</span>
          </label>
        </fieldset>
      )}
      {needs && (
        <p className="hint trip-needs">
          Toujours appliqué : {needs}.
          {stricter && ` Le mode « ${activeProfile.label} » applique ${stricter}, plus prudent.`} <a href="#/profil">Mon profil</a>
        </p>
      )}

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
