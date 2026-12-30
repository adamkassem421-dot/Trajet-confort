import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  DEFAULT_SHOWN_MODES,
  effectiveProfile,
  NO_CONTEXT,
  NO_IDENTITY,
  NO_PERSONAL,
  normalizeProfile,
  PRESETS,
  type Identity,
  type Personal,
  type Profile,
  type TripContext,
} from '../core/profiles';
import { parisParts, type TimeMode } from '../core/time';
import type { TripEnd } from '../core/guidance';
import type { Place } from '../services/geocode';
import { load, save } from '../services/storage';
import { activeReports, pushProfiles, type Report } from '../services/community';
import type { InitAnswer, TransitView, WalkAnswer, WeatherResult } from '../worker/messages';
import type { LightInfo } from '../core/trip';
import { engine } from '../services/engine';
import { applyTheme, type ThemeChoice } from './theme';

export type TextScale = 1 | 1.25 | 1.5 | 2;
export type MapStyleId = 'standard' | 'couleur' | 'nuit' | 'aerien' | 'contraste';
/** "auto" follows the theme: the night map in dark mode, the standard one otherwise */
export type BasemapChoice = MapStyleId | 'auto';
/** the time choice in the form; "now" is read again each time the trip is planned */
export type When = 'now' | 'depart' | 'arrive';

/** walk to the first stop, one ride (by its index), or the walk from the last stop */
export type TransitFocus = { kind: 'walk-to' } | { kind: 'ride'; leg: number } | { kind: 'walk-from' };

export interface Plan {
  from: Place | null;
  to: Place | null;
  date: string;
  time: string;
  mode: TimeMode;
}

export interface Outcome {
  answer: WalkAnswer;
  plan: Plan;
  /** the mode chosen, before the person's strict constraints were added */
  mode: Profile;
  /** what the router used: the mode with the person's strict constraints and pace */
  profile: Profile;
  context: TripContext;
  startInstant: string; // when the walk starts (ISO)
  requestedInstant: string;
  night: boolean;
  light: LightInfo;
  weather: WeatherResult;
  transit: TransitView | null;
  /** why transit is shown: no walking route fits, or it is much faster than a long walk */
  transitReason: 'no-walk' | 'faster' | null;
  /** the time choice in the form ("now" is re-evaluated when the trip is planned again) */
  when?: When;
  computedAt: string;
}

/** A place the person saved by name. Kept on this device only (or in their account). */
export interface SavedPlace {
  id: string;
  name: string;
  place: Place;
}

/** A trip kept in the history, only when the person turned the history on. */
export interface RecentTrip {
  at: string;
  from: Place;
  to: Place;
  modeId: string;
  end?: TripEnd;
}

interface Store {
  textScale: TextScale;
  setTextScale: (s: TextScale) => void;
  theme: ThemeChoice;
  setTheme: (t: ThemeChoice) => void;
  mapStyle: BasemapChoice;
  setMapStyle: (m: BasemapChoice) => void;
  identity: Identity;
  setIdentity: (i: Identity) => boolean;
  personal: Personal;
  setPersonal: (p: Personal) => boolean;
  /** travel modes ("modes de déplacement") */
  profiles: Profile[];
  /** the mode chosen for the next trip */
  activeProfile: Profile;
  /** the mode with the person's strict constraints added: what the router uses */
  effective: Profile;
  setActiveProfileId: (id: string) => void;
  saveProfile: (p: Profile) => boolean;
  /** replace all modes (after syncing with the account) */
  replaceProfiles: (list: Profile[]) => void;
  shownModes: string[];
  setShownModes: (ids: string[]) => void;
  places: SavedPlace[];
  setPlaces: (p: SavedPlace[]) => void;
  keepHistory: boolean;
  setKeepHistory: (on: boolean) => void;
  recents: RecentTrip[];
  addRecent: (t: RecentTrip) => void;
  endRecent: (end: TripEnd) => void;
  clearRecents: () => void;
  context: TripContext;
  setContext: (c: TripContext) => void;
  plan: Plan;
  setPlan: (p: Plan) => void;
  when: When;
  setWhen: (w: When) => void;
  outcome: Outcome | null;
  setOutcome: (o: Outcome | null) => void;
  selected: number;
  setSelected: (i: number) => void;
  /** TCL option shown (0 the best, 1 the rail alternative) and the part of it the map is centred on */
  transitPick: number;
  setTransitPick: (i: number) => void;
  transitFocus: TransitFocus | null;
  setTransitFocus: (f: TransitFocus | null) => void;
  network: InitAnswer | null;
  networkError: string | null;
  retryNetwork: () => void;
  reports: Report[];
  refreshReports: () => void;
  toast: string | null;
  notify: (msg: string) => void;
  dismissToast: () => void;
}

