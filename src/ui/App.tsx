import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { messagesStay, useRoute, useStore } from './store';
import { load, welcomedThisVisit } from '../services/storage';
import { Planner } from './pages/Planner';
import { Logo } from './components/Logo';
import { avatarColour } from './avatars';

// pages away from the planner are downloaded when first opened (and kept by the offline cache)
const WhyPage = lazy(() => import('./pages/WhyPage').then((m) => ({ default: m.WhyPage })));
const GuidancePage = lazy(() => import('./pages/GuidancePage').then((m) => ({ default: m.GuidancePage })));
const ReviewPage = lazy(() => import('./pages/ReviewPage').then((m) => ({ default: m.ReviewPage })));
const ReportPage = lazy(() => import('./pages/ReportPage').then((m) => ({ default: m.ReportPage })));
const AccountPage = lazy(() => import('./pages/AccountPage').then((m) => ({ default: m.AccountPage })));
const ProfilePage = lazy(() => import('./pages/SpacePage').then((m) => ({ default: m.ProfilePage })));
const SettingsPage = lazy(() => import('./pages/SpacePage').then((m) => ({ default: m.SettingsPage })));
const ModePage = lazy(() => import('./pages/ModePage').then((m) => ({ default: m.ModePage })));
const WelcomePage = lazy(() => import('./pages/WelcomePage').then((m) => ({ default: m.WelcomePage })));
const DetailsPage = lazy(() => import('./pages/DetailsPage').then((m) => ({ default: m.DetailsPage })));
const SourcesPage = lazy(() => import('./pages/SourcesPage').then((m) => ({ default: m.SourcesPage })));

const NAV = [
  { path: '', label: 'Itinéraire' },
  { path: 'profil', label: 'Mon profil' },
  { path: 'signaler', label: 'Signaler' },
  { path: 'sources', label: 'Sources' },
  { path: 'parametres', label: 'Paramètres' },
];

/** Older addresses keep working. */
const ALIASES: Record<string, string> = { espace: 'profil', methode: 'sources' };

const TITLES: Record<string, string> = {
  '': 'Itinéraire',
  pourquoi: 'Pourquoi ce trajet',
  trajet: 'Détails du trajet',
  guidage: 'Guidage',
  avis: 'Avis sur le trajet',
  signaler: 'Signaler un problème',
  profil: 'Mon profil',
  parametres: 'Paramètres',
  modes: 'Régler un mode',
  bienvenue: 'Bienvenue',
  compte: 'Compte',
  sources: 'Sources et données',
};

/** The launch screen in index.html leaves once the app is drawn: it never waits longer than the real loading. */
function hideLaunch() {
  const el = document.getElementById('launch');
  if (!el) return;
  // the opening (index.html) draws the route, then greets: 2.7 s, or 1.2 s without motion so the
  // greeting can still be read; a tap or a key closes it at once
  const at = (window as unknown as { __launchAt?: number }).__launchAt ?? 0;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = Math.max(0, (still ? 1200 : 2700) - (Date.now() - at));
  let done = false;
  const close = () => {
    if (done) return;
    done = true;
    window.clearTimeout(timer);
    window.removeEventListener('keydown', close);
    el.dataset.state = 'done';
    window.setTimeout(() => el.remove(), 280);
  };
  const timer = window.setTimeout(close, wait);
  el.addEventListener('pointerdown', close);
  window.addEventListener('keydown', close);
}

