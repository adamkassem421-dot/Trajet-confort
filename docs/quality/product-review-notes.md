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
- Revue : R-001, récupération du prompt maître complet (pas un sprint produit)
- Version : branche `ttc-recuperation-prompt-maitre` (PR de revue, non fusionnée)
- État : en attente de retour
- Question ouverte : quelle tâche produit lancer en premier : le parcours Saint-Jean → Fourvière de §105 (avec mesure de performance de référence), ou d'abord un rattrapage sécurité et performance ?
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

## Leçons
Aucune pour l'instant. Une leçon naît seulement d'une comparaison prédiction / retour
réel (tableau en partie C de la méthode).

## Revues closes
Aucune.
