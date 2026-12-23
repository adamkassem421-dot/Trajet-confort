import { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { REPORT_LABELS, fmtDist, fmtDuration } from '../../core/summary';
import { accountsAvailable, currentUser, myReviews, sendMagicLink, onAuthChange, signOut, syncProfiles } from '../../services/community';
import { clearAll, load, save } from '../../services/storage';
import type { Report } from '../../services/community';
import { useStore } from '../store';

export function AccountPage() {
  const { profiles, replaceProfiles, notify } = useStore();
  const [user, setUser] = useState<User | null>(null);
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const reviews = myReviews();
  const reports = load<Report[]>('reports', []);
  // until real accounts open, a local demonstration account shows the journey (Adam, 22/12)
  const [demo, setDemo] = useState<{ pseudo: string; createdAt: string } | null>(() => load('demoAccount', null));
  const [pseudo, setPseudo] = useState('');
  const [pseudoError, setPseudoError] = useState('');

  function createDemo(e: React.FormEvent) {
    e.preventDefault();
    const name = pseudo.trim().slice(0, 40);
    if (!name) {
      setPseudoError('Choisissez un pseudo, par exemple « Camille ».');
      return;
    }
    const account = { pseudo: name, createdAt: new Date().toISOString() };
    save('demoAccount', account);
    setDemo(account);
    setPseudoError('');
    notify('Compte de démonstration créé sur cet appareil.');
  }

  useEffect(() => {
    currentUser().then(setUser);
    return onAuthChange(setUser);
  }, []);

  useEffect(() => {
    if (user) void syncProfiles(profiles).then(replaceProfiles);
    // sync once per sign-in
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Saisissez une adresse e-mail complète, par exemple prenom@exemple.fr.');
      return;
    }
    setError('');
    const res = await sendMagicLink(email.trim());
    if (res.ok) setMessage(res.message);
    else setError(res.message);
  }

  function clear() {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    clearAll();
    notify('Les données de cet appareil sont effacées.');
    window.setTimeout(() => location.reload(), 800);
  }

  return (
    <div className="page">
      <h1>Compte</h1>
      <p className="lead">Le compte est facultatif. Sans compte, tout fonctionne et vos réglages restent sur cet appareil.</p>

      {!accountsAvailable ? (
        demo ? (
          <div className="panel">
            <h2>
              Bonjour {demo.pseudo} <span className="demo-badge">Démonstration</span>
            </h2>
            <p>Ce compte n’existe que sur cet appareil : rien n’est envoyé. Les vrais comptes, avec un lien de connexion par e-mail, permettront de retrouver vos réglages ailleurs et de partager vos signalements.</p>
            <p className="hint">Créé le {new Date(demo.createdAt).toLocaleDateString('fr-FR')}.</p>
            <button
              type="button"
              className="btn btn--quiet"
              onClick={() => {
                save('demoAccount', null);
                setDemo(null);
              }}
            >
              Fermer le compte de démonstration
            </button>
          </div>
        ) : (
          <form onSubmit={createDemo} noValidate className="panel">
            <h2>
              Créer un compte <span className="demo-badge">Démonstration</span>
            </h2>
            <p>Les vrais comptes ne sont pas encore ouverts. Ce compte de démonstration montre le parcours : il reste sur cet appareil, sans e-mail ni mot de passe.</p>
            <div className="field">
              <label htmlFor="demo-pseudo">Pseudo</label>
              <input id="demo-pseudo" type="text" autoComplete="nickname" maxLength={40} value={pseudo} onChange={(e) => setPseudo(e.target.value)} aria-invalid={!!pseudoError || undefined} aria-describedby={pseudoError ? 'demo-error' : undefined} />
            </div>
            {pseudoError && (
              <p id="demo-error" className="error" role="alert">
                {pseudoError}
              </p>
            )}
            <button type="submit" className="btn">
              Créer mon compte de démonstration
            </button>
          </form>
        )
      ) : user ? (
        <div className="panel">
          <h2>Connexion active : {user.email}</h2>
          <p>Vos profils sont synchronisés. Vos signalements sont partagés avec la communauté.</p>
          <button type="button" className="btn btn--quiet" onClick={() => signOut().then(() => setUser(null))}>
            Me déconnecter
          </button>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="panel">
          <h2>Se connecter sans mot de passe</h2>
          <p>Vous recevez un lien par e-mail. Ouvrez-le sur cet appareil pour être connecté.</p>
          <div className="field">
            <label htmlFor="email">Adresse e-mail</label>
            <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!error || undefined} aria-describedby={error ? 'email-error' : undefined} />
          </div>
          {error && (
            <p id="email-error" className="error" role="alert">
              {error}
            </p>
          )}
          {message && (
            <p className="status" role="status">
              {message}
            </p>
          )}
          <button type="submit" className="btn">
            Recevoir mon lien de connexion
          </button>
        </form>
      )}

      <h2>Mes avis</h2>
      {reviews.length === 0 ? (
        <p>Aucun avis pour l’instant. Après un trajet guidé, vous pourrez dire comment il s’est passé.</p>
      ) : (
        <ul className="report-list">
          {reviews.slice(0, 20).map((r) => (
            <li key={r.id}>
              <strong>
                {r.from} → {r.to}
              </strong>
              , {r.rating} sur 5{r.comfort ? `, ${r.comfort}` : ''}
              <span className="hint">
                , {fmtDist(r.length)} en {fmtDuration(r.duration)}, le {new Date(r.createdAt).toLocaleDateString('fr-FR')}
              </span>
            </li>
          ))}
        </ul>
      )}

      <h2>Mes signalements</h2>
      {reports.length === 0 ? (
        <p>
          Aucun signalement. <a href="#/signaler">Signaler un problème</a>
        </p>
      ) : (
        <ul className="report-list">
          {reports.slice(0, 20).map((r) => (
            <li key={r.id}>
              {REPORT_LABELS[r.category]}
              <span className="hint">, le {new Date(r.createdAt).toLocaleDateString('fr-FR')}</span>
            </li>
          ))}
        </ul>
      )}

      <h2>Mes données</h2>
      <p>
        Ce site ne mesure pas les visites et n’utilise aucun traceur. Votre position sert uniquement au calcul, sur votre appareil. Les adresses tapées sont envoyées au service de recherche d’adresses de l’IGN.
      </p>
      <button type="button" className="btn btn--quiet" onClick={clear}>
        {confirmClear ? 'Confirmer : tout effacer de cet appareil' : 'Effacer mes données de cet appareil'}
      </button>
      {confirmClear && <p className="hint">Profils, avis, signalements et vitesse mesurée seront supprimés de cet appareil.</p>}
    </div>
  );
}
