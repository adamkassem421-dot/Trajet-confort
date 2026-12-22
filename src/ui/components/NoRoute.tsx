import { TransitPanel } from './TransitPanel';
import { useStore, type Outcome } from '../store';
import { relaxLabels, todayNote, withToday, type TripRelax } from '../../core/profiles';

/** The trip a loosened limit was given for: it never carries over to another trip. */
export function tripKey(plan: { from?: { label: string } | null; to?: { label: string } | null }): string {
  return `${plan.from?.label ?? ''} → ${plan.to?.label ?? ''}`;
}

/** After a limit was loosened for this trip: say it, say the profile did not change, offer to put it back. */
export function RelaxedNote({ outcome }: { outcome: Outcome }) {
  const { context, setContext, notify } = useStore();
  const relax = outcome.context.relax;
  if (!relax) return null;
  const said = relaxLabels(relax).join(', ');
  function undo() {
    setContext({ ...context, relax: undefined });
    notify('Réglage remis comme avant. Nouveau calcul en cours.');
  }
  return (
    <div className="status status--note">
      <p>
        {outcome.answer.ok
          ? `Pour ce trajet seulement, vous acceptez ${said}. Votre profil n’a pas changé.`
          : `Même en acceptant ${said} pour ce trajet, aucun trajet à pied ne convient.`}
      </p>
      <button type="button" className="btn btn--quiet btn--small" onClick={undo}>
        Remettre le réglage d’avant
      </button>
    </div>
  );
}

/** No compatible walking route: say why, then offer accessible public transport or a looser setting. */
export function NoRoute({ outcome }: { outcome: Outcome }) {
  const { personal, context, setContext, notify } = useStore();
  const answer = outcome.answer;
  if (answer.ok) return null;
  const t = outcome.transit;
  // the limits in force for this trip, loosened ones included, so a second press goes one step further
  const c = withToday(outcome.profile, outcome.context).constraints;
  const trip = tripKey(outcome.plan);
  // a loosened limit is said by RelaxedNote; this line is for the other settings of the day
  const today = todayNote({ ...outcome.context, relax: undefined }, undefined, null);

  // for this trip only (Adam, review R-002): the profile and the permanent needs never change here
  function relax(kind: 'slope' | 'width' | 'stairs') {
    const r: TripRelax = { ...(context.relax && context.relax.trip === trip ? context.relax : {}), trip };
    if (kind === 'slope') r.maxSlope = Math.min(12, (c.maxSlope ?? 5) + 3);
    if (kind === 'width') r.minSidewalk = Math.max(0.9, (c.minSidewalk ?? 1.4) - 0.4);
    if (kind === 'stairs') r.stairs = true;
    setContext({ ...context, relax: r });
    notify(`Pour ce trajet seulement : ${relaxLabels(r).join(', ')}. Votre profil n’a pas changé. Nouveau calcul en cours.`);
  }

  return (
    <div>
      <p className="status status--warn">{answer.message}</p>
      {today && <p className="status status--note">{today}</p>}
      {answer.reason === 'no-route' && <RelaxedNote outcome={outcome} />}
      {answer.reason === 'no-route' && (
        <>
          {t ? (
            <TransitPanel transit={t} title="En transports en commun accessibles" />
          ) : (
            <p>Aucun arrêt TCL accessible n’est atteignable depuis ces deux points avec vos contraintes.</p>
          )}
          <div className="panel">
            <h3>Ou assouplir un réglage</h3>
            <p className="hint">Seulement si c’est possible pour vous. Le changement vaut pour ce trajet seulement : votre profil ne change pas.</p>
            <div className="route__actions">
              {c.maxSlope !== null && c.maxSlope < 12 && (
                <button type="button" className="btn btn--quiet btn--small" onClick={() => relax('slope')}>
                  Accepter des pentes jusqu’à <span className="nowrap">{Math.min(12, c.maxSlope + 3)} %</span>
                </button>
              )}
              {c.minSidewalk !== null && c.minSidewalk > 0.9 && (
                <button type="button" className="btn btn--quiet btn--small" onClick={() => relax('width')}>
                  Accepter des trottoirs de <span className="nowrap">{Math.max(0.9, c.minSidewalk - 0.4).toLocaleString('fr-FR')} m</span>
                </button>
              )}
              {c.stairs === 'forbid' && !personal.rolling && (
                <button type="button" className="btn btn--quiet btn--small" onClick={() => relax('stairs')}>
                  Accepter quelques marches si inévitables
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
