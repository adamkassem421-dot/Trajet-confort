import { fmtDuration } from '../../core/summary';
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
    notify('Réglage assoupli dans votre profil. Relancez la recherche.');
  }

  return (
    <div>
      <p className="status status--warn">{answer.message}</p>
      {answer.reason === 'no-route' && (
        <>
          {t ? (
            <div className="panel">
              <h3>En transports en commun accessibles</h3>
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
              {t.option.boardWarnings.map((w) => (
                <p key={w} className="status status--warn">
                  {w}{' '}
                  <a href="https://www.tcl.fr/se-deplacer/accessibilite" target="_blank" rel="noreferrer">
                    État des ascenseurs sur tcl.fr
                  </a>
                </p>
              ))}
            </div>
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
