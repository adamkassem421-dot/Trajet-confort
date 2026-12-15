import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { NO_CONTEXT, PRESETS, presetById, type Profile, type TripContext } from '../core/profiles';
import { parisParts, type TimeMode } from '../core/time';
import type { Place } from '../services/geocode';
import { load, save } from '../services/storage';
import { activeReports, pushProfiles, type Report } from '../services/community';
import type { InitAnswer, TransitView, WalkAnswer, WeatherResult } from '../worker/messages';
import { engine } from '../services/engine';

export type TextScale = 1 | 1.25 | 1.5 | 2;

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
  profile: Profile;
  context: TripContext;
  startInstant: string; // when the walk starts (ISO)
  requestedInstant: string;
  night: boolean;
  weather: WeatherResult;
  transit: TransitView | null;
  /** why transit is shown: no walking route fits, or it is much faster than a long walk */
  transitReason: 'no-walk' | 'faster' | null;
  /** the time choice in the form ("now" is re-evaluated when the trip is planned again) */
  when?: 'now' | 'depart' | 'arrive';
  computedAt: string;
}

interface Store {
  textScale: TextScale;
  setTextScale: (s: TextScale) => void;
  profiles: Profile[];
  activeProfile: Profile;
  setActiveProfileId: (id: string) => void;
  saveProfile: (p: Profile) => boolean;
  /** replace all profiles (after syncing with the account) */
  replaceProfiles: (list: Profile[]) => void;
  context: TripContext;
  setContext: (c: TripContext) => void;
  plan: Plan;
  setPlan: (p: Plan) => void;
  outcome: Outcome | null;
  setOutcome: (o: Outcome | null) => void;
  selected: number;
  setSelected: (i: number) => void;
  network: InitAnswer | null;
  networkError: string | null;
  reports: Report[];
  refreshReports: () => void;
  toast: string | null;
  notify: (msg: string) => void;
}

const Ctx = createContext<Store | null>(null);

export function nowPlan(): Plan {
  const p = parisParts(new Date());
  return { from: null, to: null, date: p.date, time: p.time, mode: 'depart' };
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [textScale, setTextScaleState] = useState<TextScale>(() => load<TextScale>('textScale', 1));
  const [profiles, setProfiles] = useState<Profile[]>(() => {
    const saved = load<Profile[]>('profiles', []);
    return PRESETS.map((p) => saved.find((s) => s.id === p.id) ?? structuredClone(p));
  });
  const [activeId, setActiveId] = useState<string>(() => load('activeProfile', 'quotidien'));
  const [context, setContext] = useState<TripContext>(NO_CONTEXT);
  const [plan, setPlan] = useState<Plan>(nowPlan);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [selected, setSelected] = useState(0);
  const [network, setNetwork] = useState<InitAnswer | null>(null);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [reports, setReports] = useState<Report[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.style.setProperty('--text-scale', String(textScale));
  }, [textScale]);

  useEffect(() => {
    engine
      .init()
      .then(setNetwork)
      .catch((e: Error) => setNetworkError(e.message));
  }, []);

  const refreshReports = useCallback(() => {
    activeReports().then(setReports).catch(() => undefined);
  }, []);
  useEffect(refreshReports, [refreshReports]);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((t) => (t === msg ? null : t)), 5000);
  }, []);

  const store = useMemo<Store>(
    () => ({
      textScale,
      setTextScale: (s) => {
        setTextScaleState(s);
        save('textScale', s);
      },
      profiles,
      activeProfile: profiles.find((p) => p.id === activeId) ?? presetById('quotidien'),
      setActiveProfileId: (id) => {
        setActiveId(id);
        save('activeProfile', id);
      },
      replaceProfiles: (list) => {
        const next = PRESETS.map((p) => list.find((x) => x.id === p.id) ?? profiles.find((x) => x.id === p.id) ?? structuredClone(p));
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
      context,
      setContext,
      plan,
      setPlan,
      outcome,
      setOutcome: (o) => {
        setOutcome(o);
        setSelected(0);
      },
      selected,
      setSelected,
      network,
      networkError,
      reports,
      refreshReports,
      toast,
      notify,
    }),
    [textScale, profiles, activeId, context, plan, outcome, selected, network, networkError, reports, refreshReports, toast, notify],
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
