/**
 * Accounts, post-trip reviews and street reports.
 * With Supabase configured (VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY), data is synced and
 * reports are shared; without it everything is kept on this device only.
 */
import type { SupabaseClient, User } from '@supabase/supabase-js';
import type { ReportCategory } from '../core/cost';
import type { Profile } from '../core/profiles';
import { RULESET_VERSION } from '../core/summary';
import { load, save } from './storage';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const accountsAvailable = Boolean(url && key);

// the Supabase library is only downloaded when accounts are configured, and after first paint
let clientPromise: Promise<SupabaseClient | null> | null = null;
function client(): Promise<SupabaseClient | null> {
  if (!url || !key) return Promise.resolve(null);
  clientPromise ??= import('@supabase/supabase-js').then(({ createClient }) => createClient(url, key, { auth: { flowType: 'pkce', detectSessionInUrl: true } }));
  return clientPromise;
}

/** Calls back on sign-in and sign-out; returns the function that stops listening. */
export function onAuthChange(cb: (user: User | null) => void): () => void {
  let stop = () => {};
  let stopped = false;
  void client().then((sb) => {
    if (!sb || stopped) return;
    const { data } = sb.auth.onAuthStateChange((_e, session) => cb(session?.user ?? null));
    stop = () => data.subscription.unsubscribe();
  });
  return () => {
    stopped = true;
    stop();
  };
}

export interface Review {
  id: string;
  createdAt: string;
  routeTitle: string;
  from: string;
  to: string;
  profileId: string;
  length: number;
  duration: number;
  rating: number; // 1-5
  /** optional since Sprint 4: only the rating is required */
  comfort?: 'facile' | 'correct' | 'difficile';
  /** how the trip ended: arrival detected, ended by hand, or abandoned */
  end?: 'arrived' | 'ended' | 'abandoned';
  criteria: Record<string, number>; // 1-5 per criterion
  comment: string;
  ruleset: string;
}

export interface Report {
  id: string;
  createdAt: string;
  category: ReportCategory;
  lon: number;
  lat: number;
  edge: number;
  comment: string;
  status: 'new' | 'confirmed' | 'contested' | 'rejected';
  confirmations: number;
  mine: boolean;
}

/* ---------- account ---------- */

export async function currentUser(): Promise<User | null> {
  const supabase = await client();
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  return data.user ?? null;
}

export async function sendMagicLink(email: string): Promise<{ ok: boolean; message: string }> {
  const supabase = await client();
  if (!supabase) return { ok: false, message: 'Les comptes ne sont pas encore activés sur ce site.' };
  const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } });
  return error ? { ok: false, message: `Envoi impossible : ${error.message}` } : { ok: true, message: `Lien de connexion envoyé à ${email}. Ouvrez-le sur cet appareil.` };
}

export async function signOut() {
  const supabase = await client();
  await supabase?.auth.signOut();
}

export async function syncProfiles(local: Profile[]): Promise<Profile[]> {
  const supabase = await client();
  const user = await currentUser();
  if (!supabase || !user) return local;
  const { data } = await supabase.from('user_profiles').select('data').eq('user_id', user.id).maybeSingle();
  const remote = (data?.data as Profile[] | undefined) ?? [];
  // per profile, keep the most recently changed copy
  const newer = (a: Profile, b: Profile) => ((a.updatedAt ?? '') >= (b.updatedAt ?? '') ? a : b);
  const ids = [...new Set([...local, ...remote].map((p) => p.id))];
  const merged = ids.map((id) => {
    const l = local.find((p) => p.id === id);
    const r = remote.find((p) => p.id === id);
    return l && r ? newer(l, r) : (l ?? r)!;
  });
  await supabase.from('user_profiles').upsert({ user_id: user.id, data: merged });
  return merged;
}

export async function pushProfiles(profiles: Profile[]) {
  const supabase = await client();
  const user = await currentUser();
  if (supabase && user) await supabase.from('user_profiles').upsert({ user_id: user.id, data: profiles });
}

/* ---------- reviews ---------- */

