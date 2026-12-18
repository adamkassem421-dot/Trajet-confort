import { TransitPanel } from './TransitPanel';
import { useStore, type Outcome } from '../store';
import { todayNote } from '../../core/profiles';

/** What the last « assouplir » press changed, kept for this tab so it can be said and undone. */
const RELAXED_KEY = 'ttc:lastRelax';
interface Relaxed {
  said: string;
  trip: string;
  before: { profile: unknown; personal: unknown };
}
function readRelaxed(): Relaxed | null {
  try {
    return JSON.parse(sessionStorage.getItem(RELAXED_KEY) ?? 'null') as Relaxed | null;
  } catch {
    return null;
  }
}

function tripKey(outcome: Outcome): string {
  return `${outcome.plan.from?.label ?? ''} → ${outcome.plan.to?.label ?? ''}`;
}

/** After a relax press on this trip: say what changed for the next trips too, and offer to put it back. */
export function RelaxedNote({ outcome }: { outcome: Outcome }) {
  const { saveProfile, setPersonal, notify } = useStore();
  const saved = readRelaxed();
  if (!saved || saved.trip !== tripKey(outcome)) return null;
  const relaxed = saved;
  function undo() {
    const before = relaxed.before as { profile: Parameters<typeof saveProfile>[0]; personal: Parameters<typeof setPersonal>[0] };
    sessionStorage.removeItem(RELAXED_KEY);
    saveProfile(before.profile);
    setPersonal(before.personal);
    notify('Réglage remis comme avant. Nouveau calcul en cours.');
  }
  return (
    <div className="status status--note">
      <p>
        {outcome.answer.ok
          ? `Trajets calculés en acceptant « ${relaxed.said} ». Ce réglage vaut aussi pour vos prochains trajets.`
          : `Même après « ${relaxed.said} », aucun trajet à pied ne convient.`}
      </p>
      <button type="button" className="btn btn--quiet btn--small" onClick={undo}>
        Remettre le réglage d’avant
      </button>
    </div>
  );
}

/** No compatible walking route: say why, then offer accessible public transport or a looser setting. */
export function NoRoute({ outcome }: { outcome: Outcome }) {
  const { profiles, saveProfile, activeProfile, personal, setPersonal, notify } = useStore();
  const answer = outcome.answer;
  if (answer.ok) return null;
  const t = outcome.transit;
  const c = outcome.profile.constraints;
  const trip = tripKey(outcome);
  const today = todayNote(outcome.context, undefined, null);

  // the stricter of the mode and the person's permanent needs applies, so both are loosened to the
  // proposed value: pressing the button is the person's consent for this one setting
  function relax(kind: 'slope' | 'width' | 'stairs', said: string) {
    const p = structuredClone(profiles.find((x) => x.id === activeProfile.id) ?? activeProfile);
    const need = structuredClone(personal);
    sessionStorage.setItem(RELAXED_KEY, JSON.stringify({ said, trip, before: { profile: structuredClone(p), personal: structuredClone(personal) } } satisfies Relaxed));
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
    notify(`Réglage changé pour vos prochains trajets aussi : ${said}. Nouveau calcul en cours.`);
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
            <p className="hint">Seulement si c’est possible pour vous. Le changement vaut aussi pour vos prochains trajets ; vous pourrez le remettre ici ou dans Mon espace.</p>
            <div className="route__actions">
              {c.maxSlope !== null && c.maxSlope < 12 && (
                <button type="button" className="btn btn--quiet btn--small" onClick={() => relax('slope', `pentes jusqu’à ${Math.min(12, (c.maxSlope ?? 5) + 3)} %`)}>
                  Accepter des pentes jusqu’à {Math.min(12, c.maxSlope + 3)} %
                </button>
              )}
              {c.minSidewalk !== null && c.minSidewalk > 0.9 && (
                <button type="button" className="btn btn--quiet btn--small" onClick={() => relax('width', `trottoirs de ${Math.max(0.9, (c.minSidewalk ?? 1.4) - 0.4).toLocaleString('fr-FR')} m`)}>
                  Accepter des trottoirs de {Math.max(0.9, c.minSidewalk - 0.4).toLocaleString('fr-FR')} m
                </button>
              )}
              {c.stairs === 'forbid' && !personal.rolling && (
                <button type="button" className="btn btn--quiet btn--small" onClick={() => relax('stairs', 'quelques marches si inévitables')}>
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
