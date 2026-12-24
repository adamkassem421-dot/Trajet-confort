import { useEffect, useMemo, useRef, useState } from 'react';
import type { LonLat } from '../../core/geo';
import { checkPosition, checkTime, END_KEY, matchRoute, walkedSummary, type PositionCheck, type TimeCheck, type TripEnd } from '../../core/guidance';
import { poisAlong } from '../../core/nearby';
import { fmtDist, fmtDuration, type RouteSummary } from '../../core/summary';
import { frTime, schedule } from '../../core/time';
import { OffRouteDetector, RouteTracker } from '../../core/tracking';
import { recordPace } from '../../services/community';
import { load, save } from '../../services/storage';
import { LazyMap as MapView, type MapMarker } from '../components/LazyMap';
import { ROUTE_COLOURS } from '../components/Results';
import { RouteSwatch } from '../components/RouteSwatch';
import { runPlan } from '../plan';
import { nowPlan, useStore } from '../store';
import { GUIDE_KEY, LAST_KEY, readSession, tripId, writeSession, type GuideResume, type LastTrip } from '../lastTrip';

/**
 * check: the questions asked before GPS guidance (time, position)
 * running: GPS guidance; steps: the steps without GPS; done: the end screen
 */
type Phase = 'ready' | 'checking' | 'ask-time' | 'ask-position' | 'running' | 'steps' | 'done' | 'denied' | 'unavailable';

const ANNOUNCE_AHEAD = 30; // m before a step
const WARN_AHEAD = 50; // m before a point to check

interface Settings {
  voice: boolean;
}

export function GuidancePage({ index }: { index: number }) {
  const { outcome } = useStore();
  const answer = outcome?.answer;
  const route = answer?.ok ? answer.routes[index] : undefined;
  if (!outcome || !route) {
    // after a reload the trip is gone from memory, but this tab still knows it: offer to resume
    const last = readSession<LastTrip>(LAST_KEY);
    if (last?.plan.from && last.plan.to) {
      const saved = readSession<GuideResume>(GUIDE_KEY);
      const resume = saved?.trip === tripId(last.plan) ? saved : null;
      return (
        <div className="page">
          <h1>Guidage</h1>
          <p>
            La page a été rechargée. Votre trajet {last.plan.from.label} <span aria-hidden="true">→</span>
            <span className="visually-hidden"> jusqu’à </span> {last.plan.to.label} va être recalculé
            {resume?.index === index ? `, puis vous reprendrez à l’étape ${resume.step + 1}` : ''}.
          </p>
          <p>
            <button
              type="button"
              className="btn btn--go"
              onClick={() => {
                writeSession(GUIDE_KEY, { index, step: resume?.index === index ? resume.step : 0, pending: true, trip: tripId(last.plan) } satisfies GuideResume);
                location.hash = '#/';
              }}
            >
              Reprendre le guidage
            </button>{' '}
            <a className="btn btn--quiet" href="#/">
              Chercher un autre trajet
            </a>
          </p>
        </div>
      );
    }
    return (
      <div className="page">
        <h1>Guidage</h1>
        <p>
          Choisissez d’abord un trajet. <a href="#/">Chercher un trajet</a>
        </p>
      </div>
    );
  }
  return <Guide key={route.id + outcome.computedAt} route={route} index={index} />;
}

