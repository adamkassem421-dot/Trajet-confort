# Sprint 4 : expérience, identité et personnalisation

Version d’aperçu sur la branche `sprint4-identite`. Elle n’est pas publiée sur le site public tant qu’Adam ne l’a pas validée.

## Ce que chaque préférence change dans le calcul (§13)

| Préférence | Où on la règle | Effet dans le moteur (`src/core`) |
|---|---|---|
| Prénom, nom, avatar, ville | Mon espace › Identité | **Aucun.** Accueil et menu seulement (testé : le prénom ne change jamais les trajets). |
| Rythme (plus lent, habituel, plus rapide) | Présentation, Mon espace | Vitesse du mode × 0,82 / 1 / 1,12 (`PACE_FACTOR`). Le rythme mesuré par GPS en fin de trajet arrivé remplace l’estimation. |
| Mode (Mon quotidien, pressé, prendre l’air, découverte, en douceur, poussette ou valise, fauteuil, marche lente, personnalisé) | Formulaire › Mode | Poids des critères (effort, accessibilité, rues calmes et éclairées, conditions, temps), contraintes du mode, détour accepté, extras (bancs, toilettes, fontaines, plan d’accessibilité). |
| Besoins permanents : marches, pente maximale, largeur de trottoir, pavés | Présentation (étape 4), Mon espace | Contraintes strictes ajoutées à tous les modes ; la plus stricte gagne (`stricter`). Un trajet qui ne peut pas les tenir n’est pas proposé : transports accessibles ou réglage à assouplir. |
| « Je me déplace en fauteuil roulant » | Idem | Jamais de marches ; pente 5 % et trottoir 1,40 m par défaut (arrêté de 2006), modifiables ; effort calculé pour un fauteuil (pentes dans les deux sens). |
| « J’aime pouvoir m’asseoir » | Idem | Bancs favorisés sur tous les trajets. |
| Pour ce trajet seulement : fatigué, besoin de pauses, rues animées | Formulaire | Vitesse × 0,85 et effort × 2 ; bancs favorisés ; rues passantes préférées la nuit. Jamais enregistré. |
| Heure (maintenant, partir à, arriver à) | Formulaire | Jour, crépuscule ou nuit d’après le soleil réel ; chantiers à cette date ; météo à cette heure. |
| Thème, taille du texte, fond de carte | Mon espace › Affichage | **Aucun** effet sur le calcul. |

## Décisions prises sans attendre Adam

- Direction artistique A « Urban Explorer » (la préférence d’Adam) ; B et C écartées pour les raisons de `docs/DESIGN.md`.
- Plus Jakarta Sans pour les titres, Atkinson Hyperlegible Next pour le texte.
- Vibrations supprimées (US-005 couvre désormais le visuel et la voix).
- « Pas à pas » renommé « Marche lente » (confusion avec les étapes du guidage).
- Les modes pour se déplacer avec une contrainte sont toujours proposés dans le formulaire.
- L’historique des trajets reste désactivé par défaut (rien n’est gardé sans accord).

## Limites connues

- La note de confort et le classement restent deux calculs : le trajet recommandé peut avoir une note plus basse. La carte le dit avec la raison chiffrée.
- Horaires TCL réels : le flux GTFS demande un compte data.grandlyon.com ; le temps à bord reste estimé.
- Bruit (Acoucité) et qualité de l’air (Atmo) : pas intégrés.
- Éclairage : connu seulement là où OpenStreetMap le renseigne, estimé ailleurs, jamais présenté comme une garantie de sécurité.
- Ascenseurs et passages couverts : pas encore dans le réseau piéton ; pannes d’ascenseurs TCL non lues en direct.
- Licence de deux jeux (parcs, lieux touristiques) : catalogue injoignable lors du contrôle, marquée « à vérifier ».
- Texte « Double » sur un écran de 320 px : la page ne défile pas sur le côté, mais des mots longs se coupent.
- Comptes : Supabase n’est pas configuré, rien n’est envoyé (voir README).

## Tests

- Vitest : 88 tests (moteur, comparaison, temps, guidage, suivi GPS).
- Playwright : 38 scénarios sur ordinateur (1280×800) et téléphone (320×640), axe sur chaque page, thème sombre, texte à 200 %.
- Balayage complémentaire : 6 pages × 7 tailles (1440×900 à 320×640) × 2 thèmes : pas de défilement horizontal, 0 défaut axe après correction des liens de crédits de la carte.
