import { useEffect, useRef } from "react";
import type { RouteSummary } from "../../core/summary";
import { fmtDist, fmtDuration, fmtPct, plural } from "../../core/summary";
import { crossesMidnight, frTime, schedule } from "../../core/time";
import { weatherLabel } from "../../services/weather";
import { useStore, type Outcome } from "../store";
import { Relief } from "./Relief";
import { NoRoute } from "./NoRoute";
import { TransitPanel } from "./TransitPanel";

export const ROUTE_COLOURS = {
  best: "#0e6e7e",
  fastest: "#56656d",
  alternative: "#6b3fa0",
} as const;

export function Results() {
  const { outcome, selected, setSelected } = useStore();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!outcome || !heading.current) return;
    heading.current.focus({ preventScroll: true });
    heading.current.scrollIntoView({
      block: "start",
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  }, [outcome]);
  if (!outcome) return null;
  const { answer } = outcome;
  return (
    <section aria-labelledby="results-title" className="results">
      <h2 id="results-title" tabIndex={-1} ref={heading}>
        {answer.ok
          ? answer.routes.length === 1
            ? "1 trajet proposé"
            : `${answer.routes.length} trajets proposés`
          : "Pas de trajet à pied adapté"}
      </h2>
      <Conditions outcome={outcome} />
      {answer.ok ? (
        <>
          {answer.snapFrom > 60 && (
            <p className="status status--warn">
              Le trajet commence à {Math.round(answer.snapFrom)} m du point
              demandé, sur le passage praticable le plus proche.
            </p>
          )}
          {answer.snapTo > 60 && (
            <p className="status status--warn">
              Le trajet s’arrête à {Math.round(answer.snapTo)} m du point
              demandé, sur le passage praticable le plus proche.
            </p>
          )}
          {outcome.transit && outcome.transitReason === "faster" && (
            <TransitPanel
              transit={outcome.transit}
              title="Plus rapide en transports en commun"
              intro={`Ce trajet à pied est long. En TCL accessibles, comptez environ ${fmtDuration(outcome.transit.option.total)} au lieu de ${fmtDuration(answer.routes[0]!.duration)}.`}
            />
          )}
          <ol className="routes">
            {answer.routes.map((r, i) => (
              <RouteCard
                key={r.id}
                route={r}
                index={i}
                reasons={answer.reasons[i] ?? []}
                outcome={outcome}
                selected={selected === i}
                onSelect={() => setSelected(i)}
              />
            ))}
          </ol>
        </>
      ) : (
        <NoRoute outcome={outcome} />
      )}
    </section>
  );
}

function Conditions({ outcome }: { outcome: Outcome }) {
  const w = outcome.weather;
  return (
    <p className="conditions">
      <span>{outcome.night ? "De nuit" : "De jour"}</span>
      <span>
        {w.ok
          ? `${weatherLabel(w.weather.weatherCode)}, ${Math.round(w.weather.temperature)} °C (ressenti ${Math.round(w.weather.apparentTemperature)} °C)`
          : w.message}
      </span>
      <span>Profil : {outcome.profile.label}</span>
    </p>
  );
}