function Guide({ route, index }: { route: RouteSummary; index: number }) {
  const store = useStore();
  const outcome = store.outcome!;
  const tracker = useMemo(() => new RouteTracker(route.coordinates), [route]);
  const stepAlong = useMemo(() => route.steps.map((s) => tracker.alongOf(s.at)), [route, tracker]);
  const warnAlong = useMemo(() => route.warnings.map((w) => (w.at ? tracker.alongOf(w.at) : -1)), [route, tracker]);

  // older versions also kept a vibration setting: it is ignored (vibrations were removed)
  const [settings, setSettings] = useState<Settings>(() => ({ voice: load<Partial<Settings>>('guidance', { voice: true }).voice ?? true }));
  // resumed after a reload: back to the step-by-step view at the saved step; GPS and voice are never
  // restarted on their own
  const [resumed] = useState(() => {
    const r = readSession<GuideResume>(GUIDE_KEY);
    return r?.pending && r.index === index && r.trip === tripId(store.outcome?.plan) ? Math.min(r.step, route.steps.length - 1) : null;
  });
  const [phase, setPhase] = useState<Phase>(resumed !== null ? 'steps' : 'ready');
  const [end, setEnd] = useState<TripEnd | null>(null);
  const [timeCheck, setTimeCheck] = useState<Extract<TimeCheck, { minutes: number }> | null>(null);
  const [posCheck, setPosCheck] = useState<PositionCheck | null>(null);
  const [me, setMe] = useState<{ at: LonLat; accuracy: number } | null>(null);
  const [along, setAlong] = useState(0);
  const [offRoute, setOffRoute] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [bigMap, setBigMap] = useState(false);
  const [manualStep, setManualStep] = useState(resumed ?? 0);
  useEffect(() => {
    if (resumed !== null) store.notify('Trajet recalculé : vérifiez que l’étape en cours correspond à l’endroit où vous êtes.');
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (phase === 'steps') writeSession(GUIDE_KEY, { index, step: manualStep, trip: tripId(store.outcome?.plan) } satisfies GuideResume);
    else if (phase === 'done') writeSession(GUIDE_KEY, null);
  }, [phase, manualStep, index]);
  /** a passing GPS problem (timeout, no signal): guidance keeps waiting for the next fix */
  const [gpsTrouble, setGpsTrouble] = useState(false);

  const watchId = useRef<number | null>(null);
  /** false once the page is left: a late GPS answer or a late recalculation must do nothing (§12) */
  const alive = useRef(true);
  const wakeLock = useRef<{ release: () => Promise<void> } | null>(null);
  const announcedSteps = useRef(new Set<number>());
  const announcedWarnings = useRef(new Set<number>());
  const detector = useRef(new OffRouteDetector());
  const first = useRef<{ at: number; along: number } | null>(null);
  const last = useRef<{ at: number; along: number } | null>(null);
  const alongRef = useRef(0);
  const offRef = useRef(false);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const panel = useRef<HTMLDivElement>(null);
  const stepBox = useRef<HTMLDivElement>(null);

  useEffect(() => {
    save('guidance', settings);
  }, [settings]);
  useEffect(() => {
    // after a reroute from the person's own position, keep guiding without asking again
    // the change is said by the new guide: the old one is unmounted, which cuts its voice
    const auto = sessionStorage.getItem('ttc:autostart');
    if (auto) {
      sessionStorage.removeItem('ttc:autostart');
      void startGps(auto === '1' ? '' : auto);
    }
    alive.current = true;
    return () => {
      alive.current = false;
      // leaving the page while guided: the trip is abandoned, never counted as walked
      if (phaseRef.current === 'running') store.endRecent('abandoned');
      stop();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // each question and the end screen take the focus, so a screen reader hears them
    if (['ask-time', 'ask-position', 'done', 'denied', 'unavailable'].includes(phase)) panel.current?.focus();
    // the button that led here disappears: put the focus on the first step, never on the page body (GUIDE-001)
    if (phase === 'steps') stepBox.current?.focus();
  }, [phase]);

  function say(text: string) {
    setAnnouncement(text);
    if (settingsRef.current.voice && 'speechSynthesis' in window) {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'fr-FR';
      speechSynthesis.speak(u);
    }
  }

  function stop() {
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null;
    void wakeLock.current?.release().catch(() => undefined);
    wakeLock.current = null;
    if ('speechSynthesis' in window) speechSynthesis.cancel();
  }

  /**
   * Shows a recalculated trip: the route of the same kind as the one chosen, never silently
   * the first one, and says what changed. `remaining` is what was left of the chosen route.
   */
  function guideRecalculated(next: NonNullable<typeof store.outcome>, remaining: number, autostart: boolean) {
    const routes = next.answer.ok ? next.answer.routes : [];
    const m = matchRoute({ ...route, duration: remaining }, routes);
    if (autostart) sessionStorage.setItem('ttc:autostart', m.change || '1');
    store.setOutcome({ ...next, when: 'now' });
    location.hash = `#/guidage/${Math.max(0, m.index)}`;
    store.notify(m.change);
    return m.change;
  }

  /* ---------- before starting: the time, then the position ---------- */

  function begin() {
    const planned = outcome.when && outcome.when !== 'now';
    if (planned) {
      const sched = schedule(outcome.plan.mode, new Date(outcome.requestedInstant), route.duration);
      const t = checkTime(sched.departure, new Date());
      if (t.kind !== 'on-time') {
        setTimeCheck(t);
        setPhase('ask-time');
        return;
      }
    }
    void checkWhere();
  }

  async function leaveNow() {
    // the conditions (light, weather, works) are those of now: plan again before guiding
    setBusy(true);
    const plan = { ...outcome.plan, ...nowPlan(), from: outcome.plan.from, to: outcome.plan.to, mode: 'depart' as const };
    const res = await runPlan(plan, outcome.mode, outcome.profile, outcome.context, store.reports);
    if (!alive.current) return;
    setBusy(false);
    if (res.ok && res.outcome.answer.ok) {
      guideRecalculated(res.outcome, route.duration, false);
    } else {
      store.notify(res.ok ? 'Pas de trajet à pied adapté pour un départ maintenant.' : res.message);
      location.hash = '#/';
    }
  }

  async function checkWhere() {
    if (!('geolocation' in navigator)) {
      setPhase('unavailable');
      return;
    }
    setPhase('checking');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        // the person may have chosen « Suivre les étapes » or left meanwhile
        if (!alive.current || phaseRef.current !== 'checking') return;
        const at: LonLat = [pos.coords.longitude, pos.coords.latitude];
        setMe({ at, accuracy: pos.coords.accuracy });
        const bbox = store.network?.area.bbox ?? [4.77, 45.70, 4.92, 45.81];
        const c = checkPosition(at, pos.coords.accuracy, route.coordinates[0]!, bbox);
        if (c.kind === 'near') void startGps();
        else {
          setPosCheck(c);
          setPhase('ask-position');
        }
      },
      (err) => {
        if (!alive.current || phaseRef.current !== 'checking') return;
        setPhase(err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 },
    );
  }

  async function fromHere() {
    if (!me) return;
    setBusy(true);
    const plan = { ...outcome.plan, ...nowPlan(), to: outcome.plan.to, mode: 'depart' as const, from: { label: 'Ma position', detail: '', position: me.at, kind: 'my-position' as const } };
    const res = await runPlan(plan, outcome.mode, outcome.profile, outcome.context, store.reports);
    if (!alive.current) return;
    setBusy(false);
    if (res.ok && res.outcome.answer.ok) {
      guideRecalculated(res.outcome, route.duration, true);
    } else {
      store.notify('Pas de trajet adapté depuis votre position. Rejoignez le départ prévu ou suivez les étapes.');
    }
  }

  /* ---------- GPS guidance ---------- */

  async function startGps(before = '') {
    if (!('geolocation' in navigator)) {
      setPhase('unavailable');
      return;
    }
    setPhase('running');
    say(`${before ? `${before} ` : ''}${route.steps[0]?.instruction ?? 'C’est parti.'}`);
    try {
      const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
      wakeLock.current = (await nav.wakeLock?.request('screen')) ?? null;
    } catch {
      /* the screen may switch off: guidance continues with the voice */
    }
    watchId.current = navigator.geolocation.watchPosition(onFix, onGpsError, { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
  }

  function onFix(pos: GeolocationPosition) {
    if (watchId.current === null) return; // a fix already on its way when guidance stopped
    const at: LonLat = [pos.coords.longitude, pos.coords.latitude];
    const accuracy = pos.coords.accuracy;
    setMe({ at, accuracy });
    setGpsTrouble((was) => {
      if (was) window.setTimeout(() => watchId.current !== null && say('Position retrouvée.'), 0);
      return false;
    });
    const p = tracker.locate(at, alongRef.current);
    const isOff = detector.current.update(p.offset, accuracy);
    if (isOff && !offRef.current) say('Vous avez quitté le trajet prévu.');
    offRef.current = isOff;
    setOffRoute(isOff);
    if (isOff) return;
    // never move backwards by GPS noise of a few metres
    const a = Math.max(p.along, alongRef.current - 15);
    alongRef.current = a;
    setAlong(a);
    if (!first.current) first.current = { at: pos.timestamp, along: a };
    last.current = { at: pos.timestamp, along: a };

    stepAlong.forEach((d, i) => {
      if (i === 0 || announcedSteps.current.has(i)) return;
      if (d - a <= ANNOUNCE_AHEAD) {
        announcedSteps.current.add(i);
        const s = route.steps[i]!;
        if (s.kind !== 'arrive') say(s.instruction);
      }
    });
    warnAlong.forEach((d, i) => {
      if (d < 0 || announcedWarnings.current.has(i)) return;
      if (d - a <= WARN_AHEAD && d - a > -10) {
        announcedWarnings.current.add(i);
        say(`Attention : ${route.warnings[i]!.text}`);
      }
    });
    if (tracker.length - a < 20) finish('arrived');
  }

  function onGpsError(err: GeolocationPositionError) {
    if (watchId.current === null) return;
    // only a refusal ends guidance; a timeout or a lost signal (tunnel, covered passage) is temporary
    if (err.code === err.PERMISSION_DENIED) {
      stop();
      setPhase('denied');
    } else {
      setGpsTrouble((was) => {
        if (!was) window.setTimeout(() => watchId.current !== null && say('Signal GPS perdu. Le guidage reprend dès que votre position revient.'), 0);
        return true;
      });
    }
  }

  async function reroute() {
    if (!me) return;
    setBusy(true);
    const plan = { ...outcome.plan, ...nowPlan(), to: outcome.plan.to, mode: 'depart' as const, from: { label: 'Ma position', detail: '', position: me.at, kind: 'my-position' as const } };
    const res = await runPlan(plan, outcome.mode, outcome.profile, outcome.context, store.reports);
    // ended or left while the new route was being computed: nothing to switch to
    if (!alive.current || phaseRef.current !== 'running') return;
    setBusy(false);
    if (res.ok && res.outcome.answer.ok) {
      stop();
      phaseRef.current = 'ready'; // not abandoned: guidance goes on with the new route
      const left = route.duration * Math.max(0, 1 - alongRef.current / Math.max(1, tracker.length));
      guideRecalculated(res.outcome, left, true);
    } else {
      say('Pas de nouveau trajet adapté depuis ici. Revenez sur le trajet prévu.');
    }
  }

  /** Ends the trip. Only a detected arrival counts the route as walked. */
  function finish(how: TripEnd) {
    stop();
    setConfirmEnd(false);
    setEnd(how);
    setPhase('done');
    store.endRecent(how);
    try {
      sessionStorage.setItem(END_KEY, how);
    } catch {
      /* the review page will just not know how the trip ended */
    }
    if (how === 'arrived') {
      say('Vous voilà à destination.');
      const s = walkedSummary(first.current, last.current);
      if (s && s.distance >= 300) recordPace({ at: new Date().toISOString(), kmh: s.distance / 1000 / (s.duration / 3600), meters: s.distance });
    }
  }

  /* ---------- view ---------- */

  const next = stepAlong.findIndex((d, i) => i > 0 && d > along + 5);
  const nextStep = next >= 0 ? route.steps[next] : undefined;
  const after = next >= 0 ? route.steps[next + 1] : undefined;
  // with GPS too, the step being walked is kept, so a reload can resume there (without GPS)
  const walkingStep = phase === 'running' ? Math.max(0, next - 1) : -1;
  useEffect(() => {
    if (walkingStep >= 0) writeSession(GUIDE_KEY, { index, step: walkingStep, trip: tripId(store.outcome?.plan) } satisfies GuideResume);
  }, [walkingStep, index]);
  const remaining = Math.max(0, tracker.length - along);
  const remainingTime = (route.duration * remaining) / Math.max(1, tracker.length);
  const progress = Math.min(100, Math.round((100 * along) / Math.max(1, tracker.length)));
  const upcoming = route.warnings.filter((_, i) => warnAlong[i]! > along - 10).slice(0, 2);
  const markers: MapMarker[] = [
    { at: route.coordinates[0]!, kind: 'from', label: 'Départ' },
    { at: route.coordinates.at(-1)!, kind: 'to', label: 'Arrivée' },
    ...(me ? [{ at: me.at, kind: 'me' as const, label: 'Ma position' }] : []),
  ];
  const fit = useMemo(() => (phase === 'running' && me ? [me.at] : route.coordinates), [me, route, phase]);
  const [confirmBack, setConfirmBack] = useState(false);
  const walked = phase === 'done' ? walkedSummary(first.current, last.current) : null;
  // guidance keeps its map readable: only the amenities along the route, no stops or monuments
  const alongPois = useMemo(() => (store.network ? poisAlong(route.coordinates, store.network.pois) : undefined), [store.network, route]);
  const basemap = store.mapStyle === 'auto' && outcome.light.planned !== 'day' ? 'nuit' : store.mapStyle;

  return (
    <div className={`guide${bigMap ? ' guide--big-map' : ''}`}>
      <div className="guide__panel">
        <p className="guide__back">
          <a
            href="#/"
            onClick={(e) => {
              // leaving a running guidance is confirmed, like ending it
              if (phaseRef.current === 'running' && !confirmBack) {
                e.preventDefault();
                setConfirmBack(true);
                return;
              }
              if (phaseRef.current === 'running') store.endRecent('abandoned');
              phaseRef.current = 'ready';
              stop();
            }}
          >
            {confirmBack ? 'Oui, arrêter le guidage et revenir aux trajets' : 'Revenir aux trajets'}
          </a>
          {confirmBack && (
            <button type="button" className="link-btn" onClick={() => setConfirmBack(false)}>
              Continuer le guidage
            </button>
          )}
        </p>
        <h1 className="guide__title">
          <RouteSwatch role={route.role} /> {route.title}
        </h1>
        <p className="hint">
          {outcome.plan.from?.label} → {outcome.plan.to?.label}, {fmtDist(route.length)}, {fmtDuration(route.duration)}
        </p>

        {phase === 'ready' && (
          <div className="guide__start">
            <p>Le guidage suit votre position et annonce chaque changement de direction à l’écran et, si vous le souhaitez, à voix haute.</p>
            <VoiceToggle settings={settings} setSettings={setSettings} />
            <button type="button" className="btn btn--block btn--go" onClick={begin}>
              Démarrer le guidage
            </button>
            <button type="button" className="btn btn--quiet btn--block" onClick={() => setPhase('steps')}>
              Suivre les étapes sans GPS
            </button>
          </div>
        )}

        {phase === 'checking' && (
          <p className="status" role="status">
            Recherche de votre position…
          </p>
        )}

        {phase === 'ask-time' && timeCheck && (
          <div className="ask" ref={panel} tabIndex={-1} role="group" aria-labelledby="ask-time-title">
            <h2 id="ask-time-title">{timeCheck.kind === 'early' ? 'Ce trajet est prévu plus tard' : 'L’heure prévue est passée'}</h2>
            <p>
              Départ prévu à {frTime(schedule(outcome.plan.mode, new Date(outcome.requestedInstant), route.duration).departure)},{' '}
              {timeCheck.kind === 'early' ? `dans ${fmtMinutes(timeCheck.minutes)}` : `il y a ${fmtMinutes(timeCheck.minutes)}`}. La lumière, la météo et les chantiers peuvent être différents maintenant.
            </p>
            <div className="ask__actions">
              <button type="button" className="btn" onClick={leaveNow} disabled={busy}>
                {busy ? 'Calcul…' : 'Partir maintenant'}
              </button>
              <a className="btn btn--quiet" href="#/">
                Modifier l’heure
              </a>
              <button type="button" className="btn btn--quiet" onClick={() => void checkWhere()}>
                Conserver le trajet prévu
              </button>
            </div>
            <p className="hint">« Partir maintenant » recalcule le trajet avec les conditions de maintenant.</p>
          </div>
        )}

        {phase === 'ask-position' && posCheck && (
          <div className="ask" ref={panel} tabIndex={-1} role="group" aria-labelledby="ask-pos-title">
            {posCheck.kind === 'outside' ? (
              <>
                <h2 id="ask-pos-title">Vous êtes hors de la zone couverte</h2>
                <p>Le guidage GPS fonctionne à Lyon et Villeurbanne. Vous êtes à {fmtDist(posCheck.distance)} du départ : suivez les étapes sans GPS, ou démarrez une fois dans la zone.</p>
              </>
            ) : posCheck.kind === 'imprecise' ? (
              <>
                <h2 id="ask-pos-title">Position trop imprécise</h2>
                <p>Votre position est connue à {fmtDist(posCheck.accuracy)} près : impossible de savoir si vous êtes au départ. Réessayez à l’extérieur, ou choisissez une autre façon de suivre le trajet.</p>
              </>
            ) : (
              <>
                <h2 id="ask-pos-title">Vous êtes loin du départ</h2>
                <p>Vous êtes à {fmtDist(posCheck.distance)} du départ prévu ({outcome.plan.from?.label}).</p>
              </>
            )}
            <div className="ask__actions">
              {posCheck.kind === 'far' && (
                <button type="button" className="btn" onClick={fromHere} disabled={busy}>
                  {busy ? 'Calcul…' : 'Recalculer depuis ma position'}
                </button>
              )}
              {posCheck.kind === 'imprecise' && (
                <button type="button" className="btn" onClick={() => void checkWhere()}>
                  Réessayer
                </button>
              )}
              {posCheck.kind !== 'outside' && (
                <button type="button" className="btn btn--quiet" onClick={() => void startGps()}>
                  Utiliser ma position et rejoindre le départ
                </button>
              )}
              <button type="button" className="btn btn--quiet" onClick={() => setPhase('steps')}>
                Suivre les étapes sans GPS
              </button>
              <button type="button" className="btn btn--quiet" onClick={() => setPhase('ready')}>
                Retour
              </button>
            </div>
          </div>
        )}

        {(phase === 'denied' || phase === 'unavailable') && (
          <div className="ask" ref={panel} tabIndex={-1} role="group" aria-labelledby="gps-title">
            <h2 id="gps-title">{phase === 'denied' ? 'Localisation refusée' : 'Position indisponible'}</h2>
            <p>
              {phase === 'denied'
                ? 'Autorisez la localisation pour ce site dans les réglages du navigateur, puis réessayez. Vous pouvez aussi suivre les étapes sans GPS.'
                : 'Votre position n’est pas disponible pour l’instant. Vérifiez que la localisation est activée, ou suivez les étapes sans GPS.'}
            </p>
            <div className="ask__actions">
              <button type="button" className="btn" onClick={() => setPhase('steps')}>
                Suivre les étapes sans GPS
              </button>
              <button type="button" className="btn btn--quiet" onClick={() => setPhase('ready')}>
                Retour
              </button>
            </div>
          </div>
        )}

        {phase === 'running' && (
          <>
            <div className="instruction" aria-live="off">
              {gpsTrouble && <p className="status status--warn">Signal GPS perdu pour le moment. Le guidage reprend dès que votre position revient.</p>}
              {offRoute ? (
                <>
                  <p className="instruction__text">Vous avez quitté le trajet</p>
                  <button type="button" className="btn" onClick={reroute} disabled={busy}>
                    {busy ? 'Calcul…' : 'Recalculer depuis ma position'}
                  </button>
                </>
              ) : (
                <>
                  <p className="instruction__distance">{nextStep ? `Dans ${fmtDist(Math.max(0, stepAlong[next]! - along))}` : 'Bientôt arrivé'}</p>
                  <p className="instruction__text">{nextStep?.instruction ?? 'Continuez jusqu’à destination'}</p>
                  {after && <p className="instruction__next">Ensuite : {after.instruction}</p>}
                </>
              )}
            </div>
            <div className="progress">
              <div className="progress__bar" role="progressbar" aria-label="Avancement du trajet" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
                <span style={{ width: `${progress}%` }} />
              </div>
              <p>
                Reste {fmtDist(remaining)}, environ {fmtDuration(remainingTime)}
                {me && me.accuracy > 30 ? `. Position connue à ${Math.round(me.accuracy)} m près` : ''}
              </p>
            </div>
            {upcoming.length > 0 && (
              <ul className="warnings" aria-label="Prochains points à vérifier">
                {upcoming.map((w) => (
                  <li key={w.text}>{w.text}</li>
                ))}
              </ul>
            )}
            <VoiceToggle settings={settings} setSettings={setSettings} />
            <EndControl confirm={confirmEnd} setConfirm={setConfirmEnd} onEnd={() => finish('ended')} />
          </>
        )}

        {phase === 'steps' && (
          <>
            {/* the whole step is announced on change: number, instruction and distance (GUIDE-002) */}
            <div className="instruction" ref={stepBox} tabIndex={-1} aria-live="polite" aria-atomic="true">
              <p className="instruction__distance">
                Étape {manualStep + 1} sur {route.steps.length}
              </p>
              <p className="instruction__text">
                {route.steps[manualStep]?.instruction}
              </p>
              {route.steps[manualStep]!.distance > 0 && <p className="instruction__next">Sur {fmtDist(route.steps[manualStep]!.distance)}</p>}
            </div>
            <div className="ask__actions">
              <button type="button" className="btn btn--quiet" onClick={() => setManualStep((s) => Math.max(0, s - 1))} disabled={manualStep === 0}>
                Étape précédente
              </button>
              <button type="button" className="btn" onClick={() => setManualStep((s) => Math.min(route.steps.length - 1, s + 1))} disabled={manualStep >= route.steps.length - 1}>
                Étape suivante
              </button>
            </div>
            <EndControl confirm={confirmEnd} setConfirm={setConfirmEnd} onEnd={() => finish('ended')} />
          </>
        )}

        {phase === 'done' && end && (
          <div className="end" ref={panel} tabIndex={-1} role="group" aria-labelledby="end-title">
            <h2 id="end-title">{end === 'arrived' ? 'Vous voilà à destination !' : 'Trajet arrêté'}</h2>
            {walked ? (
              <dl className="facts">
                <div>
                  <dt>Parcouru sur le trajet</dt>
                  <dd>{fmtDist(walked.distance)}</dd>
                </div>
                <div>
                  <dt>Temps de marche guidée</dt>
                  <dd>{fmtDuration(walked.duration)}</dd>
                </div>
              </dl>
            ) : (
              end === 'arrived' && <p className="hint">Pas assez de positions GPS pour dire quelle distance a été parcourue.</p>
            )}
            {end !== 'arrived' && <p>Comment s’est passée cette partie du trajet ? Votre avis aide à mieux choisir la prochaine fois. Comme l’arrivée n’a pas été détectée, ce trajet n’entre pas dans le calcul de votre rythme de marche.</p>}
            <div className="ask__actions">
              <a className="btn" href={`#/avis/${index}`}>
                Donner mon avis
              </a>
              <a className="btn btn--quiet" href="#/">
                Nouveau trajet
              </a>
            </div>
          </div>
        )}

        <p className="visually-hidden" aria-live="assertive">
          {announcement}
        </p>

        <details className="guide__steps">
          <summary>Toutes les étapes ({route.steps.length})</summary>
          <ol className="steps">
            {route.steps.map((s, i) => (
              <li key={i} aria-current={(phase === 'running' && nextStep === s) || (phase === 'steps' && manualStep === i) ? 'step' : undefined}>
                {s.instruction}
                {s.distance > 0 && <span className="dist">, {fmtDist(s.distance)}</span>}
              </li>
            ))}
          </ol>
        </details>
      </div>

      <div className="guide__map">
        <button type="button" className="btn btn--quiet btn--small guide__enlarge" aria-pressed={bigMap} onClick={() => setBigMap((b) => !b)}>
          {bigMap ? 'Réduire la carte' : 'Agrandir la carte'}
        </button>
        <div className="guide__map-box">
          <MapView
            label="Carte du guidage"
            lines={[{ coordinates: route.coordinates, colour: ROUTE_COLOURS[route.role], selected: true }]}
            markers={markers}
            fit={fit}
            pois={alongPois}
            basemap={basemap}
            onBasemap={store.setMapStyle}
          />
        </div>
      </div>
    </div>
  );
}

function fmtMinutes(m: number): string {
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return `${h} h ${String(m % 60).padStart(2, '0')}`;
}

function VoiceToggle({ settings, setSettings }: { settings: Settings; setSettings: (s: Settings) => void }) {
  return (
    <label className="check">
      <input type="checkbox" checked={settings.voice} onChange={(e) => setSettings({ ...settings, voice: e.target.checked })} />
      <span>Consignes à voix haute</span>
    </label>
  );
}

/** Ending the trip takes two actions at most: « Terminer le trajet », then « Oui, terminer ». */
function EndControl({ confirm, setConfirm, onEnd }: { confirm: boolean; setConfirm: (c: boolean) => void; onEnd: () => void }) {
  const yes = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (confirm) yes.current?.focus();
  }, [confirm]);
  if (!confirm)
    return (
      <button type="button" className="btn btn--quiet btn--block btn--end" onClick={() => setConfirm(true)}>
        Terminer le trajet
      </button>
    );
  return (
    <div className="confirm" role="group" aria-labelledby="confirm-end">
      <p id="confirm-end">Arrêter le guidage maintenant ? La localisation et la voix s’arrêtent.</p>
      <div className="ask__actions">
        <button ref={yes} type="button" className="btn" onClick={onEnd}>
          Oui, terminer
        </button>
        <button type="button" className="btn btn--quiet" onClick={() => setConfirm(false)}>
          Continuer le guidage
        </button>
      </div>
    </div>
  );
}
