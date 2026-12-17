import { useEffect, useState } from 'react';
import { dataMix, SCORE_COVERAGE_THRESHOLD, type RouteSummary } from '../../core/summary';

const pct = (x: number) => Math.floor(x * 100); // never round up to "100 % documented"


const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The number shown on the plate: it counts from 0 up to the score once, unless the person asked
 * for less motion. React owns the text; GSAP only drives a value and loads when first needed.
 */
function useCountUp(target: number | null): number | null {
  const [shown, setShown] = useState<number | null>(() => (target === null || reduced() ? target : 0));
  useEffect(() => {
    if (target === null || reduced()) {
      setShown(target);
      return;
    }
    setShown(0);
    let cancelled = false;
    let revert: (() => void) | undefined;
    import('gsap')
      .then(({ gsap }) => {
        if (cancelled) return;
        const box = { v: 0 };
        const tween = gsap.to(box, {
          v: target,
          duration: 0.7,
          ease: 'power2.out',
          onUpdate: () => setShown(Math.round(box.v)),
          onComplete: () => setShown(target),
        });
        revert = () => tween.kill();
      })
      .catch(() => setShown(target));
    return () => {
      cancelled = true;
      revert?.();
    };
  }, [target]);
  return shown;
}

/**
 * The comfort plate: the score set like a number on a street sign, and under it how much of the
 * route the score rests on. The unknown share is drawn hatched, never hidden. Below the threshold
 * there is no score at all, and the plate says why.
 */
export function Score({
  route,
  detailed = true,
  compact = false,
  plate = true,
}: {
  route: RouteSummary;
  detailed?: boolean;
  compact?: boolean;
  /** false: only the criteria, for a place where the plate is already shown */
  plate?: boolean;
}) {
  const scored = route.globalScore !== null;
  const documented = pct(route.globalDocumented);
  const estimated = Math.min(pct(route.globalEstimated), 100 - documented);
  const mix = dataMix(route.globalDocumented, route.globalEstimated);
  const shown = useCountUp(route.globalScore);
  const said = scored
    ? `Confort ${route.globalScore} sur 100. Données : ${mix}.`
    : `Pas de note de confort : données trop incertaines (${mix}).`;

  if (!plate) return detailed ? <Criteria route={route} /> : null;
  return (
    <div className={`comfort${compact ? ' comfort--compact' : ''}`} data-scored={scored}>
      <p className="visually-hidden">{said}</p>
      <div className="comfort__plate" aria-hidden="true">
        {scored ? (
          <>
            <span className="comfort__num">{shown ?? route.globalScore}</span>
            <span className="comfort__unit">/100</span>
          </>
        ) : (
          <span className="comfort__none">Non noté</span>
        )}
        <span className="comfort__label">confort</span>
      </div>
      <div className="comfort__coverage" aria-hidden="true">
        <span className="coverage">
          <span className="coverage__known" style={{ width: `${documented}%` }} />
          <span className="coverage__estimated" style={{ left: `${documented}%`, width: `${estimated}%` }} />
        </span>
        <span className="comfort__note">{scored ? `Données : ${mix}` : `Données trop incertaines : ${mix}`}</span>
      </div>
      {detailed && <Criteria route={route} />}
    </div>
  );
}

function Criteria({ route }: { route: RouteSummary }) {
  return (
    <ul className="criteria" aria-label="Critères">
      {route.criteria
        .filter((c) => c.weight > 0 || c.key === 'time')
        .map((c) => (
          <li className="criterion" key={c.key}>
            <span>{c.label}</span>
            {c.score !== null ? (
              <span
                className="bar"
                data-partial={c.coverage < SCORE_COVERAGE_THRESHOLD}
                role="img"
                aria-label={`${c.score} sur 100, données ${dataMix(c.documented, c.estimated)}`}
              >
                <span style={{ width: `${c.score}%` }} />
              </span>
            ) : (
              <span className="hint">non évalué</span>
            )}
            <span className="criterion__num" aria-hidden="true">
              {c.score ?? '–'}
            </span>
            {c.note && <span className="criterion__note">{c.note}</span>}
          </li>
        ))}
    </ul>
  );
}
