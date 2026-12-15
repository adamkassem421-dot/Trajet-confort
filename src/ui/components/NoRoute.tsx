import { TransitPanel } from './TransitPanel';
import { useStore, type Outcome } from '../store';

/** No compatible walking route: say why, then offer accessible public transport or a looser setting. */
export function NoRoute({ outcome }: { outcome: Outcome }) {
  const { profiles, saveProfile, activeProfile, notify } = useStore();
  const answer = outcome.answer;
  if (answer.ok) return null;
  const t = outcome.transit;
  const c = outcome.profile.constraints;

  function relax(kind: 'slope' | 'width' | 'stairs') {
    const p = structuredClone(profiles.find((x) => x.id === activeProfile.id) ?? activeProfile);
    if (kind === 'slope') p.constraints.maxSlope = Math.min(12, (p.constraints.maxSlope ?? 5) + 3);
    if (kind === 'width') p.constraints.minSidewalk = Math.max(0.9, (p.constraints.minSidewalk ?? 1.4) - 0.4);
    if (kind === 'stairs') p.constraints.stairs = 'avoid';
    saveProfile(p);
    notify('Réglage assoupli dans votre profil. Nouveau calcul en cours.');
  }

  return (
    <div>
      <p className="status status--warn">{answer.message}</p>
      {answer.reason === 'no-route' && (
        <>
          {t ? (
            <TransitPanel transit={t} title="En transports en commun accessibles" />
          ) : (
            <p>Aucun arrêt TCL accessible n’est atteignable depuis ces deux points avec vos contraintes.</p>
          )}
          <div className="panel">
            <h3>Ou assouplir un réglage</h3>
            <p className="hint">Seulement si c’est possible pour vous. Le réglage reste modifiable dans votre profil.</p>
            <div className="route__actions">
              {c.maxSlope !== null && c.maxSlope < 12 && (
                <button type="button" className="btn btn--quiet btn--small" onClick={() => relax('slope')}>
                  Accepter des pentes jusqu’à {Math.min(12, c.maxSlope + 3)} %
                </button>
              )}
              {c.minSidewalk !== null && c.minSidewalk > 0.9 && (
                <button type="button" className="btn btn--quiet btn--small" onClick={() => relax('width')}>
                  Accepter des trottoirs de {Math.max(0.9, c.minSidewalk - 0.4).toLocaleString('fr-FR')} m
                </button>
              )}
              {c.stairs === 'forbid' && (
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
