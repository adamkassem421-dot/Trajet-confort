import { useEffect, useRef } from 'react';
import { useRoute, useStore } from './store';
import { Planner } from './pages/Planner';
import { WhyPage } from './pages/WhyPage';
import { GuidancePage } from './pages/GuidancePage';
import { ReviewPage } from './pages/ReviewPage';
import { ReportPage } from './pages/ReportPage';
import { ProfilePage } from './pages/ProfilePage';
import { AccountPage } from './pages/AccountPage';
import { MethodPage } from './pages/MethodPage';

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

  // Each view gets its own document title; focus moves to the main region on navigation.
  useEffect(() => {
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
            <svg width="34" height="22" viewBox="0 0 34 22" aria-hidden="true">
              <path d="M2 18c6 0 7-14 14-14s7 9 16 9" fill="none" stroke="#7fc3cc" strokeWidth="3" strokeLinecap="round" />
              <circle cx="2.5" cy="18" r="2.5" fill="#fff" />
              <circle cx="31.5" cy="13" r="2.5" fill="#fff" />
            </svg>
            Ton Trajet Confort
          </a>
          <nav aria-label="Menu principal">
            <ul className="nav">
              {NAV.map((n) => (
                <li key={n.path}>
                  <a href={`#/${n.path}`} aria-current={page === n.path ? 'page' : undefined}>
                    {n.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </header>
      <main id="contenu" ref={main} tabIndex={-1} className={page === '' ? 'main main--planner' : 'main'}>
        {view}
      </main>
      <div role="status" aria-live="polite" className={toast ? 'toast' : 'visually-hidden'}>
        {toast}
      </div>
    </>
  );
}
