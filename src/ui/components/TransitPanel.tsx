import { fmtDuration } from '../../core/summary';
import type { TransitView } from '../../worker/messages';

/** Below this, the gap is the width of a street or a square, not a passage to check. */
const GAP_SAID = 25;

/** Accessible TCL trip: walk to the stop, ride (one change at most), walk to the destination. */
export function TransitPanel({ transit: t, title, intro }: { transit: TransitView; title: string; intro?: string }) {
  return (
    <div className="panel transit">
      <h3>{title}</h3>
      {intro && <p>{intro}</p>}
      <ol className="steps">
        <li>Marchez jusqu’à l’arrêt {t.option.legs[0]!.board.name}.</li>
        {t.option.legs.map((l, i) => (
          <li key={l.line + i}>
            {i > 0 && `Changez à ${l.board.name} : `}Prenez {l.mode === 'bus' ? 'le bus' : l.mode === 'tramway' ? 'le tramway' : l.mode === 'métro' ? 'le métro' : 'le funiculaire'} <strong>{l.line}</strong> jusqu’à <strong>{l.alight.name}</strong>, environ {fmtDuration(l.rideTime)} à bord.
          </li>
        ))}
        <li>Marchez jusqu’à destination.</li>
      </ol>
      <dl className="facts">
        <div>
          <dt>Durée totale estimée</dt>
          <dd>{fmtDuration(t.option.total)}</dd>
        </div>
        <div>
          <dt>Dont marche</dt>
          <dd>{fmtDuration(t.option.walkTime)}</dd>
        </div>
        <div>
          <dt>Attente moyenne</dt>
          <dd>{fmtDuration(t.option.legs.reduce((s, l) => s + l.waitTime, 0))}</dd>
        </div>
      </dl>
      <p className="hint">
        Les arrêts proposés sont déclarés accessibles par SYTRAL Mobilités{t.option.legs.some((l) => l.mode === 'métro' || l.mode === 'funiculaire') ? ', avec ascenseur pour le métro et le funiculaire' : ''}. Le temps à bord est une estimation, sans les horaires réels.
      </p>
      {t.startGap > GAP_SAID && (
        <p className="status status--warn">La marche praticable commence à {Math.round(t.startGap)} m du point de départ demandé : le passage entre les deux n’est pas documenté comme praticable avec vos réglages.</p>
      )}
      {t.endGap > GAP_SAID && (
        <p className="status status--warn">La marche praticable s’arrête à {Math.round(t.endGap)} m de la destination demandée : le dernier passage n’est pas documenté comme praticable avec vos réglages.</p>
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
