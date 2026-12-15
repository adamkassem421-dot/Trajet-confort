import { useEffect, useState } from 'react';
import type { SourceStatus, StatusFile } from '../../core/network';
import { frTime } from '../../core/time';
import { useStore } from '../store';
import { MethodContent } from './MethodContent';

const STATUS_URL = `${import.meta.env.BASE_URL}data/lyon-villeurbanne/status.json`;
const REFRESH: Record<SourceStatus['refresh'], string> = { daily: 'Chaque nuit', weekly: 'Chaque semaine' };

/** « aujourd’hui à 04 h 35 », « hier à 04 h 35 », « le 12 décembre à 04 h 35 » (Paris time). */
export function whenText(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const day = (x: Date) => x.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' });
  const yesterday = new Date(now.getTime() - 86_400_000);
  const time = frTime(d).replace(':', ' h ');
  if (day(d) === day(now)) return `aujourd’hui à ${time}`;
  if (day(d) === day(yesterday)) return `hier à ${time}`;
  return `le ${d.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long', year: 'numeric' })} à ${time}`;
}

/** One sentence per source, from the pipeline's own record: never an invented date. */
export function statusSentence(s: SourceStatus, now = new Date()): string {
  if (s.state === 'never' || !s.lastAttempt) return 'Pas encore vérifiée par la mise à jour automatique.';
  if (s.state === 'failed')
    return `Dernière vérification ${whenText(s.lastAttempt, now)} : échec du téléchargement. Les données gardées sont celles du ${s.lastSuccess ? whenText(s.lastSuccess, now).replace(/^le /, '') : 'premier chargement'}.`;
  const checked = `Vérifiée ${whenText(s.lastAttempt, now)}.`;
  if (!s.lastChange || s.lastChange === s.lastAttempt) return `${checked} ${s.lastChange ? 'Données mises à jour.' : ''}`.trim();
  return `${checked} Aucune modification depuis ${whenText(s.lastChange, now).replace(/ à .*/, '')}.`;
}

export function SourcesPage() {
  const { network } = useStore();
  const [status, setStatus] = useState<StatusFile | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    // never a cached copy: this page says how fresh the data is
    fetch(STATUS_URL, { cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<StatusFile>) : Promise.reject(new Error(String(r.status)))))
      .then(setStatus)
      .catch(() => setFailed(true));
  }, []);

  return (
    <div className="page page--wide">
      <h1>Sources et données</h1>
      <p className="lead">
        Toutes les données viennent de services publics ou ouverts. La mise à jour automatique les vérifie chaque nuit (chantiers, arrêts) ou chaque semaine (le reste) et garde la dernière version valide si un téléchargement échoue.
      </p>
      {network && (
        <p>
          Zone couverte : {network.area.label}. Réseau piéton : {network.edges.toLocaleString('fr-FR')} tronçons.
        </p>
      )}
      {failed && <p className="status status--warn">L’état des sources n’a pas pu être chargé. Vérifiez votre connexion puis rechargez la page.</p>}
      {!status && !failed && <p className="hint">Chargement de l’état des sources…</p>}
      {status && (
        <ul className="source-list">
          {status.sources.map((s) => (
            <li key={s.id} className="source" data-state={s.state}>
              <div className="source__head">
                <h2 className="source__title">
                  <a href={s.url} target="_blank" rel="noreferrer">
                    {s.label}
                  </a>
                </h2>
                <span className={`tag ${s.state === 'ok' ? 'tag--ok' : s.state === 'failed' ? 'tag--verify' : 'tag--unknown'}`}>{s.state === 'ok' ? 'À jour' : s.state === 'failed' ? 'Échec' : 'Jamais vérifiée'}</span>
              </div>
              <p className="source__status">{statusSentence(s)}</p>
              <dl className="source__facts">
                <div>
                  <dt>Producteur</dt>
                  <dd>{s.producer}</dd>
                </div>
                <div>
                  <dt>Sert à</dt>
                  <dd>{s.purpose}</dd>
                </div>
                <div>
                  <dt>Licence</dt>
                  <dd>{s.licence}</dd>
                </div>
                <div>
                  <dt>Vérification</dt>
                  <dd>{REFRESH[s.refresh]}</dd>
                </div>
                {s.count !== null && (
                  <div>
                    <dt>Éléments</dt>
                    <dd>{s.count.toLocaleString('fr-FR')}</dd>
                  </div>
                )}
              </dl>
            </li>
          ))}
        </ul>
      )}
      <p className="hint">
        Autres services : recherche d’adresses de l’IGN (Géoplateforme), météo Open-Meteo (CC BY 4.0), fonds de carte OpenFreeMap avec les données © contributeurs OpenStreetMap (ODbL) et orthophotographies de l’IGN.
      </p>

      <h2>Limites des données</h2>
      <ul>
        <li>Transports en commun : les arrêts accessibles sont connus, pas les horaires réels. Les horaires théoriques TCL (GTFS) demandent un compte sur data.grandlyon.com ; les temps à bord sont donc estimés.</li>
        <li>Pannes d’ascenseurs : pas encore en temps réel. Consultez tcl.fr avant de partir.</li>
        <li>Bruit routier et qualité de l’air : pas de données ouvertes utilisables pour l’instant. « Rues moins passantes » s’appuie sur le type de voie.</li>
        <li>Éclairage : OpenStreetMap couvre une grande partie des rues, mais pas toutes ; le reste est estimé ou inconnu, et toujours signalé comme tel.</li>
      </ul>

      <details className="method-box">
        <summary>Méthode de calcul détaillée</summary>
        <MethodContent />
      </details>
    </div>
  );
}
