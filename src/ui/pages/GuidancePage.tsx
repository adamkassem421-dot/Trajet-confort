import { useEffect, useMemo, useRef, useState } from 'react';
import type { LonLat } from '../../core/geo';
import { fmtDist, fmtDuration, type RouteSummary } from '../../core/summary';
import { OffRouteDetector, RouteTracker } from '../../core/tracking';
import { recordPace } from '../../services/community';
import { load, save } from '../../services/storage';
import { LazyMap as MapView, type MapMarker } from '../components/LazyMap';
import { ROUTE_COLOURS } from '../components/Results';
import { runPlan } from '../plan';
import { nowPlan, useStore } from '../store';

type Phase = 'ready' | 'running' | 'arrived' | 'denied' | 'unavailable';

const VIBRATE = { turn: [180, 90, 180], warn: [400, 120, 400], arrive: [600], off: [120, 60, 120, 60, 120] };
const ANNOUNCE_AHEAD = 30; // m before a step
const WARN_AHEAD = 50; // m before a point to check

interface Settings {
  voice: boolean;
  vibrate: boolean;
}

export function GuidancePage({ index }: { index: number }) {
  const { outcome } = useStore();
  const answer = outcome?.answer;
  const route = answer?.ok ? answer.routes[index] : undefined;
  if (!outcome || !route) {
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
  const tracker = useMemo(() => new RouteTracker(route.coordinates), [route]);
  const stepAlong = useMemo(() => route.steps.map((s) => tracker.alongOf(s.at)), [route, tracker]);
  const warnAlong = useMemo(() => route.warnings.map((w) => (w.at ? tracker.alongOf(w.at) : -1)), [route, tracker]);

  const [settings, setSettings] = useState<Settings>(() => load('guidance', { voice: true, vibrate: true }));
  const [phase, setPhase] = useState<Phase>('ready');
  const [me, setMe] = useState<{ at: LonLat; accuracy: number } | null>(null);
  const [along, setAlong] = useState(0);
  const [offRoute, setOffRoute] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [rerouting, setRerouting] = useState(false);
  /** a passing GPS problem (timeout, no signal): guidance keeps waiting for the next fix */
  const [gpsTrouble, setGpsTrouble] = useState(false);

  const watchId = useRef<number | null>(null);
  const wakeLock = useRef<{ release: () => Promise<void> } | null>(null);
  const announcedSteps = useRef(new Set<number>());
  const announcedWarnings = useRef(new Set<number>());
  const detector = useRef(new OffRouteDetector());
  const started = useRef<{ at: number; along: number } | null>(null);
  const alongRef = useRef(0);
  const offRef = useRef(false);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  useEffect(() => {
    save('guidance', settings);
  }, [settings]);
  useEffect(() => {
    // after a reroute, keep guiding without asking for another tap
    if (sessionStorage.getItem('ttc:autostart')) {
      sessionStorage.removeItem('ttc:autostart');
      void start();
    }
    return () => stop();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function say(text: string, pattern?: number[]) {
    setAnnouncement(text);
    if (settingsRef.current.voice && 'speechSynthesis' in window) {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'fr-FR';
      speechSynthesis.speak(u);
    }
    if (settingsRef.current.vibrate && pattern && 'vibrate' in navigator) navigator.vibrate(pattern);
  }

  function stop() {
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null;
    void wakeLock.current?.release().catch(() => undefined);
    wakeLock.current = null;
    if ('speechSynthesis' in window) speechSynthesis.cancel();
  }

  function onFix(pos: GeolocationPosition) {
    const at: LonLat = [pos.coords.longitude, pos.coords.latitude];
    const accuracy = pos.coords.accuracy;
    setMe({ at, accuracy });
    setGpsTrouble((was) => {
      if (was) window.setTimeout(() => say('Position retrouvée.'), 0);
      return false;
    });
    const p = tracker.locate(at, alongRef.current);
    const isOff = detector.current.update(p.offset, accuracy);
    if (isOff && !offRef.current) say('Vous avez quitté le trajet prévu.', VIBRATE.off);
    offRef.current = isOff;
    setOffRoute(isOff);
    if (isOff) return;
    // never move backwards by GPS noise of a few metres
    const a = Math.max(p.along, alongRef.current - 15);
    alongRef.current = a;
    setAlong(a);
    if (!started.current) started.current = { at: pos.timestamp, along: a };

    stepAlong.forEach((d, i) => {
      if (i === 0 || announcedSteps.current.has(i)) return;
      if (d - a <= ANNOUNCE_AHEAD) {
        announcedSteps.current.add(i);
        const s = route.steps[i]!;
        if (s.kind === 'arrive') return;
        say(s.instruction, VIBRATE.turn);
      }
    });
    warnAlong.forEach((d, i) => {
      if (d < 0 || announcedWarnings.current.has(i)) return;
      if (d - a <= WARN_AHEAD && d - a > -10) {
        announcedWarnings.current.add(i);
        say(`Attention : ${route.warnings[i]!.text}`, VIBRATE.warn);
      }
    });
    if (tracker.length - a < 20) arrive(pos.timestamp, a);
  }

  function arrive(timestamp: number, a: number) {
    stop();
    setPhase('arrived');
    say('Vous êtes à destination.', VIBRATE.arrive);
    const s = started.current;
    if (s) {
      const metres = a - s.along;
      const hours = (timestamp - s.at) / 3_600_000;
      if (metres >= 300 && hours > 0) recordPace({ at: new Date().toISOString(), kmh: metres / 1000 / hours, meters: metres });
    }
  }

  async function start() {
    if (!('geolocation' in navigator)) {
      setPhase('unavailable');
      return;
    }
    setPhase('running');
    say(route.steps[0]?.instruction ?? 'C’est parti.');
    try {
      const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
      wakeLock.current = (await nav.wakeLock?.request('screen')) ?? null;
    } catch {
      /* the screen may switch off: guidance continues with voice and vibration */
    }
    watchId.current = navigator.geolocation.watchPosition(onFix, onGpsError, {
      enableHighAccuracy: true,
      maximumAge: 2000,
      timeout: 20000,
    });
  }

  function onGpsError(err: GeolocationPositionError) {
    // only a refusal ends guidance; a timeout or a lost signal (tunnel, covered passage) is temporary
    if (err.code === err.PERMISSION_DENIED) {
      stop();
      setPhase('denied');
    } else {
      setGpsTrouble((was) => {
        if (!was) window.setTimeout(() => say('Signal GPS perdu. Le guidage reprend dès que votre position revient.'), 0);
        return true;
      });
    }
  }

  async function reroute() {
    const o = store.outcome;
    if (!o || !me) return;
    setRerouting(true);
    const plan = { ...o.plan, ...nowPlan(), to: o.plan.to, mode: 'depart' as const, from: { label: 'Ma position', detail: '', position: me.at, kind: 'my-position' as const } };
    const res = await runPlan(plan, o.profile, o.context, store.reports);
    setRerouting(false);
    if (res.ok && res.outcome.answer.ok) {
      stop();
      store.setOutcome(res.outcome);
      sessionStorage.setItem('ttc:autostart', '1');
      location.hash = '#/guidage/0';
      store.notify('Nouveau trajet calculé depuis votre position.');
    } else {
      say('Pas de nouveau trajet adapté depuis ici. Revenez sur le trajet prévu.');
    }
  }

  const next = stepAlong.findIndex((d, i) => i > 0 && d > along + 5);
  const nextStep = next >= 0 ? route.steps[next] : undefined;
  const after = next >= 0 ? route.steps[next + 1] : undefined;
  const remaining = Math.max(0, tracker.length - along);
  const remainingTime = (route.duration * remaining) / Math.max(1, tracker.length);
  const markers: MapMarker[] = [
    { at: route.coordinates[0]!, kind: 'from', label: 'Départ' },
    { at: route.coordinates.at(-1)!, kind: 'to', label: 'Arrivée' },
    ...(me ? [{ at: me.at, kind: 'me' as const, label: 'Ma position' }] : []),
  ];
  const fit = useMemo(() => (me ? [me.at] : route.coordinates), [me, route]);

  return (
    <div className="guidance">
      <p>
        <a href="#/" onClick={stop}>
          Quitter le guidage
        </a>
      </p>
      <h1>{route.title}</h1>
      <p className="hint">
        {fmtDist(route.length)}, {fmtDuration(route.duration)}. Gardez le téléphone en main ou en poche : les consignes sont aussi dites à voix haute et par vibrations.
      </p>

      <fieldset>
        <legend className="visually-hidden">Réglages du guidage</legend>
        <label className="check">
          <input type="checkbox" checked={settings.voice} onChange={(e) => setSettings({ ...settings, voice: e.target.checked })} />
          <span>Consignes à voix haute</span>
        </label>
        <label className="check">
          <input type="checkbox" checked={settings.vibrate} onChange={(e) => setSettings({ ...settings, vibrate: e.target.checked })} />
          <span>Vibrations : 2 courtes pour tourner, 2 longues pour un point à vérifier, 1 longue à l’arrivée</span>
        </label>
      </fieldset>

      {phase === 'ready' && (
        <button type="button" className="btn btn--block" onClick={start}>
          Démarrer le guidage
        </button>
      )}
      {phase === 'denied' && <p className="status status--warn">La localisation est refusée. Autorisez-la dans les réglages du navigateur pour ce site, puis rechargez la page.</p>}
      {phase === 'unavailable' && <p className="status status--warn">Votre position n’est pas disponible pour l’instant. Vérifiez que la localisation est activée, ou suivez les étapes ci-dessous.</p>}

      {phase === 'running' && (
        <div className="guidance__now">
          {gpsTrouble && <p className="status status--warn">Signal GPS perdu pour le moment. Le guidage reprend dès que votre position revient ; les étapes restent listées plus bas.</p>}
          {offRoute ? (
            <>
              <p className="guidance__instruction">Vous avez quitté le trajet</p>
              <button type="button" className="btn" onClick={reroute} disabled={rerouting}>
                {rerouting ? 'Calcul…' : 'Recalculer depuis ma position'}
              </button>
            </>
          ) : (
            <>
              <p className="guidance__distance">{nextStep ? `Dans ${fmtDist(Math.max(0, stepAlong[next]! - along))}` : 'Bientôt arrivé'}</p>
              <p className="guidance__instruction">{nextStep?.instruction ?? 'Continuez jusqu’à destination'}</p>
              {after && <p className="guidance__next">Ensuite : {after.instruction}</p>}
            </>
          )}
          <p>
            Reste {fmtDist(remaining)}, environ {fmtDuration(remainingTime)}
            {me && me.accuracy > 30 ? `. Position imprécise (${Math.round(me.accuracy)} m)` : ''}
          </p>
        </div>
      )}
      <p className="visually-hidden" aria-live="assertive">
        {announcement}
      </p>

      {phase === 'arrived' && (
        <div className="panel">
          <h2>Vous êtes à destination</h2>
          <p>Comment s’est passé ce trajet ? Votre avis aide à améliorer les prochains calculs.</p>
          <a className="btn" href={`#/avis/${index}`}>
            Donner mon avis
          </a>
        </div>
      )}

      <div className="map-wrap--inline">
        <MapView label="Carte du guidage" lines={[{ coordinates: route.coordinates, colour: ROUTE_COLOURS[route.role], selected: true }]} markers={markers} fit={fit} />
      </div>

      <h2>Toutes les étapes</h2>
      <ol className="steps">
        {route.steps.map((s, i) => (
          <li key={i} aria-current={nextStep === s ? 'step' : undefined}>
            {s.instruction}
            {s.distance > 0 && <span className="dist">, {fmtDist(s.distance)}</span>}
          </li>
        ))}
      </ol>
      {phase !== 'arrived' && (
        <p>
          <a href={`#/avis/${index}`}>Terminer et donner mon avis</a>
        </p>
      )}
    </div>
  );
}
