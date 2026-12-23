import { LEGAL_MAX_SLOPE, LEGAL_MIN_SIDEWALK, rollingConstraints, type Personal, type StairsRule } from '../../core/profiles';

const STAIRS: [StairsRule, string][] = [
  ['allow', 'Pas de problème'],
  ['avoid', 'À éviter si possible'],
  ['forbid', 'Impossible pour moi'],
];

/**
 * The person's permanent needs: strict constraints kept whatever the travel mode.
 * Used in Mon profil and in the welcome steps; saving is always an explicit action of the page.
 */
export function NeedsFields({ value, onChange, idPrefix = 'needs' }: { value: Personal; onChange: (p: Personal) => void; idPrefix?: string }) {
  const c = value.constraints;
  const setC = (x: Partial<Personal['constraints']>) => onChange({ ...value, constraints: { ...c, ...x } });
  return (
    <>
      <label className="check">
        <input
          type="checkbox"
          checked={value.rolling}
          aria-describedby={`${idPrefix}-rolling-hint`}
          onChange={(e) =>
            // ticking it fills in the matching limits, shown below and still adjustable
            onChange({ ...value, rolling: e.target.checked, constraints: e.target.checked ? { ...rollingConstraints(c), avoidRough: true } : c })
          }
        />
        <span>Je me déplace en fauteuil roulant</span>
      </label>
      <p id={`${idPrefix}-rolling-hint`} className="hint field--indent">
        {value.rolling
          ? `Jamais de marches. Pente et largeur réglées ci-dessous (${LEGAL_MAX_SLOPE} % et ${LEGAL_MIN_SIDEWALK.toLocaleString('fr-FR')} m par défaut, la norme de la voirie accessible). Les pentes comptent dans les deux sens.`
          : 'Coché, les trajets n’ont jamais de marches et respectent une pente et une largeur de trottoir que vous pouvez régler.'}
      </p>
      <fieldset>
        <legend>Les escaliers et les marches</legend>
        <div className="choices">
          {STAIRS.map(([v, l]) => (
            <label className="choice" key={v}>
              <input type="radio" name={`${idPrefix}-stairs`} checked={(value.rolling ? 'forbid' : c.stairs) === v} disabled={value.rolling && v !== 'forbid'} onChange={() => setC({ stairs: v })} />
              <span>{l}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="check">
        <input type="checkbox" checked={c.maxSlope !== null} onChange={(e) => setC({ maxSlope: e.target.checked ? LEGAL_MAX_SLOPE : null })} />
        <span>Limiter la pente</span>
      </label>
      {c.maxSlope !== null && (
        <div className="field field--indent">
          <label htmlFor={`${idPrefix}-slope`}>{value.rolling ? 'Pente maximale en %, montée et descente' : 'Montée la plus raide acceptée, en %'}</label>
          <input
            id={`${idPrefix}-slope`}
            type="number"
            min={2}
            max={15}
            step={0.5}
            value={c.maxSlope}
            onChange={(e) => setC({ maxSlope: Math.min(15, Math.max(2, Number(e.target.value) || LEGAL_MAX_SLOPE)) })}
            aria-describedby={`${idPrefix}-slope-hint`}
          />
          <p id={`${idPrefix}-slope-hint`} className="hint">
            La norme de la voirie accessible est {LEGAL_MAX_SLOPE} %.
          </p>
        </div>
      )}
      {!value.rolling && (
        <>
          <label className="check">
            <input type="checkbox" checked={c.maxDown != null} onChange={(e) => setC({ maxDown: e.target.checked ? LEGAL_MAX_SLOPE : null })} aria-describedby={`${idPrefix}-down-hint`} />
            <span>Limiter aussi les descentes</span>
          </label>
          <p id={`${idPrefix}-down-hint`} className="hint field--indent">
            Pour des genoux sensibles ou une charge lourde, une descente peut gêner plus qu’une montée. Aucune valeur médicale n’existe : réglez celle qui vous convient.
          </p>
          {c.maxDown != null && (
            <div className="field field--indent">
              <label htmlFor={`${idPrefix}-down`}>Descente la plus raide acceptée, en %</label>
              <input
                id={`${idPrefix}-down`}
                type="number"
                min={2}
                max={15}
                step={0.5}
                value={c.maxDown}
                onChange={(e) => setC({ maxDown: Math.min(15, Math.max(2, Number(e.target.value) || LEGAL_MAX_SLOPE)) })}
              />
            </div>
          )}
        </>
      )}
      <label className="check">
        <input type="checkbox" checked={c.minSidewalk !== null} onChange={(e) => setC({ minSidewalk: e.target.checked ? LEGAL_MIN_SIDEWALK : null })} />
        <span>Il me faut des trottoirs assez larges</span>
      </label>
      {c.minSidewalk !== null && (
        <div className="field field--indent">
          <label htmlFor={`${idPrefix}-width`}>Largeur minimale en mètres</label>
          <input
            id={`${idPrefix}-width`}
            type="number"
            min={0.8}
            max={3}
            step={0.1}
            value={c.minSidewalk}
            onChange={(e) => setC({ minSidewalk: Math.min(3, Math.max(0.8, Number(e.target.value) || LEGAL_MIN_SIDEWALK)) })}
            aria-describedby={`${idPrefix}-width-hint`}
          />
          <p id={`${idPrefix}-width-hint`} className="hint">
            La norme est {LEGAL_MIN_SIDEWALK.toLocaleString('fr-FR')} m libres d’obstacle.
          </p>
        </div>
      )}
      <label className="check">
        <input type="checkbox" checked={c.avoidRough} onChange={(e) => setC({ avoidRough: e.target.checked })} />
        <span>Éviter les pavés et les sols irréguliers</span>
      </label>
      <label className="check">
        <input type="checkbox" checked={value.breaks} onChange={(e) => onChange({ ...value, breaks: e.target.checked })} />
        <span>J’ai besoin de bancs pour faire des pauses</span>
      </label>
    </>
  );
}

export const PACES: [Personal['pace'], string, string][] = [
  ['slow', 'Tranquille', 'Je prends mon temps'],
  ['usual', 'Moyen', 'Comme la plupart des gens'],
  ['fast', 'Rapide', 'Je marche vite'],
  ['varies', 'Ça dépend', 'Rythme moyen par défaut'],
];
