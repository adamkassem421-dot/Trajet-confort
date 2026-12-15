import { TransitPanel } from './TransitPanel';
import { useStore, type Outcome } from '../store';

/** No compatible walking route: say why, then offer accessible public transport or a looser setting. */
export function NoRoute({ outcome }: { outcome: Outcome }) {
  const { profiles, saveProfile, activeProfile, personal, setPersonal, notify } = useStore();
  const answer = outcome.answer;
  if (answer.ok) return null;
  const t = outcome.transit;
  const c = outcome.profile.constraints;

  // the stricter of the mode and the person's permanent needs applies, so both are loosened to the
  // proposed value: pressing the button is the person's consent for this one setting
  function relax(kind: 'slope' | 'width' | 'stairs') {
    const p = structuredClone(profiles.find((x) => x.id === activeProfile.id) ?? activeProfile);
    const need = structuredClone(personal);
    if (kind === 'slope') {
      const v = Math.min(12, (c.maxSlope ?? 5) + 3);
      if (p.constraints.maxSlope !== null) p.constraints.maxSlope = Math.max(p.constraints.maxSlope, v);
      if (need.constraints.maxSlope !== null || need.rolling) need.constraints.maxSlope = v;
    }
    if (kind === 'width') {
      const v = Math.max(0.9, (c.minSidewalk ?? 1.4) - 0.4);
      if (p.constraints.minSidewalk !== null) p.constraints.minSidewalk = Math.min(p.constraints.minSidewalk, v);
      if (need.constraints.minSidewalk !== null || need.rolling) need.constraints.minSidewalk = v;
    }
    if (kind === 'stairs') {
      if (p.constraints.stairs === 'forbid') p.constraints.stairs = 'avoid';
      if (need.constraints.stairs === 'forbid') need.constraints.stairs = 'avoid';
    }
    saveProfile(p);
    if (JSON.stringify(need) !== JSON.stringify(personal)) setPersonal(need);
    notify('Réglage assoupli. Il reste modifiable dans Mon espace. Nouveau calcul en cours.');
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