function RouteCard({
  route,
  index,
  reasons,
  outcome,
  selected,
  onSelect,
}: {
  route: RouteSummary;
  index: number;
  reasons: string[];
  outcome: Outcome;
  selected: boolean;
  onSelect: () => void;
}) {
  const colour = ROUTE_COLOURS[route.role];
  const sched = schedule(
    outcome.plan.mode,
    new Date(outcome.requestedInstant),
    route.duration,
  );
  const nextDay = crossesMidnight(sched.departure, sched.arrival);
  const titleId = `route-${index}-title`;
  return (
    <li
      className="route"
      data-selected={selected}
      style={{ ["--route-colour" as string]: colour }}
      aria-labelledby={titleId}
    >
      <div className="route__head">
        <h3 className="route__title" id={titleId}>
          <button
            type="button"
            className="route__select"
            onClick={onSelect}
            aria-pressed={selected}
          >
            {route.title}
          </button>
        </h3>
        <span className="route__duration">{fmtDuration(route.duration)}</span>
      </div>
      <p className="route__times">
        Départ {frTime(sched.departure)}, arrivée {frTime(sched.arrival)}
        {nextDay ? " (le lendemain)" : ""}
      </p>

      {reasons.length > 0 && (
        <ul
          className="reasons"
          aria-label={
            route.role === "best"
              ? "Pourquoi ce trajet"
              : "Différences avec le trajet recommandé"
          }
        >
          {reasons.slice(0, 4).map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      )}

      <dl className="facts">
        <div>
          <dt>Distance</dt>
          <dd>{fmtDist(route.length)}</dd>
        </div>
        <div>
          <dt>Montée / descente</dt>
          <dd>
            {Math.round(route.climb)} m / {Math.round(route.descent)} m
          </dd>
        </div>
        <div>
          <dt>Pente la plus raide</dt>
          <dd>
            {route.steepestUp
              ? `${fmtPct(route.steepestUp.grade)}`
              : "inconnue"}
            {route.steepestUp && (
              <span className="hint">
                {" "}
                {route.steepestUp.source === "measured" ? "mesurée" : "estimée"}
              </span>
            )}
          </dd>
        </div>
        <div>
          <dt>Marches</dt>
          <dd>{stairsText(route)}</dd>
        </div>
      </dl>

      <Relief
        points={route.relief}
        climb={route.climb}
        descent={route.descent}
        compact={!selected}
      />

      <Score route={route} detailed={selected} />

      {route.warnings.length > 0 && (
        <ul className="warnings" aria-label="Points à vérifier">
          {route.warnings.slice(0, selected ? 8 : 2).map((w) => (
            <li key={w.text}>{w.text}</li>
          ))}
          {!selected && route.warnings.length > 2 && (
            <li>
              {plural(
                route.warnings.length - 2,
                "autre point",
                "autres points",
              )}{" "}
              à vérifier
            </li>
          )}
        </ul>
      )}

      <div className="route__actions">
        <a className="btn" href={`#/guidage/${index}`}>
          Démarrer le guidage
        </a>
        <a className="btn btn--quiet" href={`#/pourquoi/${index}`}>
          Pourquoi ce trajet ?
        </a>
        {!selected && (
          <button type="button" className="btn btn--quiet" onClick={onSelect}>
            Voir sur la carte
          </button>
        )}
      </div>

      {selected && (
        <details>
          <summary>Étapes ({route.steps.length})</summary>
          <ol className="steps">
            {route.steps.map((s, i) => (
              <li key={i}>
                {s.instruction}
                {s.distance > 0 && (
                  <span className="dist">, {fmtDist(s.distance)}</span>
                )}
              </li>
            ))}
          </ol>
        </details>
      )}
    </li>
  );
}

/** Stairs in plain words: known flights first, then places where a step is only possible. */
export function stairsText(
  r: Pick<RouteSummary, "stairsVerified" | "stairsSuspected">,
): string {
  const known =
    r.stairsVerified === 0
      ? "Aucun escalier connu"
      : plural(r.stairsVerified, "escalier");
  if (!r.stairsSuspected)
    return r.stairsVerified === 0 ? "Aucune connue" : known;
  return `${known}, ${plural(r.stairsSuspected, "passage avec marches possible", "passages avec marches possibles")}`;
}

export function Score({
  route,
  detailed = true,
}: {
  route: RouteSummary;
  detailed?: boolean;
}) {
  return (
    <>
      <p className="score">
        {route.globalScore !== null ? (
          <>
            <strong>{route.globalScore}/100</strong>
            <span className="hint">
              confort calculé sur {Math.round(route.globalCoverage * 100)} % de
              données documentées
            </span>
          </>
        ) : (
          <span className="hint">
            Score global non affiché : données insuffisantes (
            {Math.round(route.globalCoverage * 100)} % documenté, 70 % requis).
          </span>
        )}
      </p>
      {detailed && (
        <ul className="criteria" aria-label="Critères">
          {route.criteria
            .filter((c) => c.weight > 0 || c.key === "time")
            .map((c) => (
              <li className="criterion" key={c.key}>
                <span>{c.label}</span>
                {c.score !== null ? (
                  <span
                    className="bar"
                    data-partial={c.coverage < 0.7}
                    role="img"
                    aria-label={`${c.score} sur 100, données ${Math.round(c.coverage * 100)} %`}
                  >
                    <span style={{ width: `${c.score}%` }} />
                  </span>
                ) : (
                  <span className="hint">non évalué</span>
                )}
                <span aria-hidden="true">{c.score ?? "–"}</span>
              </li>
            ))}
        </ul>
      )}
    </>
  );
}
