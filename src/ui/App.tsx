import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useRoute, useStore } from './store';
import { Planner } from './pages/Planner';
import { resolvedTheme } from './theme';
import { Logo } from './components/Logo';
import { avatarColour } from './avatars';

// pages away from the planner are downloaded when first opened (and kept by the offline cache)
const WhyPage = lazy(() => import('./pages/WhyPage').then((m) => ({ default: m.WhyPage })));
const GuidancePage = lazy(() => import('./pages/GuidancePage').then((m) => ({ default: m.GuidancePage })));
const ReviewPage = lazy(() => import('./pages/ReviewPage').then((m) => ({ default: m.ReviewPage })));
const ReportPage = lazy(() => import('./pages/ReportPage').then((m) => ({ default: m.ReportPage })));
const AccountPage = lazy(() => import('./pages/AccountPage').then((m) => ({ default: m.AccountPage })));
const SpacePage = lazy(() => import('./pages/SpacePage').then((m) => ({ default: m.SpacePage })));
const ModePage = lazy(() => import('./pages/ModePage').then((m) => ({ default: m.ModePage })));
const WelcomePage = lazy(() => import('./pages/WelcomePage').then((m) => ({ default: m.WelcomePage })));
const SourcesPage = lazy(() => import('./pages/SourcesPage').then((m) => ({ default: m.SourcesPage })));

const NAV = [
  { path: '', label: 'Itinéraire' },
  { path: 'espace', label: 'Mon espace' },
  { path: 'signaler', label: 'Signaler' },
  { path: 'sources', label: 'Sources' },
];

/** Older addresses keep working. */
const ALIASES: Record<string, string> = { profil: 'espace', methode: 'sources' };

const TITLES: Record<string, string> = {
  '': 'Itinéraire',
  pourquoi: 'Pourquoi ce trajet',
  guidage: 'Guidage',
  avis: 'Avis sur le trajet',
  signaler: 'Signaler un problème',
  espace: 'Mon espace',
  modes: 'Régler un mode',
  bienvenue: 'Bienvenue',
  compte: 'Compte',
  sources: 'Sources et données',
};

/** The launch screen in index.html leaves once the app is drawn: it never waits longer than the real loading. */
function hideLaunch() {
  const el = document.getElementById('launch');
  if (!el) return;
  el.dataset.state = 'done';
  window.setTimeout(() => el.remove(), 260);
}

export function App() {
  const route = useRoute();
  const raw = route[0] ?? '';
  const page = ALIASES[raw] ?? raw;
  const param = route[1] ?? '';
  const index = Number(param) || 0;
  const { toast, theme, setTheme, identity } = useStore();
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(hideLaunch, []);

  // Each view gets its own document title; focus moves to the main region on navigation.
  useEffect(() => {
    setMenuOpen(false);
    document.title = `${TITLES[page] ?? 'Page introuvable'} · Ton Trajet Confort`;
    if (first.current) {
      first.current = false;
      return;
    }
    main.current?.focus();
  }, [page, param]);

  let view;
  switch (page) {
    case '':
      view = <Planner />;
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
    case 'espace':
      view = <SpacePage />;
      break;
    case 'modes':
      view = <ModePage id={param} />;
      break;
    case 'bienvenue':
      view = <WelcomePage />;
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

  const shown = resolvedTheme(theme);
  const initial = identity.name.trim().charAt(0).toUpperCase();
  const current = (path: string) => page === path || (path === 'espace' && (page === 'modes' || page === 'compte' || page === 'bienvenue'));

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
          <button
            type="button"
            className="theme-btn"
            onClick={() => setTheme(shown === 'dark' ? 'light' : 'dark')}
            aria-label={shown === 'dark' ? 'Passer au thème clair' : 'Passer au thème sombre'}
            title={shown === 'dark' ? 'Thème clair' : 'Thème sombre'}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              {shown === 'dark' ? (
                <>
                  <circle cx="12" cy="12" r="4.2" />
                  <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
                </>
              ) : (
                <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
              )}
            </svg>
          </button>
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
                    {n.path === 'espace' && initial && (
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
      <main id="contenu" ref={main} tabIndex={-1} className={page === '' ? 'main main--planner' : 'main'}>
        <Suspense fallback={<p className="page hint">Chargement…</p>}>{view}</Suspense>
      </main>
      <div role="status" aria-live="polite" className={toast ? 'toast' : 'visually-hidden'}>
        {toast}
      </div>
    </>
  );
}
