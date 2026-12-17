# Besoins × données × fonctions

Référence du lot 2 (itération 003, 17/12/2026). Une ligne par besoin. Un réglage sans effet
démontré par un test est noté **décoratif**. Les personas sont synthétiques : la colonne « Preuve
humaine » dit seulement ce qui a été observé avec de vraies personnes (rien à ce jour).

Couverture mesurée sur le réseau Lyon + Villeurbanne (1 367 km de cheminements, fichier du 17/12) :
pente mesurée Métropole 60,2 %, estimée IGN 38,7 %, inconnue 1,1 % ; largeur de trottoir 59,6 % ;
revêtement 61,4 % ; éclairage documenté OSM 76,1 %, déduit du type de rue 17,2 % ; hiérarchie des
voies 83,3 % ; itinéraires du schéma d'accessibilité 34,4 % ; escaliers vérifiés 0,9 %, supposés 3,7 %.
Toilettes : 304 (accès fauteuil connu pour 206, horaires pour 124). Fontaines : 126 (état de service
inconnu). Bancs : 9 672. Arrêts TCL : 2 443.

| Persona | Besoin | Réglage existant | Donnée nécessaire | Couverture | Moteur | Interface | Guidage | Limites | Vérification | Preuve humaine |
|---|---|---|---|---|---|---|---|---|---|---|
| WHEELCHAIR-MANUAL, -POWERED | Jamais de marches | « Je me déplace en fauteuil », escaliers « Impossible » | Escaliers Métropole + OSM | 0,9 % vérifiés, 3,7 % supposés | Interdit / forte pénalité si supposé | Points à vérifier « marches » | Étape « escalier » | Ressauts < 2 cm non connus | router.test « wheelchair never uses verified stairs » | Aucune |
| WHEELCHAIR-* | Pente limitée dans les deux sens | Pente max (5 % par défaut, réglable) | Pentes mesurées / modèle IGN | 60 % mesuré, 39 % estimé | Interdit au-delà, « à vérifier » si estimé proche | Pente la plus raide + source | Avertissement au tronçon | Fauteuil électrique : valeur à régler soi-même | router.test « slopes » | Aucune |
| WHEELCHAIR-*, STROLLER, LUGGAGE | Trottoir assez large | Largeur min (1,40 m) | Largeur Métropole | 59,6 % | Interdit si mesuré plus étroit, sinon « à vérifier » | Trottoir le plus étroit | – | Obstacles temporaires non connus | router.test width | Aucune |
| STROLLER, LUGGAGE | Pas de marches, sol régulier, sans être traité comme un fauteuil | Mode « Avec ma valise ou une poussette » (mobilité « en poussant », itér. 003) | Escaliers, revêtement | voir ci-dessus | Marches interdites, pavés pénalisés ×1,5, effort et pentes de piéton | Choix « En poussant » dans le mode | – | Seuils de pente propres aux poussettes : aucune référence publiée trouvée, réglable | router.test Lot 2 « stroller » | Aucune |
| INJURY, ELDERLY | Descente limitée (genoux) | « Limiter aussi les descentes » (itér. 003) | Pentes par sens | idem pentes | Interdit au-delà, estimé = « à vérifier » | Résumé « descente de X % au plus » | – | Aucune valeur médicale : choix de la personne | router.test Lot 2 « knees » | Aucune |
| ENDURANCE, ELDERLY | Moins d'effort, pauses | Effort (poids), bancs, « Je suis fatigué·e » | Dénivelé, bancs | bancs 9 672 points | Coût d'effort (Minetti), bancs attirent | Effort en « équivalent plat », bancs | – | Distance sans pause non réglable | effort.test, router.test | Aucune |
| (tous) | Toilettes sur le chemin | « Passer près de toilettes » | Toilettes, accès, horaires | 304 ; accès 68 %, horaires 41 % | Attire le trajet (accessibles si fauteuil, pas fermées à l'heure) | Détail : accessibles, ouvertes, horaires inconnus | – | Propreté, panne : inconnues | router.test RTE-001 | Aucune |
| OUTDOOR, ENDURANCE | Eau potable | « Passer près de fontaines » | Fontaines Eau du Grand Lyon | 126, état inconnu | Attire le trajet | « fonctionnement non garanti » | – | Coupures saisonnières inconnues | router.test RTE-001 | Aucune |
| NIGHT, PRIVACY | Rues éclairées la nuit | Sécurité (poids), « rues animées » | Éclairage OSM | 76 % documenté, 17 % déduit | Pénalité des rues non éclairées la nuit | Éclairage documenté / estimé | – | Pas de donnée SIGERLy ; pas une garantie de sécurité | trip.test night | Aucune |
| SENSORY, COGNITIVE | Calme, moins de trafic | Calme (poids) | Hiérarchie des voies | 83 % | Pénalité grands axes | « voies passantes » | – | Pas de mesure du bruit | router.test calm | Aucune |
| TOURIST | Patrimoine | Découverte (poids) | Lieux Apidae | 432 | Attire vers les lieux | Lieux sur le chemin | – | – | trip.test discovery | Aucune |
| OUTDOOR | Verdure, ombre | Verdure, environnement | Parcs, canopée | réseau entier | Pénalité sans ombre / attire parcs | % à l'ombre | – | Ombre réelle selon l'heure non calculée | trip.test | Aucune |
| HURRY | Arriver vite | Temps (poids), mode « Pressé » | – | – | Réduit les préférences | Durée | – | – | router.test | Aucune |
| BLIND, BLIND-CANE | Bandes podotactiles, feux sonores | **Aucun réglage, volontairement** | OSM `tactile_paving`, `traffic_signals:sound` | **Non mesurée** : Overpass refusé par le proxy le 17/12 ; à mesurer via l'action GitHub | – | – | Guidage vocal pas à pas, zone annoncée | Pas de préférence tant qu'aucun effet fiable n'est démontré | e2e GUIDE-001/002 | Aucune |
| LOW-VISION | Contraste, texte agrandi | Thème clair/sombre/auto | – | – | – | Atkinson Hyperlegible, thèmes | – | Zoom 200 % non testé cette itération | e2e axe | Aucune |
| DEAF | Pas d'information par le son seul | – (vibrations retirées au sprint 4) | – | – | – | Tout est écrit | Étapes écrites | Retrait des vibrations : à reproposer en option seulement si une source le justifie | – | Aucune |

## Réglages décoratifs ou partiels trouvés

- **Corrigés à l'itération 003** : toilettes et fontaines (sans effet avant), poussette traitée
  comme un fauteuil (toilettes accessibles exigées, effort de fauteuil).
- **Partiel** : « Préférer les rues mises en accessibilité » n'agit que si le critère accessibilité
  a un poids > 0 (vrai pour les modes fauteuil et marche lente).
- **À trancher par le groupe** : distance maximale sans pause (endurance), seuils de pente pour
  poussette, retour d'une vibration optionnelle pour les personnes sourdes ou malentendantes.

## Les cinq couches du profil (état réel)

1. **Identité** (`Identity`) : prénom, avatar, ville. Jamais lue par le calcul (test : « the name never matters »).
2. **Capacités et besoins** (`Personal`) : fauteuil, escaliers, montée, descente, largeur, pavés, bancs, allure. Toujours appliqués, quel que soit le mode (`stricter`).
3. **Préférences générales** (modes, poids 0 à 3, options « Voir plus »).
4. **Mode du trajet** : un mode choisi en un geste à chaque recherche.
5. **Situation du jour** (`TripContext`) : fatigué·e, besoin de pauses, rues animées ; jamais enregistrée.

L'accueil demande seulement les couches 2 (facultative) et 4 ; le reste se règle plus tard.
