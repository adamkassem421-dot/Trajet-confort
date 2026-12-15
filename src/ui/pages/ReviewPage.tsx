import { useState } from 'react';
import { CRITERIA_LABELS, type Criteria } from '../../core/profiles';
import { END_KEY, type TripEnd } from '../../core/guidance';
import { accountsAvailable, submitReview } from '../../services/community';
import { useStore } from '../store';

const COMFORT = [
  ['facile', 'Facile'],
  ['correct', 'Correct'],
  ['difficile', 'Difficile'],
] as const;

const END_WORDS: Record<TripEnd, string> = { arrived: 'arrivée détectée', ended: 'trajet terminé avant l’arrivée', abandoned: 'trajet interrompu' };

function readEnd(): TripEnd | undefined {
  try {
    const v = sessionStorage.getItem(END_KEY);
    return v === 'arrived' || v === 'ended' || v === 'abandoned' ? v : undefined;
  } catch {
    return undefined;
  }
}

/** « Avis sur le trajet »: one required answer (the stars), everything else optional and folded. */
/** What each number of stars means, said with the choice. */
const STAR_WORDS = ['très difficile', 'difficile', 'correct', 'agréable', 'parfait'];

export function ReviewPage({ index }: { index: number }) {
  const { outcome } = useStore();
  const route = outcome?.answer.ok ? outcome.answer.routes[index] : undefined;
  const [rating, setRating] = useState(0);
  const [comfort, setComfort] = useState<'facile' | 'correct' | 'difficile' | ''>('');
  const [criteria, setCriteria] = useState<Record<string, number>>({});
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<{ title: string; text: string } | null>(null);
  const [end] = useState(readEnd);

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
    if (!rating) {
      setError('Choisissez une note de 1 à 5 étoiles.');
      document.getElementById('star-1')?.focus();
      return;
    }
    setError('');
    setSending(true);
    try {
      const res = await submitReview({
        routeTitle: route!.title,
        from: outcome!.plan.from?.label ?? '',
        to: outcome!.plan.to?.label ?? '',
        profileId: outcome!.mode.id,
        length: route!.length,
        duration: route!.duration,
        rating,
        ...(comfort ? { comfort } : {}),
        ...(end ? { end } : {}),
        criteria,
        comment: comment.trim().slice(0, 1000),
      });
      if (!res.ok && !res.synced) setDone({ title: 'Avis non enregistré', text: 'Le stockage de cet appareil est plein ou désactivé : l’avis n’a pas pu être gardé.' });
      else if (res.synced) setDone({ title: 'Merci', text: 'Votre avis est enregistré sur cet appareil et envoyé à l’équipe.' });
      else if (res.failed) setDone({ title: 'Merci', text: 'Votre avis est enregistré sur cet appareil. L’envoi à l’équipe a échoué : il n’est pas partagé.' });
      else setDone({ title: 'Merci', text: 'Votre avis est enregistré sur cet appareil seulement. Il n’est envoyé à personne.' });
    } catch {
      setError('L’avis n’a pas pu être enregistré. Réessayez.');
    } finally {
      setSending(false);
    }
  }

  if (done) {
    return (
      <div className="page">
        <h1>{done.title}</h1>
        <p role="status">{done.text}</p>
        <p>Un endroit précis posait problème (marche, obstacle, trottoir étroit…) ?</p>
        <div className="ask__actions">
          <a className="btn" href="#/signaler">
            Signaler un problème
          </a>
          <a className="btn btn--quiet" href="#/">
            Nouveau trajet
          </a>
        </div>
      </div>
    );
  }

  const keys = Object.keys(CRITERIA_LABELS) as (keyof Criteria)[];
  return (
    <div className="page page--narrow">
      <h1>Avis sur le trajet</h1>
      <p className="lead">
        {route.title} : {outcome.plan.from?.label} → {outcome.plan.to?.label}
        {end && <span className="hint"> ({END_WORDS[end]})</span>}
      </p>
      <form onSubmit={submit} noValidate>
        <fieldset className="stars-field" aria-describedby={error ? 'review-error' : undefined}>
          <legend>Votre note</legend>
          <div className="stars">
            {[1, 2, 3, 4, 5].map((n) => (
              <label className="star" key={n} data-on={n <= rating || undefined}>
                <input id={`star-${n}`} type="radio" name="rating" checked={rating === n} onChange={() => setRating(n)} aria-invalid={!!error || undefined} />
                <svg width="34" height="34" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="m12 3.2 2.7 5.5 6 .9-4.4 4.2 1 6-5.3-2.8-5.3 2.8 1-6L3.3 9.6l6-.9Z" />
                </svg>
                <span className="visually-hidden">
                  {n} étoile{n > 1 ? 's' : ''} sur 5 : {STAR_WORDS[n - 1]}
                </span>
              </label>
            ))}
          </div>
          <p className="hint stars-said" aria-live="polite">{rating ? `${rating} sur 5 : ${STAR_WORDS[rating - 1]}` : '1 : très difficile … 5 : parfait. Seule la note est demandée.'}</p>
        </fieldset>

        <details className="optional">
          <summary>Ajouter des précisions (facultatif)</summary>
          <fieldset>
            <legend>Pour vous, ce trajet était</legend>
            <div className="choices">
              {COMFORT.map(([v, l]) => (
                <label className="choice" key={v}>
                  <input type="radio" name="comfort" checked={comfort === v} onChange={() => setComfort(v)} />
                  <span>{l}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <p className="hint">Notez les critères qui vous parlent, de 1 (très mal) à 5 (très bien).</p>
          {keys.map((k) => (
            <fieldset key={k} className="criterion-rate">
              <legend>{CRITERIA_LABELS[k]}</legend>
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
            <label htmlFor="review-comment">Commentaire</label>
            <textarea id="review-comment" maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} aria-describedby="review-comment-hint" />
            <p id="review-comment-hint" className="hint">
              1000 caractères au plus. Évitez les données personnelles.
            </p>
          </div>
        </details>

        {error && (
          <p id="review-error" className="error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn btn--go" disabled={sending}>
          {sending ? 'Envoi…' : 'Enregistrer mon avis'}
        </button>
        <p className="hint">
          {accountsAvailable
            ? 'Connecté, votre avis est aussi envoyé à l’équipe, sans les adresses. Sans compte, il reste sur cet appareil.'
            : 'Les comptes ne sont pas encore ouverts : l’avis reste sur cet appareil et n’est envoyé à personne.'}
        </p>
      </form>
    </div>
  );
}
