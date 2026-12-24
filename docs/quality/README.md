# Amélioration continue — comment ça marche

Système demandé dans la partie XX (§71–96) du prompt maître. Il sert à améliorer le
site par cycles courts, traçables et bornés, sans jamais publier sans l'accord d'Adam.

## En une phrase
Chaque changement passe par : **impact** (qui et quoi tester) → **personas
synthétiques** qui se souviennent de leurs visites → **correction + test
automatique** → **re-test par quelqu'un d'autre que le correcteur** → **registres**.

## Fichiers
| Fichier | Contenu |
|---|---|
| `issue-register.json` | problèmes, hypothèses et propositions, identifiants stables (`ACC-001`…), statut, preuve, critère d'acceptation, tests, vérification |
| `iteration-register.json` | un cycle = objectif, niveau, budget, personas, re-tests, nouveautés, raison d'arrêt, suite |
| `token-usage.json` | consommation **mesurée** de chaque agent (rapport de l'outil Agent) ; `null` quand l'environnement ne donne rien |
| `coverage-matrix.json` | parcours × {tests auto, persona, humain} et conditions testées ; « none » = trou connu |
| `impact-map.json` | fichiers → zones fonctionnelles → tests, niveau |
| `methode-partie-xxiii.md` | **méthode permanente** (partie XXIII, 24/12) : commandes courtes, lot de 3 tours, étapes, carte des compétences, contrôles |
| `consignes.json` | registre des consignes d'Adam : type, où elles sont appliquées, ce qu'elles remplacent |
| `work-queue.json` | file de travail priorisée ; « Continue » prend le premier élément non bloqué |
| `methode-historique.md` | historique des changements de méthode |
| `../research/knowledge-base.json` | base de connaissances sourcée des personas (date, limite, confiance) |
| `brief-coverage.md` | index des 112 sections du prompt maître : où c'est, ce qui a été vérifié, statut, manque, suite |
| `methode-revue-adam.md` | méthode de revue d'Adam (§97–105) et entretien de fin de sprint (§107–111) |
| `product-review-notes.md` | revue en cours (état, question ouverte), prédictions, leçons tirées des retours d'Adam |
| `essais-a-blanc/` | essais à blanc de la méthode (§105, §112), hors statistiques réelles |
| `../research/personas/panel.json` | 26 personas synthétiques, identifiants `PERSONA-<BESOIN>-NN` |
| `../research/personas/<ID>/journal.md` | mémoire de chaque persona, ≤ 25 lignes par itération |
| `../../.claude/agent-memory/ttc-persona-tester/MEMORY.md` | leçons d'outillage de l'agent (pas de résultats) |

Scripts (`scripts/ttc/`) : `status.mjs` (état en 7 lignes, lancé au démarrage de
session), `impact.mjs`, `check-registers.mjs` (cohérence, lancé avant chaque push),
`guard.mjs` (bloque fusion, push sur main et déploiement sans accord), `browser.ts`
(harnais navigateur des personas : arbre d'accessibilité, annonces des régions
live, axe, débordement, focus).

## Statuts
New → Under investigation → Confirmed → Planned → In progress → Ready for retest →
Verified resolved ; et Reopened, Blocked, Deferred, Rejected with justification.
- Modifier le code donne au mieux « Ready for retest ».
- « Verified resolved » exige `last_verification {iteration, by, evidence}` avec
  `by` différent de `fixed_by` (vérifié par le script).
- Une régression rouvre le problème et s'inscrit dans `regression_history`.

## Niveaux et budgets
| Niveau | Quand | Exécutions d'agent max |
|---|---|---|
| 0 | docs, tests, outillage | 0 |
| 1 | une zone, texte ou style | 1 |
| 2 | plusieurs zones ou un parcours | 2 (dont un regard neuf) |
| 3 | calcul d'itinéraire, profils, données ; fin de sprint | 4 + revue croisée |
Le niveau calculé peut être abaissé par l'orchestrateur avec une raison écrite
(`level_computed`, `level_note`), jamais pour un changement de calcul.

Arrêt d'un cycle : critères atteints sans Critique/Haute ouverte dans le périmètre ;
budget épuisé ; deux cycles sans rien de nouveau ; même problème rouvert deux fois
(on s'arrête et on demande) ; décision produit nécessaire (Blocked → Adam).

## Ce qui a été demandé et où c'est
Les 11 skills demandés sont regroupés pour éviter les doublons (autorisé par §75) :
| Demandé | Où |
|---|---|
| iteration-orchestrator, convergence-review, token-budget-manager, quality-gate (en cycle) | `ttc-improve-cycle` |
| impact-analysis, coverage-tracker | `ttc-impact-review` |
| ttc-persona-memory, exploratory-testing, cross-persona-review | `ttc-persona-test` |
| targeted-retest, regression-guardian | `ttc-retest` |
| quality-gate (avant publication) | `ttc-release-check` |
| suivi des jetons | `ttc-token-review` |
Plus : `ttc-audit`, `ttc-design-review` (17 + 10 + 20 principes, carte),
`ttc-security-review` (14 scénarios, vie privée, signalements),
`ttc-sprint-review`, `ttc-design-thinking`, `ttc-group-interview`,
`ttc-routing-integrity`, et `caveman` (vendu tel quel, usage interne seulement).
Les ~50 skills et ~40 rôles du prompt maître sont couverts par ces 13 skills et
6 agents ; en créer plus coûterait des jetons à chaque session sans tester mieux.

## Mesure des jetons
Seuls les chiffres mesurés sont notés. Dans une session cloud, l'usage de la
conversation principale n'est pas exposé : il est noté comme inconnu, pas estimé.
En local : `/usage`, `/context`, la ligne d'état.

## Limites connues
Chromium seulement ; pas de vrai lecteur d'écran (arbre d'accessibilité et
annonces capturées) ; téléphone émulé ; données hors ligne simulées ; personas
synthétiques (niveau de preuve 1 pour la désirabilité). Les vrais utilisateurs
restent la source qui manque le plus.

## Fin de sprint
Un sprint se termine par un entretien en direct avec Adam, en français
(`/ttc-sprint-review` ou « on fait le bilan du sprint ») : une version à regarder,
une tâche courte, puis des questions courtes qui suivent ses réponses. Un rapport seul
ne suffit pas. Détails : `methode-revue-adam.md`, partie B.

## Reprendre après une interruption
`node scripts/ttc/status.mjs` donne le dernier cycle, les problèmes ouverts, ce
qui attend un re-test, la prochaine action et la question ouverte de la revue d'Adam. Les journaux des personas disent
ce que chacun a déjà vu.