const Ctx = createContext<Store | null>(null);

export function nowPlan(): Plan {
  const p = parisParts(new Date());
  return { from: null, to: null, date: p.date, time: p.time, mode: 'depart' };
}

/** Modes saved by any older version come back with their settings, under the current names. */
function loadModes(): Profile[] {
  const saved = load<Partial<Profile>[]>('profiles', []);
  return PRESETS.map((p) => {
    const s = saved.find((x) => x.id === p.id);
    return s ? normalizeProfile(s as Profile) : structuredClone(p);
  });
}

function loadShown(active: string): string[] {
  const saved = load<string[] | null>('shownModes', null);
  if (saved) return saved;
  // someone who used an accessibility mode before keeps it in view
  return DEFAULT_SHOWN_MODES.includes(active) ? DEFAULT_SHOWN_MODES : [active, ...DEFAULT_SHOWN_MODES.slice(0, 4)];
}


/** Root text size from which a screen counts as « large text » (150 % of the site's 17 px). */
const LARGE_TEXT_PX = 24;
/** True when messages sit in the page flow (large text, narrow screen) and must not vanish alone. */
export function messagesStay(): boolean {
  try {
    return document.documentElement.hasAttribute('data-large-text') && window.matchMedia('(max-width: 30rem)').matches;
  } catch {
    return false;
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [textScale, setTextScaleState] = useState<TextScale>(() => load<TextScale>('textScale', 1));
  const [theme, setThemeState] = useState<ThemeChoice>(() => load<ThemeChoice>('theme', 'auto'));
  const [mapStyle, setMapStyleState] = useState<BasemapChoice>(() => load<BasemapChoice>('mapStyle', 'auto'));
  const [identity, setIdentityState] = useState<Identity>(() => ({ ...NO_IDENTITY, ...load<Partial<Identity>>('identity', {}) }));
  const [personal, setPersonalState] = useState<Personal>(() => {
    const p = load<Partial<Personal>>('personal', {});
    return { ...NO_PERSONAL, ...p, constraints: { ...NO_PERSONAL.constraints, ...p.constraints } };
  });
  const [profiles, setProfiles] = useState<Profile[]>(loadModes);
  const [activeId, setActiveId] = useState<string>(() => load('activeProfile', 'quotidien'));
  const [shownModes, setShownModesState] = useState<string[]>(() => loadShown(load('activeProfile', 'quotidien')));
  const [places, setPlacesState] = useState<SavedPlace[]>(() => load<SavedPlace[]>('places', []));
  const [keepHistory, setKeepHistoryState] = useState<boolean>(() => load('keepHistory', false));
  const [recents, setRecents] = useState<RecentTrip[]>(() => (load('keepHistory', false) ? load<RecentTrip[]>('recents', []) : []));
  const [context, setContext] = useState<TripContext>(NO_CONTEXT);
  const [plan, setPlan] = useState<Plan>(nowPlan);
  const [when, setWhen] = useState<When>('now');
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [selected, setSelected] = useState(0);
  const [transitPick, setTransitPick] = useState(0);
  const [transitFocus, setTransitFocus] = useState<TransitFocus | null>(null);
  const [network, setNetwork] = useState<InitAnswer | null>(null);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [reports, setReports] = useState<Report[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.style.setProperty('--text-scale', String(textScale));
    // large text: layouts that need width (the home map beside the form) fall back to one column
    document.documentElement.dataset.textScale = String(textScale);
  }, [textScale]);
  // large text from the site's setting OR the browser's own text size: the layouts for large text
  // follow the text really shown (ACC-007, DES-011, ronde du 30/12)
  useEffect(() => {
    const root = document.documentElement;
    const check = () => {
      if (parseFloat(getComputedStyle(root).fontSize) >= LARGE_TEXT_PX) root.dataset.largeText = '';
      else delete root.dataset.largeText;
    };
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, [textScale]);
  useEffect(() => applyTheme(theme), [theme]);

  const loadNetwork = useCallback(() => {
    setNetworkError(null);
    engine
      .init()
      .then(setNetwork)
      .catch((e: Error) => setNetworkError(e.message));
  }, []);
  useEffect(loadNetwork, [loadNetwork]);

  const refreshReports = useCallback(() => {
    activeReports().then(setReports).catch(() => undefined);
  }, []);
  useEffect(refreshReports, [refreshReports]);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    // with large text on a phone the message sits in the page: it waits for « Fermer le message »
    // instead of leaving by itself and moving what the person reads (DES-013, ronde du 30/12)
    if (!messagesStay()) window.setTimeout(() => setToast((t) => (t === msg ? null : t)), 5000);
  }, []);
  const dismissToast = useCallback(() => setToast(null), []);

  const activeProfile = profiles.find((p) => p.id === activeId) ?? profiles[0]!;
  const effective = useMemo(() => effectiveProfile(activeProfile, personal), [activeProfile, personal]);

  const store = useMemo<Store>(
    () => ({
      textScale,
      setTextScale: (s) => {
        setTextScaleState(s);
        save('textScale', s);
      },
      theme,
      setTheme: (t) => {
        setThemeState(t);
        save('theme', t);
      },
      mapStyle,
      setMapStyle: (m) => {
        setMapStyleState(m);
        save('mapStyle', m);
      },
      identity,
      setIdentity: (i) => {
        setIdentityState(i);
        return save('identity', i);
      },
      personal,
      setPersonal: (p) => {
        setPersonalState(p);
        return save('personal', p);
      },
      profiles,
      activeProfile,
      effective,
      setActiveProfileId: (id) => {
        setActiveId(id);
        save('activeProfile', id);
      },
      replaceProfiles: (list) => {
        const next = PRESETS.map((p) => {
          const s = list.find((x) => x.id === p.id) ?? profiles.find((x) => x.id === p.id);
          return s ? normalizeProfile(s) : structuredClone(p);
        });
        setProfiles(next);
        save('profiles', next);
      },
      saveProfile: (saved) => {
        const p = { ...saved, updatedAt: new Date().toISOString() };
        const next = profiles.map((x) => (x.id === p.id ? p : x));
        setProfiles(next);
        void pushProfiles(next);
        return save('profiles', next);
      },
      shownModes,
      setShownModes: (ids) => {
        setShownModesState(ids);
        save('shownModes', ids);
      },
      places,
      setPlaces: (p) => {
        setPlacesState(p);
        save('places', p);
      },
      keepHistory,
      setKeepHistory: (on) => {
        setKeepHistoryState(on);
        save('keepHistory', on);
        if (!on) {
          setRecents([]);
          save('recents', []);
        }
      },
      recents,
      addRecent: (t) => {
        if (!keepHistory) return;
        const next = [t, ...recents.filter((r) => !(r.from.label === t.from.label && r.to.label === t.to.label))].slice(0, 8);
        setRecents(next);
        save('recents', next);
      },
      endRecent: (end) => {
        if (!keepHistory || recents.length === 0) return;
        const next = [{ ...recents[0]!, end }, ...recents.slice(1)];
        setRecents(next);
        save('recents', next);
      },
      clearRecents: () => {
        setRecents([]);
        save('recents', []);
      },
      context,
      setContext,
      plan,
      setPlan,
      when,
      setWhen,
      outcome,
      setOutcome: (o) => {
        setOutcome(o);
        setSelected(0);
        setTransitPick(0);
        setTransitFocus(null);
      },
      selected,
      setSelected,
      transitPick,
      setTransitPick: (i: number) => {
        setTransitPick(i);
        setTransitFocus(null);
      },
      transitFocus,
      setTransitFocus,
      network,
      networkError,
      retryNetwork: loadNetwork,
      reports,
      refreshReports,
      toast,
      notify,
      dismissToast,
    }),
    [textScale, theme, mapStyle, identity, personal, profiles, activeProfile, effective, shownModes, places, keepHistory, recents, context, plan, when, outcome, selected, transitPick, transitFocus, network, networkError, loadNetwork, reports, refreshReports, toast, notify, dismissToast],
  );
  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider missing');
  return s;
}

/** Minimal hash router: #/path/param */
export function useRoute(): string[] {
  const [hash, setHash] = useState(() => location.hash);
  useEffect(() => {
    const on = () => setHash(location.hash);
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return hash.replace(/^#\/?/, '').split('/').filter(Boolean);
}
