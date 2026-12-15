import { useEffect, useState } from 'react';
import { CRITERIA_LABELS, LEGAL_MAX_SLOPE, LEGAL_MIN_SIDEWALK, presetById, type Criteria, type Profile, type StairsRule, type Weight } from '../../core/profiles';
import { measuredPace } from '../../services/community';
import { useStore, type TextScale } from '../store';

const WEIGHTS: [Weight, string][] = [
  [0, 'Sans importance'],
  [1, 'Un peu'],
  [2, 'Important'],
  [3, 'Très important'],
];

const STAIRS: [StairsRule, string][] = [
  ['allow', 'Pas de problème'],
  ['avoid', 'À éviter si possible'],
  ['forbid', 'Impossible pour moi'],
];

const SCALES: [TextScale, string][] = [
  [1, 'Normale'],
  [1.25, 'Grande'],
  [1.5, 'Très grande'],
  [2, 'Double'],
];

export function ProfilePage() {
  const { profiles, activeProfile, setActiveProfileId, saveProfile, textScale, setTextScale, notify } = useStore();
  const [draft, setDraft] = useState<Profile>(() => structuredClone(activeProfile));
  const [status, setStatus] = useState('');
  const pace = measuredPace();

  useEffect(() => {
    setDraft(structuredClone(activeProfile));
    setStatus('');
  }, [activeProfile]);

  const set = (p: Partial<Profile>) => {
    setDraft({ ...draft, ...p });
    setStatus('');
  };
  const setC = (c: Partial<Profile['constraints']>) => set({ constraints: { ...draft.constraints, ...c } });
  const setW = (k: keyof Criteria, w: Weight) => set({ criteria: { ...draft.criteria, [k]: w } });
  const setX = (x: Partial<Profile['extras']>) => set({ extras: { ...draft.extras, ...x } });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const c = draft.constraints;
    const clean: Profile = {
      ...draft,
      pace: clamp(draft.pace, 1.5, 7),
      constraints: { ...c, maxSlope: c.maxSlope === null ? null : clamp(c.maxSlope, 2, 15), minSidewalk: c.minSidewalk === null ? null : clamp(c.minSidewalk, 0.8, 3) },
      detour: { maxRatio: 1 + clamp((draft.detour.maxRatio - 1) * 100, 0, 60) / 100, maxExtraMinutes: clamp(draft.detour.maxExtraMinutes, 0, 30) },
    };
    setDraft(clean);
    const ok = saveProfile(clean);
    const msg = ok ? `Profil « ${clean.label} » enregistré. Il servira à vos prochains trajets.` : 'Profil appliqué, mais il n’a pas pu être gardé sur cet appareil (stockage plein ou désactivé).';
    setStatus(msg);
    notify(msg);
  }

  function reset() {
    const p = presetById(draft.id);
    setDraft(p);
    saveProfile(p);
    setStatus(`Profil « ${p.label} » remis à ses réglages d’origine.`);
  }

  const keys = Object.keys(CRITERIA_LABELS) as (keyof Criteria)[];

  return (
    <div className="page">
      <h1>Mon profil</h1>
      <p className="lead">Vos réglages restent sur cet appareil et servent à chaque recherche.</p>

      <fieldset>
        <legend>Profil à régler</legend>
        <div className="choices">
          {profiles.map((p) => (
            <label className="choice" key={p.id}>
              <input type="radio" name="edit-profile" checked={activeProfile.id === p.id} onChange={() => setActiveProfileId(p.id)} />
              <span>{p.label}</span>
            </label>
          ))}
        </div>
        <p className="hint" style={{ marginTop: '0.4rem' }}>
          {draft.description} Ce profil devient aussi celui de vos recherches.
        </p>
      </fieldset>

      <form onSubmit={submit}>
        <h2>Ce qui est impossible ou difficile</h2>
        <p className="hint">Ces limites ne sont jamais échangées contre un trajet plus court. Si une donnée manque, le passage est signalé « à vérifier ».</p>

        <fieldset>
          <legend>Je me déplace</legend>
          <div className="choices">
            <label className="choice">
              <input type="radio" name="mobility" checked={draft.mobility === 'walk'} onChange={() => set({ mobility: 'walk' })} />
              <span>À pied</span>
            </label>
            <label className="choice">
              <input type="radio" name="mobility" checked={draft.mobility === 'wheelchair'} onChange={() => set({ mobility: 'wheelchair' })} />
              <span>En roulant (fauteuil, poussette, valise)</span>
            </label>
          </div>
        </fieldset>

        <fieldset>
          <legend>Les escaliers et les marches</legend>
          <div className="choices">
            {STAIRS.map(([v, l]) => (
              <label className="choice" key={v}>
                <input type="radio" name="stairs" checked={draft.constraints.stairs === v} onChange={() => setC({ stairs: v })} />
                <span>{l}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>Les pentes</legend>
          <label className="check">
            <input type="checkbox" checked={draft.constraints.maxSlope !== null} onChange={(e) => setC({ maxSlope: e.target.checked ? LEGAL_MAX_SLOPE : null })} />
            <span>Limiter la pente</span>
          </label>
          {draft.constraints.maxSlope !== null && (
            <div className="field">
              <label htmlFor="max-slope">Pente maximale en %</label>
              <input id="max-slope" type="number" min={2} max={15} step={0.5} value={draft.constraints.maxSlope} onChange={(e) => setC({ maxSlope: Number(e.target.value) })} aria-describedby="max-slope-hint" />
              <p id="max-slope-hint" className="hint">
                La norme pour la voirie accessible est {LEGAL_MAX_SLOPE} %. Une rampe à 8 % se monte encore sur moins de 2 m.
              </p>
            </div>
          )}
        </fieldset>

        <fieldset>
          <legend>Les trottoirs</legend>
          <label className="check">
            <input type="checkbox" checked={draft.constraints.minSidewalk !== null} onChange={(e) => setC({ minSidewalk: e.target.checked ? LEGAL_MIN_SIDEWALK : null })} />
            <span>Il me faut une largeur minimale</span>
          </label>
          {draft.constraints.minSidewalk !== null && (
            <div className="field">
              <label htmlFor="min-sidewalk">Largeur minimale en mètres</label>
              <input id="min-sidewalk" type="number" min={0.8} max={3} step={0.1} value={draft.constraints.minSidewalk} onChange={(e) => setC({ minSidewalk: Number(e.target.value) })} aria-describedby="min-sidewalk-hint" />
              <p id="min-sidewalk-hint" className="hint">
                La norme est {LEGAL_MIN_SIDEWALK.toLocaleString('fr-FR')} m libres d’obstacle.
              </p>
            </div>
          )}
          <label className="check">
            <input type="checkbox" checked={draft.constraints.avoidRough} onChange={(e) => setC({ avoidRough: e.target.checked })} />
            <span>Éviter les pavés et les sols irréguliers</span>
          </label>
        </fieldset>

        <h2>Ce qui compte pour moi</h2>
        {keys.map((k) => (
          <fieldset key={k}>
            <legend>{CRITERIA_LABELS[k]}</legend>
            <div className="choices">
              {WEIGHTS.map(([w, l]) => (
                <label className="choice" key={w}>
                  <input type="radio" name={`w-${k}`} checked={draft.criteria[k] === w} onChange={() => setW(k, w)} />
                  <span>{l}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}

        <h2>Mon rythme</h2>
        <div className="field">
          <label htmlFor="pace">Vitesse sur terrain plat, en km/h</label>
          <input id="pace" type="number" min={1.5} max={7} step={0.1} value={draft.pace} onChange={(e) => set({ pace: Number(e.target.value) })} aria-describedby="pace-hint" />
          <p id="pace-hint" className="hint">
            {pace !== null ? (
              <>
                D’après vos trajets guidés, vous allez à {pace.toLocaleString('fr-FR')} km/h.{' '}
                <button type="button" className="btn btn--quiet btn--small" onClick={() => set({ pace })}>
                  Utiliser cette vitesse
                </button>
              </>
            ) : (
              'Une personne marche en moyenne à 4,8 km/h. Après 3 trajets guidés, votre vitesse réelle vous sera proposée.'
            )}
          </p>
        </div>

        <fieldset>
          <legend>Détour accepté pour plus de confort</legend>
          <div className="field-row">
            <div>
              <label htmlFor="detour-ratio">Au plus, en % du trajet rapide</label>
              <input id="detour-ratio" type="number" min={0} max={60} step={5} value={Math.round((draft.detour.maxRatio - 1) * 100)} onChange={(e) => set({ detour: { ...draft.detour, maxRatio: 1 + Number(e.target.value) / 100 } })} />
            </div>
            <div>
              <label htmlFor="detour-min">Et au plus, en minutes</label>
              <input id="detour-min" type="number" min={0} max={30} step={1} value={draft.detour.maxExtraMinutes} onChange={(e) => set({ detour: { ...draft.detour, maxExtraMinutes: Number(e.target.value) } })} />
            </div>
          </div>
        </fieldset>

        <details>
          <summary>Voir plus de critères</summary>
          <label className="check">
            <input type="checkbox" checked={draft.extras.benches} onChange={(e) => setX({ benches: e.target.checked })} />
            <span>Passer près de bancs</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={draft.extras.toilets} onChange={(e) => setX({ toilets: e.target.checked })} />
            <span>Passer près de toilettes publiques</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={draft.extras.fountains} onChange={(e) => setX({ fountains: e.target.checked })} />
            <span>Passer près de fontaines à boire</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={draft.extras.preferAccessPlan} onChange={(e) => setX({ preferAccessPlan: e.target.checked })} />
            <span>Préférer les rues mises en accessibilité par la Métropole</span>
          </label>
        </details>

        {status && (
          <p className="status" role="status">
            {status}
          </p>
        )}
        <div className="route__actions" style={{ marginTop: '1rem' }}>
          <button type="submit" className="btn">
            Enregistrer le profil
          </button>
          <button type="button" className="btn btn--quiet" onClick={reset}>
            Revenir aux réglages d’origine
          </button>
        </div>
      </form>

      <h2>Affichage</h2>
      <fieldset>
        <legend>Taille du texte</legend>
        <div className="choices">
          {SCALES.map(([v, l]) => (
            <label className="choice" key={v}>
              <input type="radio" name="text-scale" checked={textScale === v} onChange={() => setTextScale(v)} />
              <span>{l}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

function clamp(v: number, lo: number, hi: number): number {
  return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo;
}
