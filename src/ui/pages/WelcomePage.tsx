import { useEffect, useRef, useState } from 'react';
import { effectiveProfile, rollingConstraints, type PaceHabit, type Personal } from '../../core/profiles';
import { seasonAt } from '../../core/season';
import { NeedsFields } from '../components/NeedsFields';
import { ProfileIcon } from '../components/ProfileIcon';
import { SEASON_TOGGLES, SEASON_WORDS } from '../components/SeasonNote';
import { load, markWelcomed, save } from '../../services/storage';
import { useStore } from '../store';
import { constraintWords, stricterThanAsked } from '../needsWords';

export { constraintWords, stricterThanAsked };

/**
 * A first visit, one question per screen (Adam, 24/12): welcome, situation, what would help,
 * pace, then either a guest start or a (demonstration) account. Each screen has its own address,
 * so the browser's back button goes back one question. What the site deduces is listed beside
 * the questions and can be changed there. Nothing is saved before the last button, except a
 * draft kept for this tab only (sessionStorage), so a reload or an interruption loses nothing;
 * « Passer » keeps the answers already given and says so (R-004, ACC/PERS findings).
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

const go = (step: WelcomeStep, replace = false) => {
  const hash = step ? `#/bienvenue/${step}` : '#/bienvenue';
  if (replace) location.replace(hash);
  else location.hash = hash;
};

/** The answers given so far, for this tab only; cleared by the last button or by « Passer ». */
const DRAFT_KEY = 'ttc:welcomeDraft';
type Draft = { path: 'invite' | 'compte'; way: string | null; personal: Personal; name: string };
function readDraft(): Draft | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    return raw ? (JSON.parse(raw) as Draft) : null;
  } catch {
    return null;
  }
}
function clearDraft() {
  try {
    sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    /* private mode: nothing was kept */
  }
}

