# Entretiens simulés (préparation de la ronde R-004)

> **À lire d'abord.** Ces entretiens sont **simulés par une IA**. Aucune personne réelle n'a été
> interrogée. Chaque réponse est construite à partir d'une source publiée (indiquée entre crochets)
> ou du besoin écrit dans la fiche du persona. Ils servent à préparer les tests, jamais à prouver
> un besoin. Ils ne vont **jamais** dans la colonne « réponses » de l'onglet Excel
> « Ce qu'on demande aux gens », qui reste réservée aux vraies personnes.

Sources utilisées :
- [S1] Ministère chargé des Transports, *Les marches exploratoires dans les transports collectifs
  terrestres, guide méthodologique*, 2020. https://www.ecologique-solidaire.gouv.fr/sites/default/files/Guide_Marches_Exploratoires_251120.pdf
- [S2] Sante.fr, « Protéger bébé des températures extrêmes ». https://www.sante.fr/node/1871309
- [S3] Données du site : éclairage OpenStreetMap (`lit`), ombre des arbres (canopée Grand Lyon),
  fontaines, bancs, hiérarchie des voies (`docs/data-sources` et page Sources).

## 1. PERSONA-NIGHT-TEEN-01 · lycéenne qui rentre seule après une soirée

| Question posée (simulée) | Réponse simulée | Appui |
|---|---|---|
| Qu'est-ce qui vous fait choisir une rue plutôt qu'une autre la nuit ? | La lumière, voir loin devant, et qu'il y ait du monde. Je fais un détour plutôt que de couper par une ruelle sombre. | S1 : éclairage absent ou faible, espace peu dégagé, endroits où l'on peut se cacher |
| Qu'est-ce qui vous inquiète dans une application d'itinéraire ? | Qu'elle me fasse passer par un parc ou un passage désert pour gagner deux minutes. | S1 ; règle du site : parcs signalés la nuit |
| Que voulez-vous savoir sur l'écran ? | Si l'éclairage est sûr ou juste deviné. Je ne veux pas qu'on me dise « sûr » si on n'en sait rien. | S3 : éclairage documenté ou estimé |
| Et la fréquentation des rues ? | J'aimerais éviter les rues vides. | S1 : présence humaine. **Limite du site** : aucune donnée de fréquentation ; seule l'option « rues animées » s'appuie sur la hiérarchie des voies, ce n'est pas une mesure. |

Ce que le test devra vérifier : trajet à 0 h 30 sans parc ni passage non éclairé quand une
alternative proche existe ; mention claire « estimé » ; aucune promesse de sécurité.

## 2. PERSONA-PARENT-HEAT-01 · mère de trois enfants, poussette, été

| Question posée (simulée) | Réponse simulée | Appui |
|---|---|---|
| Quand sortez-vous avec les enfants en été ? | Le matin tôt ou le soir. Si je dois sortir à 15 h, je cherche l'ombre et l'eau. | S2 : sortir avant 11 h ou après 21 h, faire boire souvent |
| Qu'est-ce qui vous bloque en chemin ? | Les marches avec la poussette et les trottoirs étroits quand les deux grands marchent à côté. | Fiche persona ; profil poussette du site |
| Qu'attendez-vous du site ? | Un trajet à l'ombre, une fontaine et un banc à mi-chemin, une durée qui tient compte des enfants. | S2 ; S3 : canopée, fontaines, bancs |
| Qu'est-ce qui vous ferait perdre confiance ? | Qu'il dise « ombragé » sur une avenue en plein soleil. | S3 : ombre des arbres seulement ; pas d'ombre des bâtiments |

Ce que le test devra vérifier : trajet de 15 h en juillet (32 °C ressentis) plus ombragé que le plus
court, sans marche ; fontaines et bancs visibles ; conseil d'heure si possible (à proposer, pas
encore fait).

## 3. L'équipe proposée pour la ronde (à confirmer par Adam)

| Agent | Rôle | Ce qu'il rend |
|---|---|---|
| Persona : lycéenne de nuit | teste un retour à 0 h 30 | constats + captures |
| Persona : mère, poussette, chaleur | teste un trajet à 15 h en juillet | constats + captures |
| Persona : fauteuil manuel | teste un trajet avec pentes (Croix-Rousse) | constats + captures |
| Persona : personne aveugle | teste au clavier et à la lecture d'écran simulée | constats |
| Persona : personne âgée, peu d'endurance | teste bancs, texte agrandi | constats + captures |
| Premier visiteur pressé | découvre le site sans contexte | constats |
| Designer | revoit les écrans après les personas | règles vérifiées + captures |
| Contrôle accessibilité | clavier, contrastes, 200 %, 320 px | tableau des contrôles |
| Éclaireur d'idées | cherche des idées et vérifie les données | tableau d'idées sourcées |
| Vérificateur indépendant | revérifie chaque correction, ne corrige jamais | verdict par problème |

Chaque agent tourne à part et rend sa preuve (captures dans `/mnt/project-files/ttc/revue/R-004/`).
Un tableau dans le fil du projet montre pour chacun : rôle, tâche, état, ce qu'il a trouvé.
Au plus trois tours : tests → corrections → nouveau test, puis un seul rapport.
