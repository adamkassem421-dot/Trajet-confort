# Méthode permanente (partie XXIII et section 14 du prompt maître, 24/12)

Adam a rendu cette méthode permanente le 24/12 : elle s'applique à toute itération
future, sans qu'il ait à la redemander. Elle complète `ttc-improve-cycle` (qui reste
l'orchestrateur) et ne le remplace pas. Texte source hors dépôt :
`/mnt/project-files/ttc/brief/Part_XXIII_et_section_14 (2026-12-24).txt` (§113–126).

Complétée par `methode-partie-xxiv.md` (partir du problème vécu, contrôle des outils), consignes C-024 et C-025.

## Commandes courtes d'Adam
« Continue », « Lance la prochaine itération », « Fais un tour », « On reprend » :
lancer `node scripts/ttc/status.mjs`, prendre le premier élément de
`work-queue.json` dont rien ne dépend d'une décision d'Adam, puis dérouler les étapes
ci-dessous. Jamais de travail inventé : si la file est vide ou bloquée par Adam, le dire
et proposer la décision à prendre (carte de décision).

## Un lot = 3 tours au plus (remplace « jusqu'à 5 cycles », §104 → §121)
1. **Découverte**, agents indépendants en parallèle, sans lire les avis des autres.
2. **Amélioration et confrontation** : tri, cause racine, au moins deux options dont
   « garder l'existant », éclaireur d'idées et auditeur du domaine touché, corrections.
3. **Validation** : vérificateur indépendant (jamais le correcteur) et nouveaux essais
   des personas touchés, puis évaluation des agents.
Avant un lot : réconcilier l'état (status, registres, PR ouvertes) ; un seul lot à la
fois, jamais deux exécutions qui se chevauchent sur les mêmes fichiers.

## Les étapes (version condensée des 33)
| # | Étape | Où c'est tenu |
|---|---|---|
| 1 | Réconcilier l'état, lire la file de travail | status.mjs (avec contrôle de dérive), work-queue.json |
| 2 | Classer la nouvelle consigne (permanente, périmètre, préférence, décision) | consignes.json |
| 3 | Objectif, budget, règles d'arrêt écrits avant tout agent | iteration-register.json `budget` |
| 4 | Prédictions avant le retour d'Adam | product-review-notes.md (méthode C) |
| 5 | Impact : zones, personas, tests | impact.mjs |
| 6 | Comprendre la personne : base de connaissances d'abord, 3 recherches web au plus, jamais de citation inventée | knowledge-base.json ; agent ttc-persona-tester |
| 7 | Scénario : une variable changée à la fois, matrice tournante | coverage-matrix.json `scenarios` |
| 8 | Observer : les 11 questions (§3) | agent ttc-persona-tester, passe C |
| 9 | Constat en 8 points : situation, besoin, preuve, conséquence, limite du produit, autres explications, amélioration, vérification | idem |
| 10 | Spécialistes selon le domaine (carte ci-dessous) | agents ttc-* |
| 11 | Tri : doublons fusionnés, gravité, type (problème, hypothèse, proposition) | issue-register.json |
| 12 | Cause racine (cinq pourquoi, tâche à accomplir) | champ `root_cause` |
| 13 | Options : au moins deux, dont garder l'existant ; options écartées et pourquoi | champ `alternatives` |
| 14 | Désaccord structuré : chaque agent garde son avis ; pas de vote à la majorité sur l'accessibilité ; la contrainte stricte gagne | rapport de lot, section « Désaccords » |
| 15 | Contradictions entre correctifs repérées avant de coder | éclaireur d'idées |
| 16 | Correction minimale + test automatique écrit pour le critère | code, tests |
| 17 | Mesure avant et après (banc de routage, performance, tests) | trial.ts, lighthouse, vitest, playwright |
| 18 | Contrôles d'ingénierie (ci-dessous) | rapport de lot |
| 19 | « Ready for retest », jamais « Verified » par le correcteur | check-registers.mjs |
| 20 | Vérification indépendante | ttc-verifier |
| 21 | Nouveaux essais des personas touchés, régressions | ttc-persona-tester mode returning |
| 22 | Évaluer les évaluateurs : constats confirmés, faux positifs, doublons, coût | iteration-register.json `agent_evaluation` |
| 23 | Connaissances gardées : base de connaissances, journaux, mémoire d'outillage | fusionnées par l'orchestrateur seulement |
| 24 | Jetons mesurés seulement | token-usage.json |
| 25 | Règles d'arrêt (ttc-improve-cycle) | `stop_reason` |
| 26 | Rapport consolidé en français (§13 : déjà là, manquant, ajouté, amélioré, outils, impossible, échecs, apprentissage, ressources, décisions, skills utilisés) | message à Adam |
| 27 | Entretien Grill Me en direct | ttc-sprint-review, methode-revue-adam.md B |
| 28 | Leçons tirées d'Adam, comparaison avec les prédictions | product-review-notes.md |
| 29 | Consignes nouvelles ou remplacées enregistrées | consignes.json, methode-historique.md |
| 30 | File de travail mise à jour | work-queue.json |
| 31 | Contrôle de dérive en fin de lot | status.mjs |
| 32 | Mémoire du projet mise à jour (hors dépôt) | mémoire claude.ai |
| 33 | Rien publié sans la carte de décision d'Adam | guard.mjs |

