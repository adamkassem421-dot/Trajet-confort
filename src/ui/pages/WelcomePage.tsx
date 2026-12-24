import { useEffect, useRef, useState } from 'react';
import { effectiveProfile, rollingConstraints, type Constraints, type PaceHabit, type Personal } from '../../core/profiles';
import { seasonAt } from '../../core/season';
import { NeedsFields } from '../components/NeedsFields';
import { ProfileIcon } from '../components/ProfileIcon';
import { SEASON_WORDS } from '../components/SeasonNote';
import { load, save } from '../../services/storage';
import { useStore } from '../store';

/**
 * A first visit, one question per screen (Adam, 24/12): welcome, situation, what would help,
 * pace, then either a guest start or a (demonstration) account. Each screen has its own address,
 * so the browser's back button goes back one question. What the site deduces is listed beside
 * the questions and can be changed there; nothing is saved before the last button.
 */
export type WelcomeStep = '' | 'situation' | 'besoins' | 'rythme' | 'fin';
const QUESTIONS: WelcomeStep[] = ['situation', 'besoins', 'rythme', 'fin'];

/** The first answer sets a mode and, for a wheelchair, the strict limits that go with it (PERS-006). */
const WAYS: { id: string; mode: string; label: string; hint: string; apply: (p: Personal) => Personal }[] = [
  { id: 'marche', mode: 'quotidien', label: 'Je marche sans difficulté', hint: 'Un trajet simple et agréable.', apply: (p) => p },
  {
    id: 'fauteuil',
    mode: 'fauteuil',
    label: 'En fauteuil roulant',
    hint: 'Jamais de marches, pentes et trottoirs limités.',
    apply: (p) => ({ ...p, rolling: true, constraints: { ...rollingConstraints(p.constraints), avoidRough: true } }),
  },
  { id: 'poussette', mode: 'poussette', label: 'Avec une poussette ou une valise', hint: 'Pas d’escaliers, des trottoirs larges.', apply: (p) => p },
  { id: 'lent', mode: 'mobilite-reduite', label: 'Je marche avec difficulté', hint: 'Canne, béquilles : pentes douces, marches évitées.', apply: (p) => ({ ...p, pace: 'slow' }) },
  { id: 'fatigue', mode: 'effort-limite', label: 'Je me fatigue vite', hint: 'Moins de montées, des bancs pour souffler.', apply: (p) => ({ ...p, breaks: true }) },
  { id: 'presse', mode: 'presse', label: 'Je suis souvent pressé', hint: 'Le plus direct, sans détour.', apply: (p) => ({ ...p, pace: 'fast' }) },
];

const PACE_STEPS: PaceHabit[] = ['slow', 'usual', 'fast'];
const PACE_WORDS: Record<PaceHabit, string> = { slow: 'Je prends mon temps', usual: 'Rythme habituel', fast: 'Souvent pressé', varies: 'Rythme habituel' };

/** The strict limits in plain words, as the router will apply them. */
export function constraintWords(c: Constraints, rolling: boolean, breaks: boolean): string[] {
  const out: string[] = [];
  if (c.stairs === 'forbid') out.push(rolling ? 'aucune marche ni escalier' : 'pas d’escaliers');
  if (c.stairs === 'avoid') out.push('escaliers évités si possible');
  if (c.maxSlope !== null) out.push(`pente de ${c.maxSlope.toLocaleString('fr-FR')}\u00a0% au plus${rolling ? ', en montée comme en descente' : ''}`);
  if (c.minSidewalk !== null) out.push(`trottoirs d’au moins ${c.minSidewalk.toLocaleString('fr-FR', { minimumFractionDigits: 2 })}\u00a0m`);
  if (c.avoidRough) out.push('pavés évités');
  if (breaks) out.push('des bancs sur le chemin');
  return out;
}

const go = (step: WelcomeStep) => {
  location.hash = step ? `#/bienvenue/${step}` : '#/bienvenue';
};

