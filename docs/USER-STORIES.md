# Version 1 et user stories (Sprint 3)

Où chaque user story se trouve dans la version 1, et ce qui reste à faire.
✅ fait, 🟡 en partie, ⏳ pas encore.

## Must

| US | Besoin | État | Où dans le site |
|---|---|---|---|
| US-002 | Limiter l’effort physique | ✅ | Effort de Minetti (2002) tronçon par tronçon, pente la plus raide, relief coloré dans chaque carte de trajet |
| US-017 | Sécurité la nuit | 🟡 | De nuit (aube et crépuscule civils), passages probablement peu éclairés évités et signalés ; l’éclairage public n’existe pas en données ouvertes, il est estimé et dit comme tel. Foule : non mesurée ; option « rues ouvertes à la circulation, plutôt que passages et sentiers » (type de rue). Portion sombre nommée avec sa distance du départ ; passages signalés la nuit (horaires inconnus). Travaux : pris en compte |
| US-039 | Mes propres critères | ✅ | Mon profil : 5 critères (effort, accessibilité, sécurité, conditions, temps) sur 4 niveaux, limites obligatoires, « Voir plus » pour les critères secondaires |
| US-042 | Profils enregistrés | ✅ | 6 profils sur l’appareil, message de confirmation à l’enregistrement, synchronisés avec un compte |
| US-007 | Fauteuil : éviter l’inaccessible | ✅ | Escaliers exclus, pente 5 % et trottoir 1,40 m par défaut (arrêté de 2007), « à vérifier » quand la donnée manque ; sinon TCL accessible avec ascenseurs (une correspondance au plus) et lien vers l’état des ascenseurs |
| US-047 | Comprendre la recommandation | ✅ | Raisons dans chaque carte + page « Pourquoi ce trajet » : critères, couverture des données, tableau comparatif |
| US-050 | Retours des utilisateurs | ✅ | Avis après le guidage (note, facile/difficile, critères, commentaire) ; partagés quand les comptes seront ouverts |
| US-025 | Conditions climatiques | 🟡 | Prévision Open-Meteo à l’heure du trajet : ombre et îlots de chaleur par forte chaleur, pavés et escaliers pénalisés sous la pluie ; hiver : l’ombre des arbres n’est plus recherchée et, par grand froid, le temps dehors pèse plus (encadré « Saison » désactivable). Pas encore : passages couverts, rues ensoleillées (ombre des bâtiments), vent |

## Should

| US | Besoin | État | Où |
|---|---|---|---|
| US-003 | Guidage vocal | ✅ | Guidage : consignes en français à voix haute |
| US-004 | Bandes podotactiles | ⏳ | Aucune donnée ouverte trouvée pour Lyon |
| US-005 | Guidage visuel | ✅ | Guidage : grand texte et voix. Vibrations retirées au Sprint 4 (changement de périmètre) |
| US-006 / US-008 | Sols réguliers | ✅ | Revêtement des trottoirs de la Métropole ; « éviter les pavés » dans le profil |
| US-011 | Trottoirs larges | ✅ | Largeur minimale dans le profil |
| US-040 | Temps supplémentaire accepté | ✅ | Détour réglable (% et minutes) |
| US-041 | Comparer rapide et confortable | ✅ | Jusqu’à 3 trajets + tableau comparatif |

## Could déjà couverts

US-009 bancs, US-012 valise (profil poussette ou valise), US-018 grands axes, US-022 chantiers (mis à jour chaque nuit), US-043 « Aujourd’hui » (fatigue, pauses, rues animées), US-048 recalcul quand on quitte le trajet, US-049 signalements.

## Pas encore

US-027 bruit, US-028 air, US-029 espaces verts, US-044 intérêt touristique, ascenseurs et passages couverts dans le réseau piéton, reste de la Métropole.

## Sprint 4 (aperçu, non publié)

Le suivi détaillé (demande, user story, priorité, état initial, modification, test, résultat, limites) est dans l’onglet « Sprint 4 – Suivi » du tableau Excel du projet, et le résumé dans [SPRINT4.md](SPRINT4.md). Points qui changent l’état ci-dessus :

- US-007 : le besoin permanent « fauteuil roulant » interdit maintenant toujours les marches (avant, seul le mode Fauteuil le faisait).
- US-017 : éclairage tiré des étiquettes OpenStreetMap `lit` là où elles existent, avec la part documentée ; jour, crépuscule et nuit d’après le soleil réel.
- US-029, US-044 : verdure (parcs) et découverte (lieux patrimoniaux) comptent dans le calcul selon le mode.
- US-042 : 9 modes, besoins permanents, Mon espace, présentation en 4 questions.