## Carte des compétences (§6)
| Domaine | Agent ou outil | Quand |
|---|---|---|
| Besoins physiques, cognitifs, émotionnels | ttc-persona-tester (6 personas par lot au plus) | tout changement visible |
| Premier regard | ttc-fresh-reviewer | niveau ≥ 2 |
| Design, mouvement, identité | ttc-design-critic | changement visuel |
| Accessibilité technique | ttc-accessibility-checker (axe, clavier, 200 %, 320 px) | changement d'interface |
| Idées et confrontation | ttc-ideas-scout | tour 2 |
| Routage et fiabilité géographique | ttc-routing-auditor + banc trial.ts | src/core, données, textes sur les données |
| Sécurité et vie privée | ttc-security-auditor | stockage, comptes, signalements |
| Vérification | ttc-verifier | tour 3, avant toute proposition de publication |
| Propriétés du code | fast-check (intégré 24/12) | contraintes strictes du routage |
Évalués et non retenus pour l'instant (gratuits) : Stryker (trop lent sur ce conteneur),
Storybook (poids), MSW (les routes Playwright suffisent). Lighthouse CI : utilisé à la demande.

## Contrôles d'ingénierie (§8)
Types, tests unitaires et de bout en bout, axe, banc de routage avant/après, poids du
bundle, Lighthouse sur accueil et résultat quand l'interface change, aucune clé en clair,
code mort retiré, une seule source par donnée.

## Questions de routage (§7)
Le trajet respecte-t-il chaque contrainte stricte ? La donnée qui justifie un texte
existe-t-elle (sinon « à vérifier ») ? Mesuré ou estimé, et le texte le dit-il ? Le
détour reste-t-il borné ? Le banc change-t-il, et chaque changement est-il expliqué ?
Une règle de saison ou d'heure change-t-elle l'ordre des trajets ? Un nouveau seuil reste
une proposition tant qu'Adam ne l'a pas validé.

## Planification (§12)
Étudiée, proposée, jamais activée sans l'accord d'Adam. Ne jamais fabriquer du travail
pour occuper une exécution planifiée.

Activée le 24/12 avec l'accord d'Adam (C-023) :
- **mercredi 9 h 33 (Paris)** : ronde automatique, un lot de 3 tours au plus sur les premiers
  éléments non bloqués de `work-queue.json` ; un seul tour si la dernière ronde a beaucoup coûté ;
- **samedi 9 h 58 (Paris)** : une carte demande d'abord à Adam s'il veut la ronde ; rien ne se
  lance sans son choix.
Dans les deux cas : branche et PR, jamais de fusion ni de publication sans sa carte, et rien
à faire si la file est vide.
