import type { RouteSummary } from '../../core/summary';
import { dataMix, fmtDist, fmtDuration, fmtPct } from '../../core/summary';
import { Relief } from '../components/Relief';
import { Score } from '../components/Results';
import { useStore } from '../store';
import { todayLabels } from '../../core/profiles';

const ROWS: { label: string; value: (r: RouteSummary) => string }[] = [
  { label: 'Durée', value: (r) => fmtDuration(r.duration) },
  { label: 'Distance', value: (r) => fmtDist(r.length) },
  { label: 'Montée', value: (r) => `${Math.round(r.climb)} m` },
  { label: 'Effort (équivalent plat)', value: (r) => fmtDist(r.effort) },
  { label: 'Pente la plus raide', value: (r) => (r.steepestUp ? `${fmtPct(r.steepestUp.grade)} (${r.steepestUp.source === 'measured' ? 'mesurée' : 'estimée'})` : 'inconnue') },
  { label: 'Escaliers connus', value: (r) => String(r.stairsVerified) },
  { label: 'Marches possibles', value: (r) => String(r.stairsSuspected) },
  { label: 'Trottoir le plus étroit', value: (r) => (r.narrowestSidewalk !== null ? `${r.narrowestSidewalk.toLocaleString('fr-FR')} m` : 'inconnu') },
  { label: 'Pavés ou sol irrégulier', value: (r) => fmtDist(r.roughLength) },
  { label: 'À l’ombre des arbres', value: (r) => `${r.shadePercent} %` },
  { label: 'Le long de grands axes', value: (r) => fmtDist(r.busyRoadLength) },
  { label: 'Probablement peu éclairé', value: (r) => fmtDist(r.unlitLength) },
  { label: 'Bancs à moins de 20 m', value: (r) => String(r.benches) },
  { label: 'Score de confort', value: (r) => (r.globalScore !== null ? `${r.globalScore}/100` : 'non calculé') },
];

export function WhyPage({ index }: { index: number }) {
  const { outcome } = useStore();
  const answer = outcome?.answer;
  if (!outcome || !answer?.ok || !answer.routes[index]) {
    return (
      <div className="page">
        <h1>Pourquoi ce trajet</h1>
        <p>
          Aucun trajet n’est calculé pour l’instant. <a href="#/">Chercher un trajet</a>
        </p>
      </div>
    );
  }
  const route = answer.routes[index];
  const reasons = answer.reasons[index] ?? [];
  return (
    <div className="page">
      <p>
        <a href="#/">Revenir aux trajets</a>
      </p>
      <h1>Pourquoi « {route.title.toLowerCase()} »</h1>
      <p className="lead">
        {outcome.plan.from?.label} → {outcome.plan.to?.label}, mode {outcome.mode.label}{todayLabels(outcome.context).length ? `, pour ce trajet seulement : ${todayLabels(outcome.context).join(', ')}` : ''}, {outcome.light.planned === 'day' ? 'de jour' : outcome.light.planned === 'twilight' ? 'au crépuscule' : 'de nuit'}.
      </p>

      <h2>En bref</h2>
      {reasons.length ? (
        <ul>
          {reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      ) : (
        <p>C’est aussi le trajet le plus rapide : aucun détour n’apportait assez de confort pour votre profil.</p>
      )}
      <p className="hint">
        Les détours sont limités à {Math.round((outcome.profile.detour.maxRatio - 1) * 100)} % du temps du trajet le plus rapide qui respecte vos contraintes, et à {outcome.profile.detour.maxExtraMinutes} min de plus au maximum.
      </p>

      <h2>Le relief</h2>
      <Relief points={route.relief} climb={route.climb} descent={route.descent} />

      <h2>Les critères</h2>
      <Score route={route} />
      <ul>
        {route.criteria.map((c) => (
          <li key={c.key}>
            <strong>{c.label}</strong> : {c.note} {c.documented < 1 && <span className="hint">(données : {dataMix(c.documented, c.estimated)})</span>}
          </li>
        ))}
      </ul>

      {route.warnings.length > 0 && (
        <>
          <h2>À vérifier sur place</h2>
          <ul className="warnings">
            {route.warnings.map((w) => (
              <li key={w.text}>{w.text}</li>
            ))}
          </ul>
        </>
      )}

      {route.works.length > 0 && (
        <>
          <h2>Chantiers sur le trajet</h2>
          <ul>
            {route.works.map((w) => (
              <li key={w.name}>
                {w.name} ({w.type})
              </li>
            ))}
          </ul>
        </>
      )}

      {answer.routes.length > 1 && (
        <>
          <h2>Comparer les trajets</h2>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Comparaison des trajets">
            <table>
              <caption className="visually-hidden">Comparaison des {answer.routes.length} trajets proposés</caption>
              <thead>
                <tr>
                  <th scope="col">Critère</th>
                  {answer.routes.map((r, i) => (
                    <th scope="col" key={r.id} aria-current={i === index ? 'true' : undefined}>
                      {r.title}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ROWS.map((row) => (
                  <tr key={row.label}>
                    <th scope="row">{row.label}</th>
                    {answer.routes.map((r) => (
                      <td key={r.id}>{row.value(r)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <p>
        <a href="#/sources">Comment ces chiffres sont calculés</a>
      </p>
    </div>
  );
}
