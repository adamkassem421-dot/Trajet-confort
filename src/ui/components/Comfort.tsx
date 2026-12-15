import { useEffect, useRef } from 'react';
import { SCORE_COVERAGE_THRESHOLD, type RouteSummary } from '../../core/summary';

const pct = (x: number) => Math.round(x * 100);

/** Count from 0 up to the score once, unless the person asked for less motion. GSAP loads only when needed. */
function useCountUp(target: number | null) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || target === null) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let cancelled = false;
    let revert: (() => void) | undefined;
    void import('gsap').then(({ gsap }) => {
      if (cancelled || !ref.current) return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const box = { v: 0 };
        gsap.to(box, {
          v: target,
          duration: 0.7,
          ease: 'power2.out',
          onUpdate: () => {
            if (ref.current) ref.current.textContent = String(Math.round(box.v));
          },
          onComplete: () => {
            if (ref.current) ref.current.textContent = String(target);
          },
        });
      });
      revert = () => mm.revert();
    });
    return () => {
      cancelled = true;
      revert?.();
      if (ref.current) ref.current.textContent = String(target);
    };
  }, [target]);
  return ref;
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
  const known = pct(route.globalCoverage);
  const min = pct(SCORE_COVERAGE_THRESHOLD);
  const num = useCountUp(route.globalScore);
  const said = scored
    ? `Confort ${route.globalScore} sur 100, calculé sur ${known} % de données documentées.`
    : `Pas de note de confort : ${known} % du trajet documenté, ${min} % requis.`;

  if (!plate) return detailed ? <Criteria route={route} /> : null;
  return (
    <div className={`comfort${compact ? ' comfort--compact' : ''}`} data-scored={scored}>
      <p className="visually-hidden">{said}</p>
      <div className="comfort__plate" aria-hidden="true">
        {scored ? (
          <>
            <span className="comfort__num" ref={num} key={route.globalScore}>
              {route.globalScore}
            </span>
            <span className="comfort__unit">/100</span>
          </>
        ) : (
          <span className="comfort__none">Non noté</span>
        )}
        <span className="comfort__label">confort</span>
      </div>
      <div className="comfort__coverage" aria-hidden="true">
        <span className="coverage">
          <span className="coverage__known" style={{ width: `${known}%` }} />
          <span className="coverage__min" style={{ left: `${min}%` }} />
        </span>
        <span className="comfort__note">
          {scored ? `Calculé sur ${known} % de données documentées` : `Données insuffisantes : ${known} % documenté, ${min} % requis`}
        </span>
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
                aria-label={`${c.score} sur 100, données ${pct(c.coverage)} %`}
              >
                <span style={{ width: `${c.score}%` }} />
              </span>
            ) : (
              <span className="hint">non évalué</span>
            )}
            <span className="criterion__num" aria-hidden="true">
              {c.score ?? '–'}
            </span>
          </li>
        ))}
    </ul>
  );
}