export function WelcomePage({ step: rawStep = '' }: { step?: string }) {
  const store = useStore();
  const step: WelcomeStep = (QUESTIONS as string[]).includes(rawStep) ? (rawStep as WelcomeStep) : '';
  const [path, setPath] = useState<'invite' | 'compte'>('invite');
  const [way, setWay] = useState<string | null>(null);
  const [personal, setPersonal] = useState<Personal>({ ...store.personal });
  const [name, setName] = useState(store.identity.name);
  const [pseudo, setPseudo] = useState('');
  const [pseudoError, setPseudoError] = useState('');
  const [editing, setEditing] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    // after the app's own focus move to the main region, which runs once this effect has
    const id = window.setTimeout(() => heading.current?.focus(), 0);
    return () => window.clearTimeout(id);
  }, [step]);

  const chosen = WAYS.find((w) => w.id === way);
  const modeId = chosen?.mode ?? store.activeProfile.id;
  const mode = store.profiles.find((p) => p.id === modeId) ?? store.activeProfile;
  const rules = effectiveProfile(mode, personal);
  const words = constraintWords(rules.constraints, personal.rolling, rules.extras.benches);
  const seasonWords = SEASON_WORDS[seasonAt(new Date())];
  const index = QUESTIONS.indexOf(step);

  function start(p: 'invite' | 'compte') {
    setPath(p);
    go('situation');
  }
  function choose(id: string) {
    const w = WAYS.find((x) => x.id === id)!;
    // start again from the stored needs, so changing one's mind undoes the previous deduction
    setPersonal(w.apply({ ...store.personal, rolling: false, breaks: false, seasonal: personal.seasonal }));
    setWay(id);
    go('besoins');
  }
  function toggle(key: 'breaks' | 'stairs' | 'rough') {
    const c = personal.constraints;
    if (key === 'breaks') setPersonal({ ...personal, breaks: !personal.breaks });
    if (key === 'stairs') setPersonal({ ...personal, constraints: { ...c, stairs: c.stairs === 'allow' ? 'avoid' : 'allow' } });
    if (key === 'rough') setPersonal({ ...personal, constraints: { ...c, avoidRough: !c.avoidRough } });
  }
  function skipAll() {
    store.setPersonal({ ...store.personal, onboarding: 'skipped' });
    location.hash = '#/';
  }
  function finish(e: React.FormEvent) {
    e.preventDefault();
    let greet = name.trim().slice(0, 40);
    if (path === 'compte') {
      const chosenPseudo = pseudo.trim().slice(0, 40);
      if (!chosenPseudo) {
        setPseudoError('Choisissez un pseudo, par exemple « Camille ».');
        return;
      }
      save('demoAccount', { pseudo: chosenPseudo, createdAt: new Date().toISOString() });
      greet = greet || chosenPseudo;
    }
    store.setIdentity({ ...store.identity, name: greet });
    store.setPersonal({ ...personal, onboarding: 'done' });
    store.setActiveProfileId(modeId);
    if (!store.shownModes.includes(modeId)) store.setShownModes([modeId, ...store.shownModes]);
    store.notify(path === 'compte' ? 'Compte de démonstration créé. Vos réglages restent sur cet appareil.' : 'C’est enregistré sur cet appareil. Vous pouvez tout changer dans Mon profil.');
    location.hash = '#/';
  }

  const stairsLocked = rules.constraints.stairs === 'forbid';
  const roughLocked = mode.constraints.avoidRough || (personal.rolling && personal.constraints.avoidRough);
  const benchesLocked = mode.extras.benches;
  const chip = (key: 'breaks' | 'stairs' | 'rough', label: string, on: boolean, locked: boolean) => (
    <button type="button" className="option-chip" aria-pressed={on || locked} disabled={locked} onClick={() => toggle(key)}>
      <span className="option-chip__tick" aria-hidden="true" />
      {label}
      {locked && <small className="option-chip__note">déjà compris</small>}
    </button>
  );

  if (step === '') {
    const returning = load<{ pseudo: string } | null>('demoAccount', null);
    return (
      <div className="page page--narrow welcome welcome--start">
        <h1 ref={heading} tabIndex={-1}>
          Bienvenue sur Ton Trajet Confort
        </h1>
        <p className="welcome__lead">Des trajets à pied, en fauteuil ou avec une poussette, adaptés à vous, à Lyon et Villeurbanne.</p>
        <p className="hint">Quatre questions, moins d’une minute. Vous pourrez tout changer ensuite.</p>
        <div className="welcome__choices">
          <button type="button" className="btn btn--go welcome__choice" onClick={() => start('invite')}>
            Continuer en invité
            <small>Rien n’est envoyé, tout reste sur cet appareil.</small>
          </button>
          <button type="button" className="btn btn--quiet welcome__choice" onClick={() => start('compte')}>
            Créer un compte
            <small>Pour retrouver vos réglages. Démonstration pour l’instant.</small>
          </button>
        </div>
        {returning && (
          <p className="hint">
            Vous avez déjà un compte de démonstration ({returning.pseudo}) : <a href="#/compte">l’ouvrir</a>.
          </p>
        )}
        <button type="button" className="link-btn welcome__skip" onClick={skipAll}>
          Chercher un trajet tout de suite
        </button>
      </div>
    );
  }

  return (
    <div className="page welcome welcome--flow">
      <div className="welcome__main">
        <div className="welcome__top">
          <p className="welcome__count">
            Question {index + 1} sur {QUESTIONS.length}
          </p>
          {step !== 'fin' && (
            <button type="button" className="link-btn" onClick={skipAll}>
              Passer et chercher un trajet
            </button>
          )}
        </div>
        <div className="welcome__bar" aria-hidden="true">
          <span style={{ width: `${((index + 1) / QUESTIONS.length) * 100}%` }} />
        </div>

        {step === 'situation' && (
          <section key="situation" className="welcome__screen">
            <h1 ref={heading} tabIndex={-1}>
              Quelle est votre situation ?
            </h1>
            <p className="hint">Choisissez celle qui vous ressemble le plus. Vous pourrez changer de mode à chaque trajet.</p>
            <div className="way-list">
              {WAYS.map((w) => (
                <button type="button" key={w.id} className="way" aria-pressed={way === w.id} onClick={() => choose(w.id)} aria-describedby={`w-way-${w.id}`}>
                  <ProfileIcon id={w.mode} />
                  <span className="way__text">
                    <span className="way__label">{w.label}</span>
                    <small id={`w-way-${w.id}`}>{w.hint}</small>
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {step === 'besoins' && (
          <section key="besoins" className="welcome__screen">
            <h1 ref={heading} tabIndex={-1}>
              Qu’est-ce qui vous ferait du bien en chemin ?
            </h1>
            <p className="hint">Touchez ce qui compte pour vous. Rien n’est obligatoire.</p>
            <div className="option-chips" role="group" aria-label="Ce qui vous ferait du bien">
              {chip('breaks', 'Des bancs pour faire une pause', personal.breaks, benchesLocked)}
              {chip('stairs', 'Éviter les escaliers', personal.constraints.stairs !== 'allow', stairsLocked)}
              {chip('rough', 'Éviter les pavés', personal.constraints.avoidRough, roughLocked)}
            </div>
          </section>
        )}

        {step === 'rythme' && (
          <section key="rythme" className="welcome__screen">
            <h1 ref={heading} tabIndex={-1}>
              {personal.rolling ? 'À quel rythme vous déplacez-vous ?' : 'À quel rythme marchez-vous ?'}
            </h1>
            <div className="field pace">
              <label htmlFor="w-pace">D’habitude, vous êtes plutôt…</label>
              <input
                id="w-pace"
                type="range"
                min={0}
                max={2}
                step={1}
                value={Math.max(0, PACE_STEPS.indexOf(personal.pace === 'varies' ? 'usual' : personal.pace))}
                aria-valuetext={PACE_WORDS[personal.pace]}
                onChange={(e) => setPersonal({ ...personal, pace: PACE_STEPS[Number(e.target.value)]! })}
              />
              <div className="pace__ends" aria-hidden="true">
                <span>Je prends mon temps</span>
                <span>Souvent pressé</span>
              </div>
              <p className="hint">Les durées annoncées suivront votre rythme : {PACE_WORDS[personal.pace].toLowerCase()}.</p>
            </div>
          </section>
        )}

        {step === 'fin' && (
          <section key="fin" className="welcome__screen">
            <h1 ref={heading} tabIndex={-1}>
              {path === 'compte' ? 'Créez votre compte' : 'C’est prêt'}
            </h1>
            <form onSubmit={finish} noValidate>
              {path === 'compte' ? (
                <div className="field">
                  <label htmlFor="w-pseudo">
                    Pseudo <span className="demo-badge">Démonstration</span>
                  </label>
                  <input
                    id="w-pseudo"
                    type="text"
                    autoComplete="nickname"
                    maxLength={40}
                    value={pseudo}
                    aria-invalid={!!pseudoError}
                    aria-describedby={pseudoError ? 'w-pseudo-error w-pseudo-hint' : 'w-pseudo-hint'}
                    onChange={(e) => setPseudo(e.target.value)}
                  />
                  {pseudoError && (
                    <p className="error" id="w-pseudo-error" role="alert">
                      {pseudoError}
                    </p>
                  )}
                  <p className="hint" id="w-pseudo-hint">
                    Les vrais comptes ne sont pas encore ouverts : ce compte reste sur cet appareil et rien n’est envoyé.
                  </p>
                </div>
              ) : (
                <div className="field">
                  <label htmlFor="w-name">Prénom ou pseudo, si vous voulez qu’on vous salue</label>
                  <input id="w-name" type="text" autoComplete="given-name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
                </div>
              )}
              <div className="welcome__end">
                <button type="submit" className="btn btn--go">
                  {path === 'compte' ? 'Créer mon compte' : 'Chercher un trajet'}
                </button>
              </div>
            </form>
          </section>
        )}

        <div className="welcome__nav">
          <button type="button" className="btn btn--quiet" onClick={() => go(index > 0 ? QUESTIONS[index - 1]! : '')}>
            Retour
          </button>
          {step === 'situation' && (
            <button type="button" className="link-btn" onClick={() => go('besoins')}>
              Passer cette question
            </button>
          )}
          {(step === 'besoins' || step === 'rythme') && (
            <button type="button" className="btn" onClick={() => go(step === 'besoins' ? 'rythme' : 'fin')}>
              Continuer
            </button>
          )}
        </div>
      </div>

      <aside className="welcome__aside" aria-labelledby="w-understood">
        <h2 id="w-understood" className="aside-title">
          Ce que nous avons compris
        </h2>
        <dl className="understood">
          <div>
            <dt>Votre situation</dt>
            <dd>
              {chosen ? chosen.label : 'Pas encore choisie'}
              {chosen && step !== 'situation' && (
                <button type="button" className="link-btn" onClick={() => go('situation')}>
                  Changer
                </button>
              )}
            </dd>
          </div>
          <div>
            <dt>Sur tous vos trajets</dt>
            <dd>
              {words.length ? words.join(', ') : 'aucune limite stricte, le trajet le plus agréable'}
              <button type="button" className="link-btn" aria-expanded={editing} onClick={() => setEditing(!editing)}>
                {editing ? 'Fermer' : 'Modifier ces limites'}
              </button>
              {personal.rolling && <span className="hint understood__note">Valeurs de la norme de la voirie accessible. Un fauteuil électrique peut en supporter davantage.</span>}
              {editing && (
                <div className="deduced__edit">
                  <NeedsFields value={personal} onChange={setPersonal} idPrefix="w" />
                </div>
              )}
            </dd>
          </div>
          {index >= 2 && (
            <div>
              <dt>Votre rythme</dt>
              <dd>{PACE_WORDS[personal.pace]}</dd>
            </div>
          )}
          {seasonWords && (
            <div>
              <dt>Selon la saison</dt>
              <dd>
                {personal.seasonal !== false ? seasonWords : 'La saison n’est pas prise en compte.'}
                <button type="button" className="link-btn" onClick={() => setPersonal({ ...personal, seasonal: personal.seasonal === false })}>
                  {personal.seasonal !== false ? 'Ne pas en tenir compte' : 'En tenir compte'}
                </button>
              </dd>
            </div>
          )}
        </dl>
      </aside>
    </div>
  );
}