export function WelcomePage({ step: rawStep = '' }: { step?: string }) {
  const store = useStore();
  const step: WelcomeStep = (QUESTIONS as string[]).includes(rawStep) ? (rawStep as WelcomeStep) : '';
  const [draft] = useState(readDraft);
  const [path, setPath] = useState<'invite' | 'compte'>(draft?.path ?? 'invite');
  const [way, setWay] = useState<string | null>(draft?.way ?? null);
  const [personal, setPersonalState] = useState<Personal>(draft ? { ...store.personal, ...draft.personal } : { ...store.personal });
  const [name, setName] = useState(draft?.name ?? store.identity.name);
  const [said, setSaid] = useState('');
  const [pseudo, setPseudo] = useState('');
  const [pseudoError, setPseudoError] = useState('');
  const [editing, setEditing] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  // the steps visited in this tab, so « Retour » goes back in the browser history instead of adding to it
  const trail = useRef<WelcomeStep[]>([]);
  // set once the page is left by « Passer » or the last button, which apply the answers themselves
  const left = useRef(false);
  useEffect(() => {
    const t = trail.current;
    if (t.length >= 2 && t[t.length - 2] === step) t.pop();
    else if (t[t.length - 1] !== step) t.push(step);
    const i = QUESTIONS.indexOf(step);
    document.title = `${i >= 0 ? `Question ${i + 1} sur ${QUESTIONS.length} · ` : ''}Bienvenue · Ton Trajet Confort`;
    // each question starts at the top, also after « Retour » or the browser's back button: the
    // progress and « Passer » stay in view (designer I2, UX-023 tour 3)
    window.scrollTo(0, 0);
    // an announcement belongs to the screen it was made on (blind persona, ACC-006 tour 3)
    setSaid('');
    // after the app's own focus move to the main region, which runs once this effect has
    // (on the first screen too, so every arrival lands on the page title, a11y P5)
    const id = window.setTimeout(() => heading.current?.focus({ preventScroll: true }), 0);
    return () => window.clearTimeout(id);
  }, [step]);
  // offered once per visit: a reload or a later return to the planner does not bring it back
  useEffect(markWelcomed, []);
  // the browser would otherwise restore the old scroll position after scrollTo(0, 0)
  useEffect(() => {
    const before = history.scrollRestoration;
    history.scrollRestoration = 'manual';
    return () => {
      history.scrollRestoration = before;
    };
  }, []);
  useEffect(() => {
    if (step === '') return;
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ path, way, personal, name } satisfies Draft));
    } catch {
      /* private mode: the answers stay in memory only */
    }
  }, [step, path, way, personal, name]);

  const chosen = WAYS.find((w) => w.id === way);
  const modeId = chosen?.mode ?? store.activeProfile.id;
  const mode = store.profiles.find((p) => p.id === modeId) ?? store.activeProfile;
  const rules = effectiveProfile(mode, personal);
  const words = constraintWords(rules.constraints, personal.rolling, rules.extras.benches);
  const season = seasonAt(new Date());
  const seasonWords = SEASON_WORDS[season];
  const index = QUESTIONS.indexOf(step);

  /** Every change of an answer is said once, politely, for people who do not see the side panel change. */
  // Leaving by the logo, a menu link or a typed address keeps the answers too: a wheelchair chosen
  // at question 1 must never turn into a route with steps without a word (wheelchair persona, F2).
  const latest = useRef({ chosen, personal, modeId, label: mode.label, store });
  latest.current = { chosen, personal, modeId, label: mode.label, store };
  useEffect(
    () => () => {
      // still on the welcome address: not an exit (a development double mount, for instance)
      if (left.current || location.hash.startsWith('#/bienvenue')) return;
      const l = latest.current;
      const st = l.store;
      if (!l.chosen) return;
      clearDraft();
      st.setPersonal({ ...l.personal, onboarding: st.personal.onboarding === 'done' ? 'done' : 'skipped' });
      st.setActiveProfileId(l.modeId);
      if (!st.shownModes.includes(l.modeId)) st.setShownModes([l.modeId, ...st.shownModes]);
      st.notify(`Vos réponses sont gardées\u00a0: mode « ${l.label} ». Vous pouvez tout changer dans Mon profil.`);
    },
    // only when the page goes away
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  function setPersonal(next: Personal) {
    setPersonalState(next);
    const r = effectiveProfile(mode, next);
    const w = constraintWords(r.constraints, next.rolling, r.extras.benches);
    setSaid(`Sur tous vos trajets : ${w.length ? w.join(', ') : 'aucune limite stricte'}.`);
  }

  function continueAsGuest() {
    left.current = true;
    clearDraft();
    location.hash = '#/';
  }
  function start(p: 'invite' | 'compte') {
    setPath(p);
    go('situation');
  }
  function choose(id: string) {
    const w = WAYS.find((x) => x.id === id)!;
    // start again from the stored needs, so changing one's mind undoes the previous deduction
    setPersonalState(w.apply({ ...store.personal, rolling: false, breaks: false, seasonal: personal.seasonal }));
    setWay(id);
    setSaid('');
    go('besoins');
  }
  function toggle(key: 'breaks' | 'stairs' | 'rough', locked: boolean) {
    if (locked) return;
    const c = personal.constraints;
    if (key === 'breaks') setPersonal({ ...personal, breaks: !personal.breaks });
    if (key === 'stairs') setPersonal({ ...personal, constraints: { ...c, stairs: c.stairs === 'allow' ? 'avoid' : 'allow' } });
    if (key === 'rough') setPersonal({ ...personal, constraints: { ...c, avoidRough: !c.avoidRough } });
  }
  function skipAll() {
    left.current = true;
    clearDraft();
    const keepDone = store.personal.onboarding === 'done';
    if (chosen) {
      // the answers already given are applied, never dropped in silence (PERS-006: a wheelchair
      // chosen at question 1 must not become a route with stairs)
      store.setPersonal({ ...personal, onboarding: keepDone ? 'done' : 'skipped' });
      store.setActiveProfileId(modeId);
      if (!store.shownModes.includes(modeId)) store.setShownModes([modeId, ...store.shownModes]);
      store.notify(`Vos réponses sont gardées\u00a0: mode « ${mode.label} ». Vous pouvez tout changer dans Mon profil.`);
    } else {
      store.setPersonal({ ...(step !== '' ? personal : store.personal), onboarding: keepDone ? 'done' : 'skipped' });
    }
    location.hash = '#/';
  }
  function back() {
    const target = index > 0 ? QUESTIONS[index - 1]! : '';
    const t = trail.current;
    if (t.length >= 2 && t[t.length - 2] === target) history.back();
    // the previous question is not the entry behind this one (after a reload, a direct link or
    // « Changer »): take this entry's place, so the browser's back button never goes forward again
    // (ACC-005, ronde du 30/12)
    else {
      t.pop(); // the trail mirrors the history: this entry is the one being replaced
      go(target, true);
    }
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
    left.current = true;
    clearDraft();
    store.setIdentity({ ...store.identity, name: greet });
    store.setPersonal({ ...personal, onboarding: 'done' });
    store.setActiveProfileId(modeId);
    if (!store.shownModes.includes(modeId)) store.setShownModes([modeId, ...store.shownModes]);
    store.notify(path === 'compte' ? 'Compte de démonstration créé. Vos réglages restent sur cet appareil.' : 'C’est enregistré sur cet appareil. Vous pouvez tout changer dans Mon profil.');
    location.hash = '#/';
  }

  // what the chosen mode already does is shown as done, not as an empty choice (persona âgée E3)
  const stairsLocked = rules.constraints.stairs === 'forbid' || mode.constraints.stairs !== 'allow';
  const roughLocked = mode.constraints.avoidRough || (personal.rolling && personal.constraints.avoidRough);
  const benchesLocked = mode.extras.benches;
  const chip = (key: 'breaks' | 'stairs' | 'rough', label: string, on: boolean, locked: boolean) => (
    // aria-disabled rather than disabled: a keyboard or screen-reader user still meets what is already applied
    <button type="button" className="option-chip" aria-pressed={on || locked} aria-disabled={locked || undefined} onClick={() => toggle(key, locked)}>
      <span className="option-chip__tick" aria-hidden="true" />
      <span className="option-chip__label">{label}</span>
      {locked && <small className="option-chip__note">déjà compris</small>}
    </button>
  );

  if (step === '') {
    const returning = load<{ pseudo: string } | null>('demoAccount', null);
    // someone who has already answered or skipped the questions: their settings are kept
    const back = store.personal.onboarding !== 'never';
    // « Passer » keeps the default mode: say nothing about settings that were never made
    const tuned = store.personal.onboarding !== 'skipped';
    return (
      <div className="page page--narrow welcome welcome--start">
        <h1 ref={heading} tabIndex={-1}>
          {back ? 'Bon retour sur Ton Trajet Confort' : 'Bienvenue sur Ton Trajet Confort'}
        </h1>
        <p className="welcome__lead">
          {back
            ? tuned
              ? 'Vos réglages sont gardés sur cet appareil. Comment voulez-vous continuer ?'
              : 'Content de vous revoir. Comment voulez-vous continuer ?'
            : 'Des trajets à pied, en fauteuil ou avec une poussette, adaptés à vous, à Lyon et Villeurbanne.'}
        </p>
        {!back && <p className="hint">Quatre questions, moins d’une minute. Vous pourrez tout changer ensuite.</p>}
        <div className="welcome__choices">
          {back ? (
            <button type="button" className="btn btn--go welcome__choice" onClick={continueAsGuest}>
              Continuer en invité
              <small>{tuned ? `Avec vos réglages actuels (${store.activeProfile.label}).` : `Avec le mode ${store.activeProfile.label}.`}</small>
            </button>
          ) : (
            <button type="button" className="btn btn--go welcome__choice" onClick={() => start('invite')}>
              Continuer en invité
              <small>Rien n’est envoyé, tout reste sur cet appareil.</small>
            </button>
          )}
          <button type="button" className="btn btn--quiet welcome__choice" onClick={() => start('compte')}>
            Créer un compte
            <small>{back ? 'Ensuite, quatre questions, une à la fois. Démonstration pour l’instant.' : 'Pour retrouver vos réglages. Démonstration pour l’instant.'}</small>
          </button>
        </div>
        {back && (
          <button type="button" className="link-btn welcome__skip" onClick={() => start('invite')}>
            {tuned ? 'Refaire mes réglages' : 'Régler le site selon mes besoins'}
          </button>
        )}
        {returning && (
          <p className="hint">
            Vous avez déjà un compte de démonstration ({returning.pseudo}) : <a href="#/compte">l’ouvrir</a>.
          </p>
        )}
        {!back && (
          <button type="button" className="link-btn welcome__skip" onClick={skipAll}>
            Chercher un trajet tout de suite
          </button>
        )}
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
              {chosen ? 'Garder ces réponses et chercher un trajet' : 'Passer et chercher un trajet'}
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
            <p className="hint">Choisissez celle qui vous ressemble le plus : la question suivante s’affiche aussitôt. Vous pourrez changer de mode à chaque trajet.</p>
            <div className="way-list">
              {WAYS.map((w) => (
                // a plain button that moves on (no toggle state announced); the current answer is said in words
                <button type="button" key={w.id} className={way === w.id ? 'way way--chosen' : 'way'} onClick={() => choose(w.id)}>
                  <ProfileIcon id={w.mode} />
                  <span className="way__text">
                    <span className="way__label">{w.label}</span>
                    <small>{w.hint}</small>
                    {way === w.id && <small className="way__current">Votre réponse actuelle</small>}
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
              {chip('stairs', 'Éviter les escaliers', rules.constraints.stairs !== 'allow', stairsLocked)}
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
          <button type="button" className="btn btn--quiet" onClick={back}>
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
              {stricterThanAsked(personal, rules.constraints) && (
                <span className="hint understood__note">
                  Le mode « {mode.label} » applique {stricterThanAsked(personal, rules.constraints)} : quand deux réglages diffèrent, le plus prudent l’emporte.
                </span>
              )}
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
                {personal.seasonal !== false || !SEASON_TOGGLES[season] ? seasonWords : 'La saison n’est pas prise en compte.'}
                {SEASON_TOGGLES[season] && (
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => {
                      const on = personal.seasonal === false;
                      setPersonalState({ ...personal, seasonal: on });
                      setSaid(on ? 'La saison est de nouveau prise en compte.' : 'La saison n’est pas prise en compte.');
                    }}
                  >
                    {personal.seasonal !== false ? 'Ne pas en tenir compte' : 'En tenir compte'}
                  </button>
                )}
              </dd>
            </div>
          )}
        </dl>
        <p className="visually-hidden" role="status" aria-live="polite">
          {said}
        </p>
      </aside>
    </div>
  );
}
