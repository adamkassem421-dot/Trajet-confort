import { useEffect, useState } from 'react';
import { fmtDuration } from '../../core/summary';
import { frDate } from '../../core/time';
import type { TransitView } from '../../worker/messages';
import { loadLines, type LinesFile } from '../../services/lines';
import { useStore, type TransitFocus } from '../store';

/** Below this, the gap is the width of a street or a square, not a passage to check. */
const GAP_SAID = 25;

const MODE_WORDS = { bus: 'le bus', tramway: 'le tramway', métro: 'le métro', funiculaire: 'le funiculaire' } as const;

/** Asks the planner to show the map (on a phone it is behind a button). */
export const SHOW_MAP_EVENT = 'ttc:show-map';

/**
 * Accessible TCL trip: reach the stop, ride (one change at most), reach the destination.
 * Each step is a button that centres the map on it (UX-021); the verbs say « rejoignez », right for
 * walking and for rolling alike (UX-020). A rail option close in time is offered beside a bus (RTE-006).
 */
export function TransitPanel({ transit, title, intro }: { transit: TransitView; title: string; intro?: string }) {
  const { transitPick, setTransitPick, transitFocus, setTransitFocus, network, outcome } = useStore();
  // late at night a line may have stopped: the site has no real timetable, so it says so (night persona, tour 3)
  const hour = Number(outcome?.plan.time?.slice(0, 2));
  const late = Number.isFinite(hour) && (hour >= 22 || hour < 5);
  const [lines, setLines] = useState<LinesFile | null>(null);
  useEffect(() => {
    let live = true;
    void loadLines().then((f) => live && setLines(f));
    return () => {
      live = false;
    };
  }, []);
  const options = [transit, ...(transit.alternative ? [transit.alternative] : [])];
  const t = options[transitPick] ?? transit;
  const legs = t.option.legs;
  const stopsDate = network?.sources.find((s) => s.id === 'tcl-arrets')?.fetchedAt;
  const focus = (f: TransitFocus) => {
    setTransitFocus(f);
    window.dispatchEvent(new Event(SHOW_MAP_EVENT));
  };
  const isFocus = (f: TransitFocus) => !!transitFocus && transitFocus.kind === f.kind && (f.kind !== 'ride' || (transitFocus.kind === 'ride' && transitFocus.leg === f.leg));
  const badge = (line: string) => (
    <span className="line-badge" style={{ background: lines?.lines[line]?.colour ?? 'var(--brand)' }}>
      {line}
    </span>
  );
  const summary = (v: TransitView) =>
    v.option.legs
      .map((l) => `${l.mode} ${l.line}`)
      .join(' puis ');

  return (
    <div className="panel transit">
      <h3>{title}</h3>
      {intro && <p>{intro}</p>}
      {options.length > 1 && (
        <div className="transit__choices" role="group" aria-label="Choisir une option TCL">
          {options.map((v, i) => (
            <button key={i} type="button" className="transit__choice" aria-pressed={i === transitPick} onClick={() => setTransitPick(i)}>
              <span className="transit__choice-lines">
                {v.option.legs.map((l) => (
                  <span key={l.line}>{badge(l.line)}</span>
                ))}
              </span>
              <span>
                <b>{fmtDuration(v.option.total)}</b>
                <span className="visually-hidden"> en {summary(v)}</span>
              </span>
            </button>
          ))}
        </div>
      )}
      <p className="hint">Touchez une étape pour la voir sur la carte.</p>
      <ol className="transit__steps">
        <li>
          <button type="button" className="transit__step" aria-pressed={isFocus({ kind: 'walk-to' })} onClick={() => focus({ kind: 'walk-to' })}>
            <span>
              Rejoignez l’arrêt <strong>{legs[0]!.board.name}</strong>
            </span>
          </button>
        </li>
        {legs.map((l, i) => (
          <li key={l.line + i}>
            <button type="button" className="transit__step" aria-pressed={isFocus({ kind: 'ride', leg: i })} onClick={() => focus({ kind: 'ride', leg: i })}>
              {badge(l.line)}
              <span>
                {i > 0 && `Changez à ${l.board.name} : `}Prenez {MODE_WORDS[l.mode]} <strong>{l.line}</strong> jusqu’à <strong>{l.alight.name}</strong>, environ {fmtDuration(l.rideTime)} à bord
              </span>
            </button>
          </li>
        ))}
        <li>
          <button type="button" className="transit__step" aria-pressed={isFocus({ kind: 'walk-from' })} onClick={() => focus({ kind: 'walk-from' })}>
            Rejoignez votre destination
          </button>
        </li>
      </ol>
      <dl className="facts">
        <div>
          <dt>Durée totale estimée</dt>
          <dd>{fmtDuration(t.option.total)}</dd>
        </div>
        <div>
          <dt>Hors transports</dt>
          <dd>{fmtDuration(t.option.walkTime)}</dd>
        </div>
        <div>
          <dt>Attente moyenne</dt>
          <dd>{fmtDuration(legs.reduce((s, l) => s + l.waitTime, 0))}</dd>
        </div>
      </dl>
      <p className="hint">
        Arrêts déclarés accessibles par SYTRAL Mobilités{legs.some((l) => l.mode === 'métro' || l.mode === 'funiculaire') ? ', avec ascenseur pour le métro et le funiculaire' : ''}
        {stopsDate ? ` (données du ${frDate(stopsDate.slice(0, 10))})` : ''}. Le temps à bord est une estimation, sans les horaires réels.
      </p>
      {late && (
        <p className="status status--warn">
          Tard le soir et la nuit, certaines lignes ne circulent plus : vérifiez que celle-ci passe encore à cette heure.{' '}
          <a href="https://www.tcl.fr" target="_blank" rel="noreferrer">
            Horaires sur tcl.fr
          </a>
        </p>
      )}
      {t.startGap > GAP_SAID && (
        <p className="status status--warn">Le trajet praticable commence à {Math.round(t.startGap)} m du point de départ demandé : le passage entre les deux n’est pas documenté comme praticable avec vos réglages.</p>
      )}
      {t.endGap > GAP_SAID && (
        <p className="status status--warn">Le trajet praticable s’arrête à {Math.round(t.endGap)} m de la destination demandée : le dernier passage n’est pas documenté comme praticable avec vos réglages.</p>
      )}
      {t.option.boardWarnings.map((w) => (
        <p key={w} className="status status--warn">
          {w}{' '}
          <a href="https://www.tcl.fr/se-deplacer/accessibilite" target="_blank" rel="noreferrer">
            État des ascenseurs sur tcl.fr
          </a>
        </p>
      ))}
    </div>
  );
}
