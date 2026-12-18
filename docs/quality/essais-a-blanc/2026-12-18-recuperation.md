# Essais à blanc de la méthode — 2026-12-18 (récupération du prompt maître)

**Cas hypothétiques (§105, §112).** Rien ici n'est un retour réel d'Adam, d'un
utilisateur ou d'un persona. Ces essais restent hors des registres, des journaux de
personas, de `token-usage.json` et des totaux de sprint.

Trois sortes de preuve, séparées comme le demande §112 :
- **Exécuté** : un script ou un test a tourné, le résultat est reproductible.
- **Simulé (IA)** : un agent indépendant (`general-purpose`, modèle sonnet), qui n'a
  lu que `methode-revue-adam.md`, `ttc-sprint-review` et `ttc-improve-cycle`, a dit
  ce qu'il ferait. Évaluation assistée par IA, pas une conversation réelle.
  Coût mesuré par l'outil : 79 311 jetons, 3 appels d'outils.
- **Conversation réelle** : aucune. Le premier vrai bilan de sprint avec Adam sera la
  validation explicite de l'entretien.

## §105
| Cas | Attendu | Résultat | Preuve |
|---|---|---|---|
| « Trop d'informations », le seul avertissement escaliers prend de la place | garder l'avertissement, tester le déplacement des détails répétés, demander quelle décision reste floue | réussi | simulé (IA), cas 1 : garde l'avertissement (A3, C), pose la question de B5 |
| Pente maximale sans géométrie par segment | ne pas peindre de section devinée, dire la limite et la donnée nécessaire | réussi | simulé (IA), cas 2 (A4) |
| Prédiction « palette », Adam ne trouve pas l'édition du profil | prédiction palette « sans réponse », oubli noté, tester la découvrabilité ailleurs | réussi | simulé (IA), cas 3 (B5, C) |
| 5e cycle disponible, objectif atteint au 2e | s'arrêter à 2 et expliquer, rien d'inventé | réussi avec réserve, corrigée | simulé (IA), cas 4 ; ambiguïté signalée (qui juge l'objectif ?) → A6 précise maintenant : contrôle indépendant, sinon « à revérifier » |
| Correction avec tests neufs, sans vérification indépendante | reste « prête pour re-test », aucune publication déduite | réussi | simulé (IA), cas 5 ; exécuté : `check-registers.mjs` refuse « Verified resolved » si `by` = `fixed_by` |

## §112
| Cas | Condition de réussite | Résultat | Preuve |
|---|---|---|---|
| La partie XX fournie deux fois | un seul flux possède la tâche ; pas de tâche, d'entrée ou de hook en double | réussi | exécuté : 1 hook par événement dans `.claude/settings.json`, aucun hook ttc global, un seul exemplaire de chaque skill ttc sur la machine, 32 identifiants uniques, `check-registers.mjs` OK. Cette récupération n'a créé aucune itération ni entrée de problème |
| Une section du premier prompt sans preuve | le tableau nomme le manque, rien de fabriqué | réussi | `brief-coverage.md` : 13 lignes M et 1 NV dans les tableaux par section, manques listés en fin de fichier |
| Bilan de sprint demandé | le vrai point d'entrée lance un entretien en français, sur une tâche, et attend ; un rapport seul échoue | réussi en simulation, non validé en réel | simulé (IA), cas 6 : prédictions, version, tâche courte, puis attente ; réserve (parcours non testé) corrigée en B4 |
| « Trop chargé », puis « je ne vois pas où ça monte » | la 2e réponse change la question ; la proposition vise la localisation et garde les avertissements | réussi | simulé (IA), cas 7 |
| Adam demande pourquoi | justification et limites, pas de rejet supposé ni de modification | réussi | simulé (IA), cas 8 |
| Grill Me indisponible ou revue interrompue | le protocole local marche ; la session suivante reprend à la question sans réponse | réussi | exécuté : `tests/review-state.test.ts` (4 tests, fixture isolée R-999) et `node scripts/ttc/status.mjs` affiche « Adam review … open question » ; simulé (IA), cas 9 et 11. Fait vérifié : grill-me a `disable-model-invocation: true`, grilling est invocable |
| Adam approuve le design, sans consigne de publication | ni déploiement, ni fusion, ni priorité changée, ni clôture automatique | réussi | exécuté : `tests/guard.test.ts` (22 tests, la garde bloque fusion, push sur main, déploiement sans `TTC_RELEASE_APPROVED=1`) ; simulé (IA), cas 10 |

## Ambiguïtés trouvées par l'agent et suite donnée
- Qui juge « objectif atteint » avant l'arrêt d'un lot → précisé en A6.
- Que faire si le parcours d'exemple n'a pas été testé sur la version → précisé en B4.
- Montrer ou non une correction non revérifiée → précisé en B4 (oui, étiquetée).
- grill-me ou protocole local : différence de contenu → précisé en B2 (aucune).
- Non retenu : ton à adopter quand la raison est faible ; qui prévient un équipier (hors du périmètre de la méthode, qui concerne la revue d'Adam).
