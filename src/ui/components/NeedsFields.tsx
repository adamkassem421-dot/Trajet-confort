import { useEffect, useState } from 'react';
import { LEGAL_MAX_SLOPE, LEGAL_MIN_SIDEWALK, rollingConstraints, type Personal, type StairsRule } from '../../core/profiles';

/**
 * A number typed freely and bounded only when the person leaves the field: bounding on every key
 * turned « 5 », erase, « 8 » into 15 (persona fauteuil F3). A value out of range is kept on screen
 * until blur, then brought back inside the bounds.
 */
function NumberField({ id, min, max, step, value, fallback, onCommit, describedBy }: {
  id: string;
  min: number;
  max: number;
  step: number;
  value: number;
  fallback: number;
  onCommit: (n: number) => void;
  describedBy?: string;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const bound = (n: number) => Math.min(max, Math.max(min, n));
  return (
    <input
      id={id}
      type="number"
      inputMode="decimal"
      min={min}
      max={max}
      step={step}
      value={text}
      aria-describedby={describedBy}
      onChange={(e) => {
        setText(e.target.value);
        const n = Number(e.target.value.replace(',', '.'));
        if (e.target.value !== '' && Number.isFinite(n) && n >= min && n <= max) onCommit(n);
      }}
      onBlur={() => {
        const n = Number(text.replace(',', '.'));
        const next = text === '' || !Number.isFinite(n) ? fallback : bound(n);
        setText(String(next));
        if (next !== value) onCommit(next);
      }}
    />
  );
}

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
          <NumberField id={`${idPrefix}-slope`} min={2} max={15} step={0.5} value={c.maxSlope} fallback={LEGAL_MAX_SLOPE} onCommit={(n) => setC({ maxSlope: n })} describedBy={`${idPrefix}-slope-hint`} />
          <p id={`${idPrefix}-slope-hint`} className="hint">
            La norme de la voirie accessible est {LEGAL_MAX_SLOPE} %. Entre 2 et 15.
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
              <NumberField id={`${idPrefix}-down`} min={2} max={15} step={0.5} value={c.maxDown} fallback={LEGAL_MAX_SLOPE} onCommit={(n) => setC({ maxDown: n })} />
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
          <NumberField id={`${idPrefix}-width`} min={0.8} max={3} step={0.1} value={c.minSidewalk} fallback={LEGAL_MIN_SIDEWALK} onCommit={(n) => setC({ minSidewalk: n })} describedBy={`${idPrefix}-width-hint`} />
          <p id={`${idPrefix}-width-hint`} className="hint">
            La norme est {LEGAL_MIN_SIDEWALK.toLocaleString('fr-FR')} m libres d’obstacle. Entre 0,8 et 3.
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