export async function submitReview(review: Omit<Review, 'id' | 'createdAt' | 'ruleset'>): Promise<{ ok: boolean; synced: boolean; failed?: boolean }> {
  const supabase = await client();
  const full: Review = { ...review, id: crypto.randomUUID(), createdAt: new Date().toISOString(), ruleset: RULESET_VERSION };
  const list = load<Review[]>('reviews', []);
  list.unshift(full);
  const ok = save('reviews', list.slice(0, 200));
  const user = await currentUser();
  if (supabase && user) {
    // addresses stay on the device: they can reveal where someone lives
    const { from: _from, to: _to, ...shared } = full;
    const { error } = await supabase.from('reviews').insert({ id: full.id, user_id: user.id, data: shared });
    return { ok, synced: !error, failed: !!error };
  }
  return { ok, synced: false };
}

export function myReviews(): Review[] {
  return load<Review[]>('reviews', []);
}

/* ---------- reports ---------- */

export async function submitReport(r: { category: ReportCategory; lon: number; lat: number; edge: number; comment: string }): Promise<{ ok: boolean; shared: boolean; message: string }> {
  const supabase = await client();
  const report: Report = { ...r, id: crypto.randomUUID(), createdAt: new Date().toISOString(), status: 'new', confirmations: 1, mine: true };
  const list = load<Report[]>('reports', []);
  list.unshift(report);
  save('reports', list.slice(0, 500));
  const user = await currentUser();
  if (supabase && user) {
    const { error } = await supabase.from('reports').insert({ id: report.id, user_id: user.id, category: r.category, lon: r.lon, lat: r.lat, edge: r.edge, comment: r.comment });
    if (!error) return { ok: true, shared: true, message: 'Signalement envoyé. Il sera confirmé quand d’autres personnes le verront aussi.' };
    return { ok: true, shared: false, message: `Signalement enregistré sur cet appareil, mais l’envoi a échoué (${error.message}). Réessayez plus tard.` };
  }
  return {
    ok: true,
    shared: false,
    message: accountsAvailable
      ? 'Signalement enregistré sur cet appareil. Connectez-vous pour le partager.'
      : 'Signalement enregistré sur cet appareil : il est pris en compte dans vos propres trajets.',
  };
}

/** Reports that apply to routing: shared ones (new or confirmed) plus this device's own. */
export async function activeReports(): Promise<Report[]> {
  const supabase = await client();
  const mine = load<Report[]>('reports', []).filter((r) => isFresh(r));
  if (!supabase) return mine;
  const { data, error } = await supabase.from('reports_public').select('*').in('status', ['new', 'confirmed']);
  if (error || !data) return mine;
  const shared = (data as Report[]).map((r) => ({ ...r, mine: mine.some((m) => m.id === r.id) })).filter(isFresh);
  return [...shared, ...mine.filter((m) => !shared.some((s) => s.id === m.id))];
}

export async function confirmReport(id: string, agrees: boolean): Promise<boolean> {
  const supabase = await client();
  const user = await currentUser();
  if (!supabase || !user) return false;
  const { error } = await supabase.from('report_votes').upsert({ report_id: id, user_id: user.id, agrees });
  return !error;
}

/** Temporary problems expire after 30 days without confirmation; stairs never expire. */
export function isFresh(r: Pick<Report, 'category' | 'createdAt' | 'status'>): boolean {
  if (r.status === 'rejected' || r.status === 'contested') return false;
  if (r.category === 'stairs') return true;
  return Date.now() - Date.parse(r.createdAt) < 30 * 24 * 3600 * 1000;
}

/* ---------- pace learning ---------- */

export interface PaceSample {
  at: string;
  kmh: number;
  meters: number;
}

export function recordPace(sample: PaceSample) {
  const list = load<PaceSample[]>('paces', []);
  list.unshift(sample);
  save('paces', list.slice(0, 20));
}

/** Median measured pace once at least 3 trips of 300 m or more were guided. */
export function measuredPace(): number | null {
  const s = load<PaceSample[]>('paces', []).filter((p) => p.meters >= 300 && p.kmh > 1 && p.kmh < 8);
  if (s.length < 3) return null;
  const v = s.map((p) => p.kmh).sort((a, b) => a - b);
  return Math.round(v[Math.floor(v.length / 2)]! * 10) / 10;
}