export function App() {
  const route = useRoute();
  const raw = route[0] ?? '';
  const page = ALIASES[raw] ?? raw;
  const param = route[1] ?? '';
  const index = Number(param) || 0;
  const { toast, dismissToast, identity, personal } = useStore();
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(hideLaunch, []);
  // a first visit opens the quick questions; « Passer » never brings them back (PERS-006). A
  // returning visitor without an account gets the welcome choice once per visit: continue as a
  // guest, create an account, or redo the settings (Adam, 24/12)
  useEffect(() => {
    if (page !== '') return;
    if (personal.onboarding === 'never') location.replace('#/bienvenue');
    else if (!load('demoAccount', null) && !welcomedThisVisit()) location.replace('#/bienvenue');
    // only on arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Each view gets its own document title; focus moves to the main region on navigation.
  useEffect(() => {
    setMenuOpen(false);
    // the welcome page names its own question (« Question 2 sur 4 »); this effect runs after it (ACC-005)
    if (page !== 'bienvenue') document.title = `${TITLES[page] ?? 'Page introuvable'} · Ton Trajet Confort`;
    if (first.current) {
      first.current = false;
      return;
    }
    // a plain focus() centres a tall page: with large text the home opened halfway down, past the
    // form and the confirmation (found while fixing DES-011). Each view starts at its top instead.
    main.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [page, param]);

  let view;
  switch (page) {
    case '':
      view = <Planner />;
      break;
    case 'trajet':
      view = <DetailsPage index={index} />;
      break;
    case 'pourquoi':
      view = <WhyPage index={index} />;
      break;
    case 'guidage':
      view = <GuidancePage index={index} />;
      break;
    case 'avis':
      view = <ReviewPage index={index} />;
      break;
    case 'signaler':
      view = <ReportPage />;
      break;
    case 'profil':
      view = <ProfilePage />;
      break;
    case 'parametres':
      view = <SettingsPage />;
      break;
    case 'modes':
      view = <ModePage id={param} />;
      break;
    case 'bienvenue':
      view = <WelcomePage step={param} />;
      break;
    case 'compte':
      view = <AccountPage />;
      break;
    case 'sources':
      view = <SourcesPage />;
      break;
    default:
      view = (
        <div className="page">
          <h1>Page introuvable</h1>
          <p>
            <a href="#/">Revenir à la recherche d’itinéraire</a>
          </p>
        </div>
      );
  }

  const initial = identity.name.trim().charAt(0).toUpperCase();
  const current = (path: string) => page === path || (path === 'profil' && (page === 'modes' || page === 'compte' || page === 'bienvenue'));

  return (
    <>
      <a className="skip-link" href="#contenu" onClick={(e) => (e.preventDefault(), main.current?.focus())}>
        Aller au contenu
      </a>
      <header className="site-header">
        <div className="site-header__inner">
          <a className="wordmark" href="#/">
            <Logo size={34} />
            <span className="wordmark__name">Ton Trajet Confort</span>
          </a>
          <button type="button" className="menu-btn" aria-expanded={menuOpen} aria-controls="main-nav" onClick={() => setMenuOpen((o) => !o)}>
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              {menuOpen ? <path d="M6 6l12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
            Menu
          </button>
          <nav aria-label="Menu principal" id="main-nav" className={menuOpen ? 'is-open' : undefined}>
            <ul className="nav">
              {NAV.map((n) => (
                <li key={n.path}>
                  <a href={`#/${n.path}`} onClick={() => setMenuOpen(false)} aria-current={current(n.path) ? 'page' : undefined}>
                    {n.path === 'profil' && initial && (
                      <span className="avatar-dot" aria-hidden="true" style={{ background: avatarColour(identity.avatar) }}>
                        {initial}
                      </span>
                    )}
                    {n.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </header>
      {/* before the main region, so with large text it can sit in the page flow (DES-011) */}
      <div role="status" aria-live="polite" className={toast ? 'toast' : 'visually-hidden'}>
        {toast}
      </div>
      {toast && messagesStay() && (
        <button type="button" className="btn btn--quiet btn--small toast__close" onClick={dismissToast}>
          Fermer le message
        </button>
      )}
      <main id="contenu" ref={main} tabIndex={-1} className={page === '' ? 'main main--planner' : 'main'}>
        <Suspense fallback={<p className="page hint">Chargement…</p>}>{view}</Suspense>
      </main>
    </>
  );
}
