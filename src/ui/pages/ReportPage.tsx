import { useEffect, useMemo, useState } from 'react';
import type { ReportCategory } from '../../core/cost';
import { haversine, type LonLat } from '../../core/geo';
import { REPORT_LABELS } from '../../core/summary';
import { accountsAvailable, confirmReport, currentUser, submitReport } from '../../services/community';
import { engine } from '../../services/engine';
import { LazyMap as MapView, type MapMarker } from '../components/LazyMap';
import { AddressField } from '../components/AddressField';
import type { Place } from '../../services/geocode';
import { useStore } from '../store';

const CATEGORIES = Object.keys(REPORT_LABELS) as ReportCategory[];

const STATUS: Record<string, string> = { new: 'à confirmer', confirmed: 'confirmé par la communauté', contested: 'contesté, en vérification', rejected: 'écarté' };

export function ReportPage() {
  const { reports, refreshReports, notify, network } = useStore();
  const [category, setCategory] = useState<ReportCategory | ''>('');
  const [at, setAt] = useState<LonLat | null>(null);
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [locating, setLocating] = useState(false);
  const [place, setPlace] = useState<Place | null>(null);

  useEffect(() => {
    currentUser().then((u) => setSignedIn(!!u));
  }, []);

  function useMyPosition() {
    if (!navigator.geolocation) return setError('La localisation n’est pas disponible sur cet appareil. Touchez la carte à l’endroit du problème.');
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setLocating(false);
        setAt([p.coords.longitude, p.coords.latitude]);
        setError('');
      },
      () => {
        setLocating(false);
        setError('Localisation impossible. Touchez la carte à l’endroit du problème.');
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!category) return setError('Choisissez le type de problème.');
    if (!at) return setError('Indiquez où se trouve le problème : votre position ou un point sur la carte.');
    const [w, s, east, n] = network?.area.bbox ?? [4.768, 45.707, 4.921, 45.809];
    if (at[0] < w || at[0] > east || at[1] < s || at[1] > n) return setError('Ce point est en dehors de Lyon et Villeurbanne.');
    setBusy(true);
    setError('');
    try {
      const edge = await engine.nearestEdge(at);
      const res = await submitReport({ category, lon: at[0], lat: at[1], edge, comment: comment.trim().slice(0, 300) });
      notify(res.message);
      setCategory('');
      setComment('');
      setAt(null);
      refreshReports();
    } catch (err) {
      setError(`Envoi impossible : ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  async function vote(id: string, agrees: boolean) {
    const ok = await confirmReport(id, agrees);
    notify(ok ? 'Merci, votre réponse est enregistrée.' : 'Connectez-vous pour confirmer un signalement.');
    if (ok) refreshReports();
  }

  const nearby = useMemo(() => {
    const ref = at ?? null;
    return reports
      .filter((r) => !ref || haversine(ref, [r.lon, r.lat]) < 400)
      .slice(0, 20);
  }, [reports, at]);

  const markers: MapMarker[] = [
    ...nearby.map((r) => ({ at: [r.lon, r.lat] as LonLat, kind: 'report' as const, label: REPORT_LABELS[r.category] ?? r.category })),
    ...(at ? [{ at, kind: 'pick' as const, label: 'Point choisi' }] : []),
  ];

  return (
    <div className="page">
      <h1>Signaler un problème</h1>
      <p className="lead">Une marche, un trottoir encombré, un ascenseur en panne : dites-le, les trajets en tiendront compte.</p>
      <p className="hint">
        {accountsAvailable
          ? signedIn
            ? 'Votre signalement sera partagé. Il devient « confirmé » quand 3 personnes différentes le voient aussi ; en cas de désaccord, l’équipe vérifie.'
            : 'Sans compte, le signalement reste sur cet appareil et ne sert qu’à vos trajets. Connectez-vous pour le partager.'
          : 'Pour l’instant, les signalements restent sur cet appareil et servent à vos propres trajets. Le partage arrivera avec l’ouverture des comptes.'}{' '}
        Pas de photo ni de donnée personnelle.
      </p>

      <form onSubmit={submit} noValidate>
        <fieldset>
          <legend>Type de problème</legend>
          <div className="choices">
            {CATEGORIES.map((c) => (
              <label className="choice" key={c}>
                <input type="radio" name="category" checked={category === c} onChange={() => setCategory(c)} />
                <span>{REPORT_LABELS[c]![0]!.toUpperCase() + REPORT_LABELS[c]!.slice(1)}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>Où ?</legend>
          <button type="button" className="btn btn--quiet" onClick={useMyPosition} disabled={locating}>
            {locating ? 'Localisation…' : 'Utiliser ma position'}
          </button>
          <AddressField label="Ou l’adresse du problème" value={place} onChange={(p) => { setPlace(p); if (p) setAt(p.position); }} />
          <p className="hint" style={{ marginTop: 'var(--space-5)' }}>
            Ou touchez la carte à l’endroit exact.
            {at && ` Point choisi : ${at[1].toFixed(5)}, ${at[0].toFixed(5)}.`}
          </p>
          <div className="map-wrap--inline">
            <MapView label="Carte pour placer le signalement" markers={markers} onPick={setAt} pickHint="Touchez l’endroit du problème" fit={at ? [at] : undefined} />
          </div>
        </fieldset>

        <div className="field">
          <label htmlFor="report-comment">
            Précision <span className="hint">(facultatif, 300 caractères au plus)</span>
          </label>
          <textarea id="report-comment" maxLength={300} value={comment} onChange={(e) => setComment(e.target.value)} />
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn" disabled={busy}>
          {busy ? 'Envoi…' : 'Envoyer le signalement'}
        </button>
      </form>

      <h2>{at ? 'Signalements à moins de 400 m' : 'Signalements en cours'}</h2>
      {nearby.length === 0 ? (
        <p>Aucun signalement en cours{at ? ' autour de ce point' : ''}.</p>
      ) : (
        <ul className="report-list">
          {nearby.map((r) => (
            <li key={r.id}>
              <strong>{REPORT_LABELS[r.category]}</strong>, {STATUS[r.status]}
              {r.confirmations > 1 ? `, vu par ${r.confirmations} personnes` : ''}
              <span className="hint">, signalé le {new Date(r.createdAt).toLocaleDateString('fr-FR')}</span>
              {r.comment && <p>{r.comment}</p>}
              {signedIn && !r.mine && (
                <div className="route__actions">
                  <button type="button" className="btn btn--quiet btn--small" onClick={() => vote(r.id, true)}>
                    Je confirme
                  </button>
                  <button type="button" className="btn btn--quiet btn--small" onClick={() => vote(r.id, false)}>
                    Ce n’est plus le cas
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
