import { DEFAULT_DETOUR, LEGAL_MAX_SLOPE, LEGAL_MIN_SIDEWALK } from '../../core/profiles';
import { MAX_OVERLAP } from '../../core/router';
import { ESTIMATE_MIN_LENGTH, ESTIMATE_MIN_RISE, RULESET_VERSION, SCORE_COVERAGE_THRESHOLD } from '../../core/summary';
import { TRANSFER_RADIUS } from '../../core/transit';
import { LONG_WALK_SECONDS, TRANSIT_SAVING_SECONDS } from '../../core/trip';
import { useStore } from '../store';

// figures below are read from the calculation itself, so this page cannot drift from it
const pct = (ratio: number) => `${Math.round(ratio * 100)} %`;
const minutes = (s: number) => `${Math.round(s / 60)} minutes`;

const fmt = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

export function MethodPage() {
  const { network } = useStore();
  return (
    <div className="page">
      <h1>Méthode et sources</h1>
      <p className="lead">
        Chaque trajet est calculé sur votre appareil, à partir de données publiques. Voici comment, avec les formules et leurs limites. Règles de calcul : version {RULESET_VERSION}.
      </p>

      <h2>1. Vos limites passent avant tout</h2>
      <p>
        Un passage incompatible avec une limite de votre profil (escalier connu, pente mesurée trop forte, trottoir trop étroit) est exclu. Quand la donnée manque ou n’est qu’estimée, le passage reste possible mais fortement pénalisé et marqué « à vérifier » à l’endroit exact.
      </p>
      <ul>
        <li>Pente : {LEGAL_MAX_SLOPE} % par défaut pour les profils fauteuil et mobilité réduite (arrêté du 15 janvier 2007, voirie accessible). Une pente estimée qui dépasse la limite de 2 points au plus est « à vérifier », au-delà elle est exclue.</li>
        <li>Trottoir : {LEGAL_MIN_SIDEWALK.toLocaleString('fr-FR')} m libres par défaut (même arrêté), d’après la largeur du trottoir le plus large de la rue.</li>
        <li>Marches : un escalier relevé par la Métropole est connu ; un passage traversé par au moins 2 lignes de marches du plan de corps de rue est « marches possibles ».</li>
      </ul>

      <h2>2. L’effort : de la science, pas une moyenne</h2>
      <p>Le coût d’énergie de la marche selon la pente i (en fraction) suit Minetti et al. (2002, Journal of Applied Physiology) :</p>
      <p className="formula">C(i) = 280,5 i⁵ − 58,7 i⁴ − 76,8 i³ + 51,9 i² + 19,6 i + 2,5 (J/kg/m)</p>
      <p>
        L’effort d’un trajet est la somme, tronçon par tronçon, de C(i)/C(0) × longueur : il s’exprime en « mètres équivalent plat ». Les pentes sont lissées sur 10 m au moins pour l’effort et sur 20 m pour la pente maximale, pour qu’un court passage raide ne disparaisse pas dans une moyenne et qu’une erreur d’altitude ne crée pas de fausse pente. Une pente de plus de 35 % hors escalier est traitée comme une erreur de mesure.
      </p>
      <p>En fauteuil ou en poussette, on utilise la force à fournir sur une pente :</p>
      <p className="formula">F = m g (sin θ + Crr cos θ)</p>
      <p>
        avec un coefficient de roulement Crr de 0,012 sur sol lisse, 0,02 sur sol moyen ou inconnu et 0,04 sur pavés. En descente, retenir le fauteuil compte pour moitié de la force de pente.
      </p>
      <p>
        Le temps de marche suit la fonction de Tobler (1993) : v = 6 e<sup>−3,5 |pente + 0,05|</sup> km/h, ramenée à votre vitesse sur le plat. La vitesse est réduite de 15 % quand vous indiquez une fatigue plus forte que d’habitude.
      </p>

      <h2>3. Le confort, selon ce qui compte pour vous</h2>
      <ul>
        <li>Sécurité de jour : on évite les grands axes (voies principales de la Métropole ou vitesse autorisée de 50 km/h et plus), d’autant plus qu’ils sont rapides.</li>
        <li>Sécurité de nuit : l’éclairage n’est pas publié en données ouvertes. Il est estimé d’après le type de voie (rue, chemin, escalier, parc) et toujours présenté comme une estimation.</li>
        <li>Ombre : part du tronçon couverte par les arbres de la rue (strate arborée), côté trottoir le plus ombragé ; elle compte davantage quand la température ressentie dépasse 25 °C.</li>
        <li>Chaleur : les îlots de chaleur urbains sont évités par temps chaud.</li>
        <li>Pluie : pavés et escaliers sont pénalisés quand il pleut à l’heure du trajet (prévisions Open-Meteo, jusqu’à 15 jours).</li>
        <li>Pauses : les bancs à moins de 20 m du chemin sont favorisés si vous en avez besoin.</li>
        <li>Toilettes et fontaines s’affichent sur la carte ; elles n’influencent pas encore le calcul.</li>
      </ul>
      <p>
        Le détour reste limité : au plus {pct(DEFAULT_DETOUR.maxRatio - 1)} de temps en plus que le trajet le plus rapide qui respecte vos limites, et jamais plus de {DEFAULT_DETOUR.maxExtraMinutes} minutes (réglable dans votre profil). Trois trajets au plus sont proposés, à condition qu’ils partagent moins de {pct(MAX_OVERLAP)} de leur longueur.
      </p>
      <p>
        Chaque critère est noté de 0 à 100 avec la part du trajet où la donnée existe. Le score global n’est affiché que si au moins {pct(SCORE_COVERAGE_THRESHOLD)} des données pondérées sont connues ; sinon seuls les critères sont montrés.
      </p>
      <p>
        La pente la plus raide affichée ne retient une pente estimée que sur au moins {ESTIMATE_MIN_LENGTH} m et {ESTIMATE_MIN_RISE.toLocaleString('fr-FR')} m de dénivelé : en dessous, l’écart est de l’ordre de l’erreur du modèle d’altitude. Ces passages comptent quand même dans le calcul.
      </p>

      <h2>4. Transports en commun</h2>
      <p>
        Quand aucun trajet à pied ne convient, ou quand la marche dépasse {minutes(LONG_WALK_SECONDS)} et que les TCL font gagner au moins {minutes(TRANSIT_SAVING_SECONDS)}, le site propose un trajet entre arrêts déclarés accessibles (et équipés d’un ascenseur pour le métro et le funiculaire), avec au plus une correspondance entre arrêts de même nom distants de moins de {TRANSFER_RADIUS} m. Le temps à bord est estimé sans les horaires réels. L’état des ascenseurs en temps réel est sur{' '}
        <a href="https://www.tcl.fr/se-deplacer/accessibilite" target="_blank" rel="noreferrer">
          tcl.fr
        </a>
        .
      </p>

      <h2>5. Les données</h2>
      {network ? (
        <>
          <p>
            Zone : {network.area.label}. Réseau piéton construit le {fmt(network.builtAt)} ({network.edges.toLocaleString('fr-FR')} tronçons), chantiers mis à jour le {fmt(network.worksBuiltAt)}.
          </p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Sources de données">
            <table>
              <caption className="visually-hidden">Sources de données utilisées</caption>
              <thead>
                <tr>
                  <th scope="col">Donnée</th>
                  <th scope="col">Producteur</th>
                  <th scope="col">Licence</th>
                  <th scope="col">Téléchargée le</th>
                </tr>
              </thead>
              <tbody>
                {network.sources.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <a href={s.url} target="_blank" rel="noreferrer">
                        {s.label}
                      </a>
                    </td>
                    <td>{s.producer}</td>
                    <td>{s.licence}</td>
                    <td>{fmt(s.fetchedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <p>Chargement de la liste des sources…</p>
      )}
      <p>
        Autres services : recherche d’adresses de l’IGN (Géoplateforme), météo Open-Meteo (CC BY 4.0), fond de carte OpenFreeMap avec les données © les contributeurs d’OpenStreetMap (ODbL). Les bancs proviennent d’une base sous licence ODbL.
      </p>

      <h2>6. Limites connues</h2>
      <ul>
        <li>Les altitudes IGN sont précises à environ 1,5 m : les pentes courtes sont estimées, sauf là où la Métropole a mesuré la pente maximale de la rue.</li>
        <li>La largeur de trottoir est celle de la base de voirie, sans les obstacles (terrasses, poteaux, voitures).</li>
        <li>Ascenseurs, escalators et passages couverts (galeries, centres commerciaux) ne sont pas encore dans le réseau.</li>
        <li>Zone couverte : Lyon et Villeurbanne. Le reste de la Métropole suivra.</li>
      </ul>

      <h2>Accessibilité du site</h2>
      <p>
        Ce site vise la conformité au RGAA 4.1 (WCAG 2.2 niveau AA). Il n’a pas encore fait l’objet d’un audit externe : il est donc considéré comme non conforme tant que cet audit n’est pas réalisé. Tout ce que montre la carte est aussi donné en texte. Un défaut d’accessibilité ? Signalez-le sur{' '}
        <a href="https://github.com/adamkassem421-dot/trajet-confort/issues" target="_blank" rel="noreferrer">
          la page du projet
        </a>
        .
      </p>
      <h2>Code source</h2>
      <p>Le code est ouvert, sous licence MIT. Aucune mesure d’audience, aucun cookie, aucun traceur.</p>
    </div>
  );
}
