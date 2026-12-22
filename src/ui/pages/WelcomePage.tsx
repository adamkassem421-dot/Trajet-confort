import { useEffect, useRef, useState } from 'react';
import { effectiveProfile, rollingConstraints, type Constraints, type Identity, type PaceHabit, type Personal } from '../../core/profiles';
import { NeedsFields } from '../components/NeedsFields';
import { ProfileIcon } from '../components/ProfileIcon';
import { useStore } from '../store';

const STEPS = ['Votre façon de vous déplacer', 'Ce qui vous ferait du bien', 'C’est prêt'] as const;

/**
 * The first answer sets a mode and, for a wheelchair, the strict limits that go with it (PERS-006).
 * What follows from each choice is shown at once, in words, and can be changed before saving.
 */
const WAYS: { id: string; mode: string; label: string; hint: string; apply: (p: Personal) => Personal }[] = [
  { id: 'marche', mode: 'quotidien', label: 'Je marche sans difficulté', hint: 'Un trajet simple et agréable.', apply: (p) => p },
  { id: 'presse', mode: 'presse', label: 'Je suis souvent pressé', hint: 'Le plus direct, sans détour.', apply: (p) => ({ ...p, pace: 'fast' }) },
  {
    id: 'fauteuil',
    mode: 'fauteuil',
    label: 'En fauteuil roulant',
    hint: 'Jamais de marches, pentes et trottoirs limités.',
    apply: (p) => ({ ...p, rolling: true, constraints: { ...rollingConstraints(p.constraints), avoidRough: true } }),
  },
  { id: 'poussette', mode: 'poussette', label: 'Avec une poussette ou une valise', hint: 'Pas d’escaliers, des trottoirs larges.', apply: (p) => p },
  { id: 'fatigue', mode: 'effort-limite', label: 'Je me fatigue vite', hint: 'Moins de montées, des bancs pour souffler.', apply: (p) => ({ ...p, breaks: true }) },
  { id: 'lent', mode: 'mobilite-reduite', label: 'Je marche avec difficulté', hint: 'Canne, béquilles ou pas lent : pentes douces, marches évitées.', apply: (p) => ({ ...p, pace: 'slow' }) },
];

const PACE_STEPS: PaceHabit[] = ['slow', 'usual', 'fast'];
const PACE_WORDS: Record<PaceHabit, string> = { slow: 'Je prends mon temps', usual: 'Rythme habituel', fast: 'Souvent pressé', varies: 'Rythme habituel' };

/** The strict limits in plain words, as the router will apply them. */
export function constraintWords(c: Constraints, rolling: boolean, breaks: boolean): string[] {
  const out: string[] = [];
  if (c.stairs === 'forbid') out.push(rolling ? 'aucune marche ni escalier' : 'pas d’escaliers');
  if (c.stairs === 'avoid') out.push('escaliers évités si possible');
  if (c.maxSlope !== null) out.push(`pente de ${c.maxSlope.toLocaleString('fr-FR')} % au plus${rolling ? ', en montée comme en descente' : ''}`);
  if (c.minSidewalk !== null) out.push(`trottoirs d’au moins ${c.minSidewalk.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} m`);
  if (c.avoidRough) out.push('pavés évités');
  if (breaks) out.push('des bancs sur le chemin');
  return out;
}

/**
 * Three short screens, then the person continues as a guest or opens an account. Nothing is saved
 * before the last button: strict limits never change without the person seeing them.
 */
