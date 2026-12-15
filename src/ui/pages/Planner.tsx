import { memo, useEffect, useMemo, useRef, useState } from "react";
import type { LonLat } from "../../core/geo";
import type { RouteRole } from "../../core/router";
import { load, save } from "../../services/storage";
import { AddressField, type AddressHandle } from "../components/AddressField";
import { ProfileIcon } from "../components/ProfileIcon";
import {
  LazyMap as MapView,
  type MapLine,
  type MapMarker,
} from "../components/LazyMap";
import { InspectContext, Results, ROUTE_COLOURS, Score } from "../components/Results";
import { ROUTE_PATTERN, RouteSwatch } from "../components/RouteSwatch";
import { alongLine } from "../../core/geo";
import { fmtDist, fmtDuration } from "../../core/summary";
import { runPlan } from "../plan";
import { nowPlan, useStore, type Plan } from "../store";

type When = "now" | "depart" | "arrive";
/** The last search, kept for this tab only so a reload shows the same trip again. */
const LAST_KEY = "ttc:last-trip";
interface LastTrip {
  plan: Plan;
  when: When;
}

export function Planner() {
  const { outcome, selected, network } = useStore();
  const [mapOpen, setMapOpen] = useState(false);
  const [inspected, setInspected] = useState<number | null>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const closeMap = useRef<HTMLButtonElement>(null);
  const [introSeen] = useState(() => load("introSeen", false));

  useEffect(() => {
    if (mapOpen) closeMap.current?.focus();
  }, [mapOpen]);
  useEffect(() => {
    if (!mapOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && hideMap();
    window.addEventListener("keydown", onKey);
    // the overlay is modal: what lies behind it can be neither focused nor read
    const behind = [
      document.querySelector(".site-header"),
      document.querySelector(".planner-column"),
      document.querySelector(".skip-link"),
    ].filter((el): el is HTMLElement => !!el);
    behind.forEach((el) => (el.inert = true));
    // turning the phone or widening the window past the phone layout ends the overlay
    const wide = window.matchMedia("(min-width: 52.01rem)");
    const onWide = () => wide.matches && hideMap();
    wide.addEventListener("change", onWide);
    return () => {
      window.removeEventListener("keydown", onKey);
      wide.removeEventListener("change", onWide);
      behind.forEach((el) => (el.inert = false));
    };
  }, [mapOpen]);

  function hideMap() {
    setMapOpen(false);
    window.setTimeout(() => toggle.current?.focus(), 0);
  }

  const { lines, markers: baseMarkers, fit } = useMemo(() => {
    const lines: MapLine[] = [];
    const markers: MapMarker[] = [];
    let fit: LonLat[] | undefined;
    if (outcome) {
      const { answer, plan } = outcome;
      if (answer.ok) {
        answer.routes.forEach((r, i) =>
          lines.push({
            coordinates: r.coordinates,
            colour: ROUTE_COLOURS[r.role],
            pattern: ROUTE_PATTERN[r.role],
            selected: i === selected,
          }),
        );
        const sel = answer.routes[selected];
        sel?.warnings.forEach(
          (w) =>
            w.at && markers.push({ at: w.at, kind: "warn", label: w.text }),
        );
        fit = answer.routes
          .flatMap((r) => [r.coordinates[0]!, r.coordinates.at(-1)!])
          .concat(sel ? sel.coordinates : [])
          .concat([plan.from?.position, plan.to?.position].filter((p): p is LonLat => !!p));
      } else if (outcome.transit) {
        lines.push({
          coordinates: outcome.transit.walkTo,
          colour: ROUTE_COLOURS.best,
          pattern: "dot",
          selected: true,
        });
        lines.push({
          coordinates: outcome.transit.walkFrom,
          colour: ROUTE_COLOURS.best,
          pattern: "dot",
          selected: true,
        });
        fit = [...outcome.transit.walkTo, ...outcome.transit.walkFrom];
      }
      if (plan.from)
        markers.push({
          at: plan.from.position,
          kind: "from",
          label: `Départ : ${plan.from.label}`,
        });
      if (plan.to)
        markers.push({
          at: plan.to.position,
          kind: "to",
          label: `Arrivée : ${plan.to.label}`,
        });
      if (!fit && plan.from && plan.to)
        fit = [plan.from.position, plan.to.position];
    }
    return { lines, markers, fit };
  }, [outcome, selected]);

  // looking along the relief adds one marker on top; the lines and the view stay as they are
  const markers = useMemo(() => {
    const sel = outcome?.answer.ok ? outcome.answer.routes[selected] : undefined;
    const here = sel && inspected !== null ? alongLine(sel.coordinates, inspected) : null;
    return here
      ? [...baseMarkers, { at: here, kind: "here" as const, label: "Passage regardé sur le relief" }]
      : baseMarkers;
  }, [baseMarkers, inspected, outcome, selected]);

  useEffect(() => setInspected(null), [outcome, selected]);

  const works = useMemo(
    () => network?.works.map((w) => w.outline) ?? [],
    [network],
  );
  const roles: RouteRole[] = outcome?.answer.ok ? outcome.answer.routes.map((r) => r.role) : [];
  const walkLegs = !outcome?.answer.ok && !!outcome?.transit;

  return (
    <div className="planner-layout">
      <div className="planner-column">
        <h1 className="visually-hidden">Trouver un trajet à pied adapté</h1>
        <Form showIntro={!outcome && !introSeen} />
        {outcome && (
          <button
            ref={toggle}
            type="button"
            className="btn btn--quiet btn--block map-toggle"
            aria-expanded={mapOpen}
            aria-controls="map-pane"
            onClick={() => setMapOpen(true)}
          >
            Voir les trajets sur la carte
          </button>
        )}
        <InspectContext.Provider value={setInspected}>
          <ResultsList />
        </InspectContext.Provider>
      </div>
      <div
        id="map-pane"
        className={`map-pane${mapOpen ? " is-open" : ""}${mapOpen && outcome?.answer.ok ? " has-sheet" : ""}`}
        role={mapOpen ? "dialog" : undefined}
        aria-modal={mapOpen || undefined}
        aria-label={mapOpen ? "Carte des trajets" : undefined}
      >
        <button
          ref={closeMap}
          type="button"
          className="btn map-close"
          onClick={hideMap}
        >
          Revenir à la liste
        </button>
        <MapView
          label="Carte des trajets"
          lines={lines}
          markers={markers}
          works={works}
          pois={outcome ? network?.pois : undefined}
          fit={fit}
        />
        <MapLegend
          roles={roles}
          walkLegs={walkLegs}
          hasWorks={works.length > 0}
          hasPois={!!outcome}
        />
        {mapOpen && (
          <MapSheet>
            <MapLegend roles={roles} walkLegs={false} hasWorks={works.length > 0} hasPois={!!outcome} />
          </MapSheet>
        )}
      </div>
    </div>
  );
}

// the relief reports at pointer speed: the form and the list need not redraw for it
const ResultsList = memo(Results);

/** First visit: what the site is for, what it promises, and a real example to try. */
function Intro({ onExample, ready }: { onExample: () => void; ready: boolean }) {
  return (
    <section className="intro" aria-labelledby="intro-title">
      <h2 id="intro-title" className="intro__title">
        Votre ville, à votre rythme.
      </h2>
      <p className="intro__lead">
        Pas forcément le chemin le plus court. Celui qui vous convient le mieux.
      </p>
      <ul className="intro__points">
        <li>
          Pentes, marches, trottoirs étroits et chantiers évités selon votre
          profil.
        </li>
        <li>Chaque choix expliqué, chaque donnée manquante signalée.</li>
        <li>Lyon et Villeurbanne, gratuit, sans compte.</li>
      </ul>
      <button
        type="button"
        className="btn btn--quiet example-btn"
        onClick={onExample}
        disabled={!ready}
      >
        Essayer un exemple : de Bellecour à la Croix-Rousse
      </button>
    </section>
  );
}

/** A real trip for the example button: the climb that makes Lyon walks hard. */
const EXAMPLE = {
  from: {
    label: "Place Bellecour",
    detail: "Lyon 2e",
    position: [4.8327, 45.7588] as LonLat,
    kind: "place" as const,
  },
  to: {
    label: "Place de la Croix-Rousse",
    detail: "Lyon 4e",
    position: [4.8325, 45.7755] as LonLat,
    kind: "place" as const,
  },
};

/**
 * On a phone, the map opens full screen with a sheet at the bottom: switch between the routes
 * and see the essentials without going back to the list.
 */
function MapSheet({ children }: { children: React.ReactNode }) {
  const { outcome, selected, setSelected } = useStore();
  const [expanded, setExpanded] = useState(false);
  const drag = useRef<number | null>(null);
  const dragged = useRef(false);
  if (!outcome?.answer.ok) return null;
  const routes = outcome.answer.routes;
  const route = routes[selected] ?? routes[0]!;
  return (
    <section className="map-sheet" data-expanded={expanded} aria-label="Trajets">
      <button
        type="button"
        className="map-sheet__handle"
        aria-expanded={expanded}
        aria-controls="map-sheet-more"
        onClick={() => {
          // a swipe already chose; the click that follows it changes nothing
          if (dragged.current) dragged.current = false;
          else setExpanded((e) => !e);
        }}
        onPointerDown={(e) => {
          drag.current = e.clientY;
          dragged.current = false;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerUp={(e) => {
          if (drag.current === null) return;
          const dy = e.clientY - drag.current;
          drag.current = null;
          if (Math.abs(dy) > 24) {
            dragged.current = true;
            setExpanded(dy < 0);
          }
        }}
      >
        <span className="map-sheet__grip" aria-hidden="true" />
        {expanded ? "Moins de détails" : "Plus de détails"}
      </button>
      {routes.length > 1 && (
        <div className="map-sheet__switch" role="group" aria-label="Choisir le trajet">
          {routes.map((r, i) => (
            <button
              key={r.id}
              type="button"
              aria-pressed={i === selected}
              onClick={() => setSelected(i)}
            >
              <RouteSwatch role={r.role} width={22} />
              <span>{r.title}</span>
              <b>{fmtDuration(r.duration)}</b>
            </button>
          ))}
        </div>
      )}
      <div className="map-sheet__summary">
        <p className="map-sheet__title">
          <RouteSwatch role={route.role} />
          {route.title}, {fmtDuration(route.duration)}, {fmtDist(route.length)}
        </p>
        <Score route={route} detailed={false} compact />
      </div>
      <div id="map-sheet-more" hidden={!expanded}>
        {route.warnings.length > 0 && (
          <ul className="warnings" aria-label="Points à vérifier">
            {route.warnings.slice(0, 4).map((w) => (
              <li key={w.text}>{w.text}</li>
            ))}
          </ul>
        )}
        <a className="btn btn--block" href={`#/guidage/${selected}`}>
          Démarrer le guidage
        </a>
        {children}
      </div>
    </section>
  );
}

const LEGEND: Record<RouteRole, string> = {
  best: "Le plus adapté",
  fastest: "Le plus rapide",
  alternative: "Autre possibilité",
};

function MapLegend({
  roles,
  walkLegs,
  hasWorks,
  hasPois,
}: {
  roles: RouteRole[];
  /** no walk fits: only the walks to and from the stops are drawn */
  walkLegs: boolean;
  hasWorks: boolean;
  hasPois: boolean;
}) {
  if (roles.length === 0 && !walkLegs) return null;
  return (
    <div className="map-legend" aria-hidden="true">
      <ul>
        {roles.map((r) => (
          <li key={r}>
            <RouteSwatch role={r} width={28} />
            {LEGEND[r]}
          </li>
        ))}
        {walkLegs && (
          <li>
            <RouteSwatch role="best" pattern="dot" width={28} />
            Marche vers et depuis l’arrêt
          </li>
        )}
        {hasWorks && (
          <li className="map-legend__extra">
            <i className="map-legend__works" />
            Chantier en cours
          </li>
        )}
        {hasPois && (
          <li className="map-legend__dots map-legend__extra">
            <span><b style={{ background: "#2d6a3e" }} />Banc</span>
            <span><b style={{ background: "#39424a" }} />Toilettes</span>
            <span><b style={{ background: "#4a90c2" }} />Fontaine</span>
            <small>visibles en zoomant</small>
          </li>
        )}
      </ul>
    </div>
  );
}

const Form = memo(PlannerForm);

function PlannerForm({ showIntro }: { showIntro: boolean }) {
  const {
    plan,
    setPlan,
    profiles,
    activeProfile,
    setActiveProfileId,
    context,
    setContext,
    reports,
    outcome,
    setOutcome,
    network,
    networkError,
  } = useStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{
    message: string;
    field?: string;
    code?: "past";
  } | null>(null);
  const [when, setWhen] = useState<When>("now");
  const fromField = useRef<AddressHandle>(null);
  const toField = useRef<AddressHandle>(null);
  const dateField = useRef<HTMLInputElement>(null);
  const restored = useRef<LastTrip | null>(null);
  const todayBox = useRef<HTMLDetailsElement>(null);
  // a need already ticked stays in view; after that, the person opens and closes the box
  useEffect(() => {
    if (todayBox.current && (context.tired || context.needBreaks || context.livelyStreets)) todayBox.current.open = true;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // a reload in the same tab brings the last trip back
  useEffect(() => {
    if (outcome) return;
    try {
      const raw = sessionStorage.getItem(LAST_KEY);
      if (!raw) return;
      const last = JSON.parse(raw) as LastTrip;
      restored.current = last;
      setPlan(last.plan);
      setWhen(last.when);
    } catch {
      /* ignore a damaged entry */
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!network || !restored.current) return;
    const last = restored.current;
    restored.current = null;
    void go(last.plan, last.when, false);
  }, [network]); // eslint-disable-line react-hooks/exhaustive-deps

  // results follow the profile and today's settings: no stale routes after a change, made here,
  // on the profile page, or while a calculation was running
  const settingsKey = JSON.stringify([activeProfile, context]);
  const tried = useRef<string | null>(null);
  useEffect(() => {
    if (!outcome || busy) return;
    if (JSON.stringify([outcome.profile, outcome.context]) === settingsKey)
      return;
    if (tried.current === settingsKey) return; // already tried and failed: wait for the user
    tried.current = settingsKey;
    void go(outcome.plan, outcome.when ?? when, false);
  }, [settingsKey, busy, outcome]); // eslint-disable-line react-hooks/exhaustive-deps

  function effective(p: Plan, w: When): Plan {
    return w === "now"
      ? { ...p, ...nowPlan(), from: p.from, to: p.to, mode: "depart" }
      : { ...p, mode: w };
  }

  const runId = useRef(0);
  async function go(p: Plan, w: When, moveFocus: boolean) {
    const id = ++runId.current;
    setError(null);
    setBusy(true);
    try {
      const res = await runPlan(
        effective(p, w),
        activeProfile,
        context,
        reports,
      );
      if (id !== runId.current) return; // a newer search has started: its answer wins
      if (res.ok) {
        setOutcome({ ...res.outcome, when: w });
        save("introSeen", true);
        try {
          sessionStorage.setItem(
            LAST_KEY,
            JSON.stringify({ plan: p, when: w } satisfies LastTrip),
          );
        } catch {
          /* private mode: the trip just won't survive a reload */
        }
      } else {
        setError({ message: res.message, field: res.field, code: res.code });
        if (moveFocus) focusField(res.field);
      }
    } catch (err) {
      if (id !== runId.current) return;
      setError({
        message: `Le calcul a échoué : ${(err as Error).message}. Rechargez la page puis réessayez.`,
      });
    } finally {
      if (id === runId.current) setBusy(false);
    }
  }

  function focusField(field?: string) {
    window.setTimeout(() => {
      if (field === "from") fromField.current?.focus();
      else if (field === "to") toField.current?.focus();
      else if (field === "time") dateField.current?.focus();
    }, 0);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);
    // text typed but no suggestion chosen: take the first suggestion
    const from = await fromField.current?.commit();
    const to = await toField.current?.commit();
    setBusy(false);
    if (!from) {
      setError({
        message: "Choisissez un point de départ dans la liste.",
        field: "from",
      });
      return focusField("from");
    }
    if (!to) {
      setError({
        message: "Choisissez une destination dans la liste.",
        field: "to",
      });
      return focusField("to");
    }
    const p = { ...plan, from, to };
    setPlan(p);
    await go(p, when, true);
  }

  function leaveNow() {
    if (busy) return;
    setWhen("now");
    if (plan.from && plan.to) void go(plan, "now", true);
  }

  const pastTime = error?.code === "past";
  const todayCount = [context.tired, context.needBreaks, context.livelyStreets].filter(Boolean).length;

  function tryExample() {
    if (busy || !network) return;
    const p = { ...plan, ...EXAMPLE };
    setPlan(p);
    setWhen("now");
    void go(p, "now", true);
  }

  return (
    <form onSubmit={submit} noValidate className="planner-form">
      {showIntro && <Intro onExample={tryExample} ready={!!network && !busy} />}
      {networkError && (
        <p className="status status--warn">
          Le réseau piéton n’a pas pu être chargé ({networkError}). Vérifiez
          votre connexion puis rechargez la page.
        </p>
      )}
      <div className="trip-card">
        <AddressField
          label="Départ"
          value={plan.from}
          onChange={(from) => setPlan({ ...plan, from })}
          invalid={error?.field === "from"}
          errorId="plan-error"
          allowMyPosition
          handle={fromField}
        />
        <button
          type="button"
          className="btn btn--quiet icon-btn swap-btn"
          onClick={() => setPlan({ ...plan, from: plan.to, to: plan.from })}
          aria-label="Inverser départ et arrivée"
          title="Inverser départ et arrivée"
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            aria-hidden="true"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M7 4v16M7 4 3.5 7.5M7 4l3.5 3.5M17 20V4M17 20l-3.5-3.5M17 20l3.5-3.5" />
          </svg>
        </button>
        <AddressField
          label="Arrivée"
          value={plan.to}
          onChange={(to) => setPlan({ ...plan, to })}
          invalid={error?.field === "to"}
          errorId="plan-error"
          handle={toField}
        />
      </div>
      <fieldset>
        <legend>Quand ?</legend>
        <div className="choices">
          {(
            [
              ["now", "Maintenant"],
              ["depart", "Partir à"],
              ["arrive", "Arriver pour"],
            ] as const
          ).map(([v, l]) => (
            <label className="choice" key={v}>
              <input
                type="radio"
                name="when"
                value={v}
                checked={when === v}
                onChange={() => setWhen(v)}
              />
              <span>{l}</span>
            </label>
          ))}
        </div>
        {when !== "now" && (
          <div className="field-row" style={{ marginTop: "0.6rem" }}>
            <div>
              <label htmlFor="plan-date">Date</label>
              <input
                ref={dateField}
                id="plan-date"
                type="date"
                value={plan.date}
                onChange={(e) => setPlan({ ...plan, date: e.target.value })}
                aria-invalid={error?.field === "time" || undefined}
                aria-describedby={
                  error?.field === "time" ? "plan-error" : undefined
                }
              />
            </div>
            <div>
              <label htmlFor="plan-time">Heure</label>
              <input
                id="plan-time"
                type="time"
                value={plan.time}
                onChange={(e) => setPlan({ ...plan, time: e.target.value })}
                aria-invalid={error?.field === "time" || undefined}
                aria-describedby={
                  error?.field === "time" ? "plan-error" : undefined
                }
              />
            </div>
          </div>
        )}
      </fieldset>

      <fieldset>
        <legend>Mon profil</legend>
        <div className="tiles">
          {profiles.map((p) => (
            <label className="tile" key={p.id}>
              <input
                type="radio"
                name="profile"
                value={p.id}
                checked={activeProfile.id === p.id}
                onChange={() => setActiveProfileId(p.id)}
                aria-describedby="profile-desc"
              />
              <span>
                <ProfileIcon id={p.id} />
                {p.label}
              </span>
            </label>
          ))}
        </div>
        <p id="profile-desc" className="hint profile-desc">
          {activeProfile.description} <a href="#/profil">Régler ce profil</a>
        </p>
      </fieldset>

      <details className="today" ref={todayBox}>
        <summary>
          <span className="today__label">Pour ce trajet : fatigue, pauses, rues animées</span>
          {todayCount > 0 && <span className="chip">{todayCount} choisi{todayCount > 1 ? "s" : ""}</span>}
        </summary>
      <fieldset>
        <legend className="visually-hidden">Aujourd’hui</legend>
        <label className="check">
          <input
            type="checkbox"
            checked={context.tired}
            onChange={(e) =>
              setContext({ ...context, tired: e.target.checked })
            }
          />
          <span>Fatigue plus forte que d’habitude : moins de montée</span>
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={context.needBreaks}
            onChange={(e) =>
              setContext({ ...context, needBreaks: e.target.checked })
            }
          />
          <span>Besoin de pauses : des bancs sur le chemin</span>
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={context.livelyStreets}
            onChange={(e) =>
              setContext({ ...context, livelyStreets: e.target.checked })
            }
          />
          <span>Préférer des rues fréquentées et éclairées</span>
        </label>
        <p className="hint">Valable pour ce trajet seulement.</p>
      </fieldset>
      </details>

      <div className="submit-bar">
        {error && (
          <div className="error" role="alert">
            <p id="plan-error">{error.message}</p>
            {pastTime && (
              <button
                type="button"
                className="btn btn--small"
                onClick={leaveNow}
              >
                Partir maintenant
              </button>
            )}
          </div>
        )}
        <button
          type="submit"
          className="btn btn--block"
          disabled={busy || (!network && !networkError)}
        >
          {busy
            ? "Calcul en cours…"
            : !network && !networkError
              ? "Chargement du réseau piéton…"
              : "Trouver mon trajet"}
        </button>
      </div>
    </form>
  );
}
