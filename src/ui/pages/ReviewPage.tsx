import { useState } from 'react';
import { CRITERIA_LABELS, type Criteria } from '../../core/profiles';
import { accountsAvailable, submitReview } from '../../services/community';
import { useStore } from '../store';

const COMFORT = [
  ['facile', 'Facile'],
  ['correct', 'Correct'],
  ['difficile', 'Difficile'],
] as const;

export function ReviewPage({ index }: { index: number }) {
  const { outcome } = useStore();
  const route = outcome?.answer.ok ? outcome.answer.routes[index] : undefined;
  const [rating, setRating] = useState(0);
  const [comfort, setComfort] = useState<'facile' | 'correct' | 'difficile' | ''>('');
  const [criteria, setCriteria] = useState<Record<string, number>>({});
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState<string | null>(null);

  if (!outcome || !route) {
    return (
      <div className="page">
        <h1>Avis sur le trajet</h1>
        <p>
          L’avis porte sur un trajet calculé pendant cette visite. <a href="#/">Chercher un trajet</a>
        </p>
      </div>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!rating || !comfort) {
      setError('Donnez une note générale et dites si le trajet était facile, correct ou difficile.');
      return;
    }
    setError('');
    const res = await submitReview({
      routeTitle: route!.title,
      from: outcome!.plan.from?.label ?? '',
      to: outcome!.plan.to?.label ?? '',
      profileId: outcome!.profile.id,
      length: route!.length,
      duration: route!.duration,
      rating,
      comfort,
      criteria,
      comment: comment.trim().slice(0, 1000),
    });
    setDone(res.synced ? 'Merci, votre avis est enregistré et partagé avec l’équipe.' : 'Merci, votre avis est enregistré sur cet appareil.');
  }

  if (done) {
    return (
      <div className="page">
        <h1>Merci</h1>
        <p role="status">{done}</p>
        <p>Un endroit précis posait problème (marche, obstacle, trottoir étroit…) ?</p>
        <p>
          <a className="btn" href="#/signaler">
            Signaler un problème
          </a>{' '}
          <a className="btn btn--quiet" href="#/">
            Nouveau trajet
          </a>
        </p>
      </div>
    );
  }

  const keys = Object.keys(CRITERIA_LABELS) as (keyof Criteria)[];
  return (
    <div className="page">
      <h1>Avis sur le trajet</h1>
      <p className="lead">
        {route.title} : {outcome.plan.from?.label} → {outcome.plan.to?.label}
      </p>
      <form onSubmit={submit} noValidate>
        <fieldset>
          <legend>Note générale (obligatoire)</legend>
          <div className="choices">
            {[1, 2, 3, 4, 5].map((n) => (
              <label className="choice" key={n}>
                <input type="radio" name="rating" checked={rating === n} onChange={() => setRating(n)} />
                <span>
                  {n} sur 5
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>Pour vous, ce trajet était (obligatoire)</legend>
          <div className="choices">
            {COMFORT.map(([v, l]) => (
              <label className="choice" key={v}>
                <input type="radio" name="comfort" checked={comfort === v} onChange={() => setComfort(v)} />
                <span>{l}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <p className="hint">Si vous le souhaitez, notez chaque critère de 1 (très mal) à 5 (très bien).</p>
        {keys.map((k) => (
          <fieldset key={k}>
            <legend>
              {CRITERIA_LABELS[k]} <span className="hint">(facultatif)</span>
            </legend>
            <div className="choices">
              {[1, 2, 3, 4, 5].map((n) => (
                <label className="choice" key={n}>
                  <input type="radio" name={`c-${k}`} checked={criteria[k] === n} onChange={() => setCriteria({ ...criteria, [k]: n })} />
                  <span>{n}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        <div className="field">
          <label htmlFor="review-comment">
            Commentaire <span className="hint">(facultatif, 1000 caractères au plus ; évitez les données personnelles)</span>
          </label>
          <textarea id="review-comment" maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} />
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn">
          Envoyer mon avis
        </button>
        {!accountsAvailable && <p className="hint">Les comptes ne sont pas encore ouverts : l’avis reste sur cet appareil.</p>}
      </form>
    </div>
  );
}
