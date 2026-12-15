import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useRoute, useStore } from './store';
import { Planner } from './pages/Planner';
import { ProfilePage } from './pages/ProfilePage';

// pages away from the planner are downloaded when first opened (and kept by the offline cache)
const WhyPage = lazy(() => import('./pages/WhyPage').then((m) => ({ default: m.WhyPage })));
const GuidancePage = lazy(() => import('./pages/GuidancePage').then((m) => ({ default: m.GuidancePage })));
const ReviewPage = lazy(() => import('./pages/ReviewPage').then((m) => ({ default: m.ReviewPage })));
const ReportPage = lazy(() => import('./pages/ReportPage').then((m) => ({ default: m.ReportPage })));
const AccountPage = lazy(() => import('./pages/AccountPage').then((m) => ({ default: m.AccountPage })));
const MethodPage = lazy(() => import('./pages/MethodPage').then((m) => ({ default: m.MethodPage })));

const NAV = [
  { path: '', label: 'Itinéraire' },
  { path: 'profil', label: 'Mon profil' },
  { path: 'signaler', label: 'Signaler' },
  { path: 'compte', label: 'Compte' },
  { path: 'methode', label: 'Méthode et sources' },
];

const TITLES: Record<string, string> = {
  '': 'Itinéraire',
  pourquoi: 'Pourquoi ce trajet',
  guidage: 'Guidage',
  avis: 'Avis sur le trajet',
  signaler: 'Signaler un problème',
  profil: 'Mon profil',
  compte: 'Compte',
  methode: 'Méthode et sources',
};

export function App() {
  const route = useRoute();
  const page = route[0] ?? '';
  const index = Number(route[1] ?? 0) || 0;
  const { toast } = useStore();
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);
  const [menuOpen, setMenuOpen] = useState(false);

  // Each view gets its own document title; focus moves to the main region on navigation.
  useEffect(() => {
    setMenuOpen(false);
    document.title = `${TITLES[page] ?? 'Page introuvable'} · Ton Trajet Confort`;
    if (first.current) {
      first.current = false;
      return;
    }
    main.current?.focus();
  }, [page, index]);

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
    case 'profil':
      view = <ProfilePage />;
      break;
    case 'compte':
      view = <AccountPage />;
      break;
    case 'methode':
      view = <MethodPage />;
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

  return (
    <>
      <a className="skip-link" href="#contenu" onClick={(e) => (e.preventDefault(), main.current?.focus())}>
        Aller au contenu
      </a>
      <header className="site-header">
        <div className="site-header__inner">
          <a className="wordmark" href="#/">
            <svg className="wordmark__mark" width="38" height="26" viewBox="0 0 38 26" aria-hidden="true">
              <path d="M3.5 2h24.2c.8 0 1.5.4 2 1l5.6 8.2c.7 1 .7 2.4 0 3.5L29.7 23c-.5.6-1.2 1-2 1H3.5A2.5 2.5 0 0 1 1 21.5v-17A2.5 2.5 0 0 1 3.5 2z" fill="#f2c230" />
              <path d="M7 17.5c4.2 0 5-9 10-9s5.2 5.5 10 5.5" fill="none" stroke="#13201c" strokeWidth="2.6" strokeLinecap="round" />
              <circle cx="7" cy="17.5" r="2.3" fill="#13201c" />
            </svg>
            <span>Ton Trajet Confort</span>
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
                  <a href={`#/${n.path}`} onClick={() => setMenuOpen(false)} aria-current={page === n.path ? 'page' : undefined}>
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
