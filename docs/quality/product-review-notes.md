# Notes de revue produit (§103, §107–111)

Une seule note versionnée pour les revues d'Adam. Méthode :
[`methode-revue-adam.md`](methode-revue-adam.md). On renvoie aux problèmes, itérations
et lignes de sprint au lieu de les recopier. Rien de privé ici : pas de conversation
brute, pas de santé, pas de trajet personnel, pas d'adresse.

États d'une revue : `prête pour la revue d'Adam` → `en attente de retour` →
`décisions confirmées` → `clôturée par l'équipe`. Le silence ne vaut jamais accord.
`scripts/ttc/status.mjs` lit la section « Revue en cours » (lignes `État :` et
`Question ouverte :`) pour qu'une nouvelle session reprenne au bon endroit.

## Revue en cours
- Revue : R-004, accueil guidé + ronde d'agents (Partie XXIII), demandée le 2026-12-24
- Version : branche `ttc-accueil-guide`, PR 16, non fusionnée
- Cycles : 3 sur 3 (iteration-010 close le 2026-12-24 : 15 lancements d'agents, 1 330 145 jetons mesurés)
- État : ronde terminée, rapport consolidé envoyé ; entretien Grill Me en cours
- Réponses du 24/12 (1er tour) : 5 % gardé (C-018) ; trajets moins fatigants par la chaleur (C-019) ; nuit = rues fréquentées à cette heure, passages évités, indices visibles et signalements seulement (C-020). Appliqué dans iteration-011, vérifié par deux agents.
- Question ouverte : règle d'hiver (Q-010), nouvelles idées (Q-009), escaliers contre préférence d'ombre (RTE-015), proposition de planification
- Prédictions (écrites le 2026-12-24 avant la ronde, non montrées aux agents) :
  1. Adam trouvera l'ouverture de 2,7 s bien, mais voudra que « Bon retour » mène à quelque
     chose d'utile (dernier trajet, lieux enregistrés) plutôt qu'à l'accueil seul.
  2. Adam demandera pourquoi « rues ensoleillées » et « passer par l'intérieur » ne sont pas
     faits, et voudra un plan pour les données qui manquent.
  3. Adam voudra voir le travail des agents (captures, preuves), pas seulement un résumé.

## Leçons
| Date | Prédiction ratée | Ce que la méthode a manqué | Question à ajouter | Principe retenu | S'applique ailleurs ? |
|---|---|---|---|---|---|
| 2026-12-24 | « moins de questions » (R-003, n° 3) | On a jugé la quantité, pas le moment ni le rythme | « À quel moment de ton parcours ce réglage devrait-il arriver ? » | Demander tôt, une chose à la fois, montrer ce qu'on en déduit et laisser corriger | Oui : tout formulaire long (profil, signalement, avis) |

## Revues closes
### R-003 (close le 2026-12-24 : publiée le 23/12, retours reçus le 24/12)
- Revue : R-003, retours d'Adam sur le site publié (main 1aa6804), reçus le 2026-12-22 à 23 h 20
- Version : branche `ttc-revue-adam-2212`, non fusionnée
- Cycles : 1 (batch alors plafonné à 5, aujourd'hui 3) (iteration-009 terminée)
- État : close
- Question ouverte : pente par défaut en fauteuil à la première visite, 5 % (norme, appliquée) ou 8 % (exemple donné par Adam) ? Et relecture des captures avant toute publication.
- Décision d'Adam (carte, 2026-12-22, 23 h 31) : direction « Plan de ville (bleu) », option recommandée → DES-008, DES-009. Captures des 3 pistes dans `ttc/revue/R-003/pistes/`.
- Points d'Adam → fiches : DES-008 identité, UX-015 accueil, UX-016 un seul trajet,
  UX-017 détails, DES-009 couleurs de tracé, UX-018 thème, UX-019 paramètres/profil,
  PERS-006 première visite, RTE-006 métro C, UX-020 « marchez », UX-021 TCL sur la carte ;
  constat de Claude : DES-010 crédits de carte. Il garde « Signaler » (à améliorer) et
  « Sources » (bien pour l'instant), la météo et l'info de nuit.
- Consigne permanente d'Adam (22/12) : utiliser à chaque itération les skills de design de
  sa liste et dire dans chaque rapport lesquels ont servi et ce qu'ils ont changé.
- Excel : moins dense ; user stories écrites avec empathie, puis la formule qui y répond ;
  montrer ce qu'on a demandé aux gens (sans jamais inventer de réponses).
- Prédictions (écrites le 2026-12-22 avant la refonte, non montrées aux relecteurs) :
  1. Avec un seul trajet affiché, Adam demandera rapidement comment voir l'autre option
     (moins de marches ou plus court) : le lien « autres trajets » devra se voir.
  2. Adam choisira la piste bleue mais demandera un logo plus personnel.
  3. Sur la première visite, Adam voudra encore moins de questions que quatre.

- Retour d'Adam (24/12, 1 h 34) : « déjà beaucoup mieux » ; les réglages arrivent trop tard,
  il veut une ouverture plus longue qui salue (« Bon retour » ou compte / invité), puis une
  question par écran avec des déductions, la saison supposée et modifiable dans un coin.
- Comparaison prédictions / retour :
  1. « autres trajets » : non évoqué (ni confirmé ni infirmé).
  2. logo plus personnel : non évoqué.
  3. « encore moins de questions » : **faux**. Il veut un parcours guidé plus tôt et plus
     complet, une question à la fois. Ce qui gênait n'était pas le nombre de questions mais le
     moment (après la recherche) et la densité par écran.

### R-002 (close le 2026-12-22 : publiée le 18/12, retours reçus le 22/12)
- Revue : R-002, lot « première visite → profil → Saint-Jean → Fourvière » (5 cycles au plus)
- Version : branche `ttc-lot-fourviere` (PR 12, sur `ttc-recuperation-prompt-maitre`), non fusionnée ; pas d'aperçu en ligne, captures réelles 390 px dans le dossier du projet `ttc/revue/R-002/`
- Cycles : 5 sur 5 (iteration-004 : relecteur neuf + persona fauteuil ; corrections ; iteration-005 : vérificateur indépendant, 5 corrections vérifiées ; iteration-006 : retour d'Adam appliqué, UX-014 ; iteration-007 : réglage assoupli pour ce trajet seulement, PERS-005)
- État : clôturée par l'équipe
- Retours sur le site publié : reçus le 2026-12-22, ouverts comme revue R-003
- Prédictions (écrites le 2026-12-18 avant le premier cycle, non montrées aux relecteurs) :
  1. Sur téléphone, Adam ne saura pas situer sur la carte où commence la montée
     difficile, même si le résumé donne la pente.
  2. Adam ne trouvera pas tout de suite comment dire « je suis fatigué aujourd'hui »
     sans changer son profil permanent, ou ne saura pas si ce réglage vaut demain.
  3. En fauteuil, Adam butera sur le point d'arrivée déplacé (« à N m du point
     demandé ») et demandera ce qui se passe sur ces derniers mètres.

- Première réaction d'Adam (2026-12-18, 10 h 23, sur les captures, non guidée) : trop de
  texte avec « plus fatigué » ; il veut la réponse tout de suite, sans défiler, et un bouton
  « Expliquer plus ». → UX-014, corrigé en iteration-006 (à revérifier).
- Comparaison : prédiction 2 non confirmée telle quelle (il a trouvé le réglage et compris
  sa portée ; sa gêne porte sur la quantité de texte). Prédictions 1 et 3 sans réponse pour
  l'instant.

- Décision d'Adam (carte, 2026-12-18) : un réglage assoupli vaut pour ce trajet seulement
  (option recommandée) → PERS-005.
- Consigne d'Adam (2026-12-18) : les lignes de l'Excel décrivent des règles valables pour
  tout le site et tous les trajets ; Fourvière n'est qu'un exemple testé.

- Adam (2026-12-18, 13 h 51) : « Vérifier puis publier » ; confirme toutes les demandes
  écrites dans l'Excel (dont UX-012 et UX-013) ; ses retours sur le site publié serviront
  aux prochains cycles.

### R-001 (close le 2026-12-18)
- Revue : R-001, récupération du prompt maître complet (pas un sprint produit)
- Version : branche `ttc-recuperation-prompt-maitre` (PR de revue, non fusionnée)
- État : décisions confirmées
- Question posée : quelle tâche produit lancer en premier : le parcours Saint-Jean → Fourvière de §105 (avec mesure de performance de référence), ou d'abord un rattrapage sécurité et performance ?
- Prédictions (écrites le 2026-12-18 avant qu'Adam voie le bilan, non montrées au
  relecteur neuf) :
  1. Adam contestera que les parties I–XIX « étaient déjà reçues » le 17/12 et
     demandera pourquoi, dans ce cas, l'audit de sécurité, la mesure de performance et
     la grille de qualité n'ont jamais été faits.
  2. Adam trouvera le tableau de couverture trop long et voudra d'abord les 5 manques
     qui comptent le plus pour le produit.
  3. Adam voudra lancer tout de suite la première tâche produit proposée en §105
     (Saint-Jean → Fourvière, cinq cycles au plus) plutôt qu'un sprint de rattrapage
     sécurité et performance.

- Retour d'Adam (carte de décision, 2026-12-18) : « Saint-Jean → Fourvière » choisi,
  avec la mesure de performance de référence d'abord.
- Comparaison : prédiction 3 confirmée ; prédictions 1 et 2 sans réponse (il n'a
  rien dit sur les parties I–XIX ni sur la longueur du tableau : le silence ne vaut ni
  accord ni désaccord).
- Leçon : aucune leçon durable sur une seule réponse par carte ; à revoir si Adam
  choisit de nouveau la tâche produit plutôt que le rattrapage.

