import { PersonGlyph } from '../components/PersonGlyph';
import { useEffect, useRef, useState } from 'react';
import { NO_PERSONAL, type Identity, type Personal } from '../../core/profiles';
import { AVATAR_NAMES, AVATARS } from '../avatars';
import { NeedsFields, PACES } from '../components/NeedsFields';
import { ProfileIcon } from '../components/ProfileIcon';
import { useStore } from '../store';

const STEPS = ['Vous', 'Votre rythme', 'Ce qui compte', 'Vos besoins'] as const;
/** The everyday modes offered as a starting point; accessibility needs are asked at step 4. */
const STARTERS = ['quotidien', 'presse', 'prendre-air', 'decouverte', 'effort-limite', 'poussette'];

/**
 * Four optional questions, then a summary. Nothing is saved before « Valider »: strict
 * constraints are never changed without the person seeing and accepting them.
 */
export function WelcomePage() {
  const store = useStore();
  const [step, setStep] = useState(0);
  const [identity, setIdentity] = useState<Identity>(store.identity);
  const [personal, setPersonal] = useState<Personal>({ ...store.personal });
  const [modeId, setModeId] = useState(store.activeProfile.id);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), [step]);

  const summary = step === STEPS.length;
  const mode = store.profiles.find((p) => p.id === modeId) ?? store.activeProfile;
  const needs = needsList(personal);

  function skipAll() {
    store.setPersonal({ ...store.personal, onboarding: 'skipped' });
    location.hash = '#/';
  }
  function validate() {
    store.setIdentity({ ...identity, name: identity.name.trim().slice(0, 40) });
    store.setPersonal({ ...personal, onboarding: 'done' });
    store.setActiveProfileId(modeId);
    if (!store.shownModes.includes(modeId)) store.setShownModes([modeId, ...store.shownModes]);
    store.notify('Vos préférences sont enregistrées sur cet appareil.');
    location.hash = '#/';
  }

  return (
    <div className="page page--narrow welcome">
      <ol className="welcome__steps" aria-label="Étapes">
        {STEPS.map((s, i) => (
          <li key={s} aria-current={i === step ? 'step' : undefined} data-done={i < step || undefined}>
            <span className="visually-hidden">Étape {i + 1} : </span>
            {s}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <section>
          <h1 ref={heading} tabIndex={-1}>
            Comment souhaitez-vous qu’on vous appelle ?
          </h1>
          <p className="hint">Facultatif. Le prénom sert seulement à vous saluer : il ne change jamais le calcul.</p>
          <div className="field">
            <label htmlFor="w-name">Prénom ou pseudo</label>
            <input id="w-name" type="text" autoComplete="given-name" maxLength={40} value={identity.name} onChange={(e) => setIdentity({ ...identity, name: e.target.value })} />
          </div>
          <fieldset>
            <legend>Avatar</legend>
            <div className="avatars">
              {AVATARS.map(([id, colour]) => (
                <label className="avatar-choice" key={id}>
                  <input type="radio" name="w-avatar" checked={(identity.avatar || 'vert') === id} onChange={() => setIdentity({ ...identity, avatar: id })} />
                  <span style={{ background: colour }} aria-hidden="true">
                    {identity.name.trim().charAt(0).toUpperCase() || <PersonGlyph />}
                  </span>
                  <span className="visually-hidden">{AVATAR_NAMES[id]}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </section>
      )}

      {step === 1 && (
        <section>
          <h1 ref={heading} tabIndex={-1}>
            À quel rythme marchez-vous ?
          </h1>
          <fieldset>
            <legend className="visually-hidden">Rythme de marche</legend>
            <div className="tiles">
              {PACES.map(([v, l, d]) => (
                <label className="tile" key={v}>
                  <input type="radio" name="w-pace" checked={personal.pace === v} onChange={() => setPersonal({ ...personal, pace: v })} />
                  <span>
                    <b>{l}</b>
                    <small>{d}</small>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <p className="hint">Les durées s’adaptent. Après quelques trajets guidés, votre vitesse réelle pourra être proposée.</p>
        </section>
      )}

      {step === 2 && (
        <section>
          <h1 ref={heading} tabIndex={-1}>
            Qu’est-ce qui compte le plus, d’habitude ?
          </h1>
          <fieldset>
            <legend className="visually-hidden">Mode de départ</legend>
            <div className="tiles">
              {store.profiles
                .filter((p) => STARTERS.includes(p.id))
                .map((p) => (
                  <label className="tile" key={p.id}>
                    <input type="radio" name="w-mode" checked={modeId === p.id} onChange={() => setModeId(p.id)} aria-describedby={`w-mode-${p.id}`} />
                    <span>
                      <ProfileIcon id={p.id} />
                      {p.label}
                      <small id={`w-mode-${p.id}`}>{p.description}</small>
                    </span>
                  </label>
                ))}
            </div>
          </fieldset>
          <p className="hint">Vous changerez de mode en un geste, trajet par trajet.</p>
        </section>
      )}

      {step === 3 && (
        <section>
          <h1 ref={heading} tabIndex={-1}>
            Avez-vous des besoins particuliers ?
          </h1>
          <p className="hint">Ce que vous cochez ici deviendra une contrainte stricte, appliquée à tous vos trajets. Rien ne change avant le résumé.</p>
          <NeedsFields value={personal} onChange={setPersonal} idPrefix="w" />
          <button type="button" className="link-btn" onClick={() => setPersonal({ ...personal, constraints: NO_PERSONAL.constraints, rolling: false, breaks: false })}>
            Aucun besoin particulier
          </button>
        </section>
      )}

      {summary && (
        <section>
          <h1 ref={heading} tabIndex={-1}>
            Votre résumé
          </h1>
          <dl className="summary-list">
            <div>
              <dt>Prénom</dt>
              <dd>{identity.name.trim() || 'Non renseigné'}</dd>
            </div>
            <div>
              <dt>Rythme</dt>
              <dd>{PACES.find(([v]) => v === personal.pace)?.[1]}</dd>
            </div>
            <div>
              <dt>Mode habituel</dt>
              <dd>{mode.label}</dd>
            </div>
            <div>
              <dt>Contraintes strictes, pour tous les trajets</dt>
              <dd>{needs.length ? needs.join(', ') : 'Aucune'}</dd>
            </div>
          </dl>
          {needs.length > 0 && <p className="status">En validant, ces contraintes s’appliquent à chaque trajet, quel que soit le mode. Vous pourrez les changer dans Mon espace.</p>}
          <p className="hint">Tout est gardé sur cet appareil seulement.</p>
        </section>
      )}

      <div className="welcome__nav">
        {step > 0 && (
          <button type="button" className="btn btn--quiet" onClick={() => setStep(step - 1)}>
            Retour
          </button>
        )}
        {summary ? (
          <button type="button" className="btn btn--go" onClick={validate}>
            Valider
          </button>
        ) : (
          <>
            <button type="button" className="btn" onClick={() => setStep(step + 1)}>
              {step === STEPS.length - 1 ? 'Voir le résumé' : 'Suivant'}
            </button>
            <button type="button" className="link-btn" onClick={() => setStep(step + 1)}>
              Passer cette question
            </button>
          </>
        )}
      </div>
      <p>
        <button type="button" className="link-btn welcome__skip" onClick={skipAll}>
          Tout passer et chercher un trajet
        </button>
      </p>
    </div>
  );
}

function needsList(p: Personal): string[] {
  const out: string[] = [];
  if (p.rolling) out.push('trajet en fauteuil roulant');
  if (p.constraints.stairs === 'forbid') out.push('sans escaliers');
  if (p.constraints.stairs === 'avoid') out.push('escaliers évités si possible');
  if (p.constraints.maxSlope !== null) out.push(`${p.rolling ? 'pente' : 'montée'} de ${p.constraints.maxSlope.toLocaleString('fr-FR')} % au plus`);
  if (!p.rolling && p.constraints.maxDown != null) out.push(`descente de ${p.constraints.maxDown.toLocaleString('fr-FR')} % au plus`);
  if (p.constraints.minSidewalk !== null) out.push(`trottoirs de ${p.constraints.minSidewalk.toLocaleString('fr-FR')} m au moins`);
  if (p.constraints.avoidRough) out.push('pavés évités');
  if (p.breaks) out.push('bancs pour les pauses');
  return out;
}