export function WelcomePage() {
  const store = useStore();
  const [step, setStep] = useState(0);
  const [way, setWay] = useState<string | null>(null);
  const [identity, setIdentity] = useState<Identity>(store.identity);
  const [personal, setPersonal] = useState<Personal>({ ...store.personal });
  const [editing, setEditing] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    heading.current?.focus();
  }, [step]);

  const chosen = WAYS.find((w) => w.id === way);
  const modeId = chosen?.mode ?? store.activeProfile.id;
  const mode = store.profiles.find((p) => p.id === modeId) ?? store.activeProfile;
  const rules = effectiveProfile(mode, personal);
  const words = constraintWords(rules.constraints, personal.rolling, rules.extras.benches);

  function choose(id: string) {
    const w = WAYS.find((x) => x.id === id)!;
    // start again from the stored needs, so changing one's mind undoes the previous deduction
    setPersonal(w.apply({ ...store.personal, rolling: false, breaks: false, pace: store.personal.pace }));
    setWay(id);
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
  function finish(then: '#/' | '#/compte') {
    store.setIdentity({ ...identity, name: identity.name.trim().slice(0, 40) });
    store.setPersonal({ ...personal, onboarding: 'done' });
    store.setActiveProfileId(modeId);
    if (!store.shownModes.includes(modeId)) store.setShownModes([modeId, ...store.shownModes]);
    store.notify('C’est enregistré sur cet appareil. Vous pouvez tout changer dans Mon profil.');
    location.hash = then;
  }

  const stairsLocked = rules.constraints.stairs === 'forbid';
  const roughLocked = mode.constraints.avoidRough;
  const benchesLocked = mode.extras.benches;
  const chip = (key: 'breaks' | 'stairs' | 'rough', label: string, on: boolean, locked: boolean) => (
    <button type="button" className="option-chip" aria-pressed={on || locked} disabled={locked} onClick={() => toggle(key)}>
      <span className="option-chip__tick" aria-hidden="true" />
      {label}
      {locked && <small className="option-chip__note">déjà compris</small>}
    </button>
  );

  return (
    <div className="page page--narrow welcome">
      <div className="welcome__top">
        <p className="welcome__count">
          Étape {Math.min(step + 1, STEPS.length)} sur {STEPS.length}
        </p>
        <button type="button" className="link-btn" onClick={skipAll}>
          Passer et chercher un trajet
        </button>
      </div>
      <div className="welcome__bar" aria-hidden="true">
        <span style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
      </div>

      {step === 0 && (
        <section>
          <h1 ref={heading} tabIndex={-1}>
            Comment vous déplacez-vous, le plus souvent ?
          </h1>
          <p className="hint">Une réponse suffit. Vous pourrez changer de mode à chaque trajet.</p>
          <fieldset>
            <legend className="visually-hidden">Votre façon de vous déplacer</legend>
            <div className="tiles">
              {WAYS.map((w) => (
                <label className="tile" key={w.id}>
                  <input type="radio" name="w-way" checked={way === w.id} onChange={() => choose(w.id)} aria-describedby={`w-way-${w.id}`} />
                  <span>
                    <ProfileIcon id={w.mode} />
                    {w.label}
                    <small id={`w-way-${w.id}`}>{w.hint}</small>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          {chosen && (
            <div className="deduced" role="status">
              <p>
                <strong>Nous en déduisons :</strong> {words.length ? words.join(', ') : 'aucune limite stricte, le trajet le plus agréable'}.
              </p>
              {personal.rolling && <p className="hint">Ce sont les valeurs de la norme de la voirie accessible. Un fauteuil électrique peut en supporter davantage : vous pouvez les modifier.</p>}
              <button type="button" className="link-btn" aria-expanded={editing} onClick={() => setEditing(!editing)}>
                {editing ? 'Fermer' : 'Modifier ces limites'}
              </button>
              {editing && (
                <div className="deduced__edit">
                  <NeedsFields value={personal} onChange={setPersonal} idPrefix="w" />
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {step === 1 && (
        <section>
          <h1 ref={heading} tabIndex={-1}>
            Qu’est-ce qui vous ferait du bien en chemin ?
          </h1>
          <p className="hint">Touchez ce qui compte pour vous. Rien n’est obligatoire.</p>
          <div className="option-chips" role="group" aria-label="Ce qui vous ferait du bien">
            {chip('breaks', 'Des bancs pour faire une pause', personal.breaks, benchesLocked)}
            {chip('stairs', 'Éviter les escaliers', personal.constraints.stairs !== 'allow', stairsLocked)}
            {chip('rough', 'Éviter les pavés', personal.constraints.avoidRough, roughLocked)}
          </div>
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
            <p className="hint">Les durées annoncées suivent votre rythme : {PACE_WORDS[personal.pace].toLowerCase()}.</p>
          </div>
        </section>
      )}

      {step === 2 && (
        <section>
          <h1 ref={heading} tabIndex={-1}>
            C’est prêt
          </h1>
          <div className="deduced">
            <p>
              <strong>Pour tous vos trajets :</strong> {mode.label.toLowerCase()}
              {words.length ? `, ${words.join(', ')}` : ''}.
            </p>
            <p className="hint">Vous pourrez tout changer dans Mon profil.</p>
          </div>
          <div className="field">
            <label htmlFor="w-name">Prénom ou pseudo, si vous voulez qu’on vous salue</label>
            <input id="w-name" type="text" autoComplete="given-name" maxLength={40} value={identity.name} onChange={(e) => setIdentity({ ...identity, name: e.target.value })} />
          </div>
          <div className="welcome__end">
            <button type="button" className="btn btn--go" onClick={() => finish('#/')}>
              Continuer sans compte
            </button>
            <button type="button" className="btn btn--quiet" onClick={() => finish('#/compte')}>
              Créer un compte
            </button>
          </div>
          <p className="hint">Sans compte, tout reste sur cet appareil. Un compte servira à retrouver vos réglages ailleurs.</p>
        </section>
      )}

      {step < 2 && (
        <div className="welcome__nav">
          {step > 0 && (
            <button type="button" className="btn btn--quiet" onClick={() => setStep(step - 1)}>
              Retour
            </button>
          )}
          <button type="button" className="btn" onClick={() => setStep(step + 1)}>
            {step === 0 && !chosen ? 'Passer cette question' : 'Continuer'}
          </button>
        </div>
      )}
      {step === 2 && (
        <div className="welcome__nav">
          <button type="button" className="btn btn--quiet" onClick={() => setStep(1)}>
            Retour
          </button>
        </div>
      )}
    </div>
  );
}
