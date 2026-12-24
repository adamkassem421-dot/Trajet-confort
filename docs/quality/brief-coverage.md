# Couverture du prompt maître (§1–112)

Récupération du 2026-12-18 (§106), sur la branche `ttc-recuperation-prompt-maitre`,
état du dépôt `main` 622b08e. Le texte complet reste hors du dépôt public :
`/mnt/project-files/ttc/brief/Trajet_Confort_Master_Prompt_I-XXII (2026-12-18).txt`
(4 803 lignes, marqueur « END OF COMPLETE MASTER PROMPT · PART XXII · §112 » lu).
Ce fichier sert aussi d'index : pour une tâche, lire la ligne de la section, puis
seulement la section utile du texte. Ne jamais recharger tout le texte dans un agent.

**Statuts** : **V** vérifié (la preuve soutient l'affirmation précise ; « documenté »
veut dire qu'un fichier existe, pas qu'il a tourné) · **P** partiel · **M** manquant
(cherché aux bons endroits, rien trouvé) · **NV** non vérifiable ici · **D** décision
requise · **R** remplacé · **H** hors du périmètre approuvé. « Exécuté » = une trace
de passage existe (registre d'itérations, tests, rapport d'agent).

## Ce qui a été reçu, et quand (§106)
- 2026-12-17 09:51 (Paris) : message « PART XX » (§71–96) **avec la pièce jointe
  « Pasted text.txt » = parties I–XIX (§1–70)**, le cours Design Thinking (PDF 87 p.),
  un Excel et 4 captures. Le fichier est dans `/mnt/project-files/uploads/hearth/`
  (`ad9addbb…`, 3 376 lignes). Comparé ligne à ligne au texte consolidé : identique,
  à part des balises de code et la fin de fichier. La liste de tâches de cette session
  disait « Lecture : texte maître, cours Design Thinking, Excel (3), captures ».
- Conclusion : les parties I–XIX n'étaient pas absentes. Ce qui manquait vraiment :
  l'ouverture de récupération, et les parties XXI–XXII (§97–112). En revanche, une
  bonne partie de I–XIX n'a été mise en œuvre qu'en partie (voir les lignes P et M).
- Le 2026-12-17 10:58, la « Continuation du prompt maître » (§3) demandait déjà une
  matrice de couverture des parties I–XX. Elle n'avait pas été faite ; ce fichier la
  remplace et l'étend à §1–112.

## Doublon de la partie XX (§106, §112)
Cherché : hooks en double, double exécution, consignes concurrentes, identifiants
répétés, copies divergentes de la mémoire des personas.
- `.claude/settings.json` : 1 hook SessionStart, 1 hook PreToolUse. Aucun hook ttc
  dans les réglages globaux du conteneur.
- Skills `ttc-*` : un seul exemplaire de chacun (dans le dépôt), aucun ailleurs sur
  la machine. Une seule implémentation par responsabilité (tableau du README).
- Registres : 32 problèmes, 32 identifiants uniques ; 4 itérations uniques ;
  `check-registers.mjs` OK.
- Mémoire des personas : journaux par persona (résultats) et `agent-memory` (astuces
  d'outillage) ont des rôles différents, écrits dans le README ; pas de copie divergente.
- Résultat : **aucun problème observé causé par le doublon**. Petit écart sans gravité :
  le statut de l'itération 003 est « complete » alors que les autres disent « done ».

## Documents de référence (§2)
| Document | Où | Date | État | Limites |
|---|---|---|---|---|
| DSC (spécifications) | non trouvé dans les fichiers du projet | — | M | à demander à Adam ; le cahier de cadrage v1 (Claude Doc) en tient lieu pour l'instant |
| User stories, sprints 1–4, suivi, critères, paramètres, données, banc, références | `/mnt/project-files/Trajet_Comfort_User_Stories (2).xlsx` | 2026-12-17 | à jour (itération 003) | les envois d'Adam peuvent être des copies plus anciennes |
| Handoff ChatGPT | `/mnt/project-files/Trajet_Comfort_Claude_Handoff.pdf` | 2026-12-15 | historique | code Lot 1 non repris (décision du 15/12) |
| PRODUCT.md, docs/DESIGN.md, docs/USER-STORIES.md, docs/SPRINT4.md | dépôt | 2026-12-15 | Sprint 4 | non mis à jour depuis les itérations 001–003 |
| CLAUDE.md | dépôt | 2026-12-18 (cette branche) | à jour | — |
| Architecture | `/mnt/project-files/architecture/architecture-review.html` | 2026-12-15 | v1.1 | pas d'ADR dans le dépôt |
| Sécurité | `.claude/skills/ttc-security-review` | 2026-12-17 | méthode seulement | jamais exécutée (pas de `docs/security/`) |
| Cours « Design thinking – Du besoin réel au produit » | `uploads/hearth/bbe8322a…` (87 p.) | reçu 2026-12-17 | résumé dans `ttc-design-thinking/references/methods.md` | canevas final non produit |
| 4 captures (polish, techniques UI, UX/animation, cybersécurité) | `uploads/hearth/` (4 PNG 739×1600) | reçues 2026-12-17 | reprises dans `ttc-design-review/references/principles.md` et les 14 scénarios | — |
| Entretiens et tests réels | aucun | — | M | aucune recherche terrain encore faite |

## Partie I — Mission et principes
| § | Exigence | Où / preuve | Vérifié comment | Statut | Manque → suite |
|---|---|---|---|---|---|
| 1 | Système produit pluridisciplinaire, public large et besoins d'accès | PRODUCT.md, CLAUDE.md, 13 skills, 6 agents | fichiers lus, 4 itérations au registre | V | — |
| 2 | Registre des documents de référence | tableau ci-dessus | créé ici | P | DSC introuvable → demander à Adam |
| 3 | Installations : locales, vérifiées, notées, rien de payant | caveman `VENDORED.md` ; skills de design installés par session | lu | P | pas d'inventaire unique des outils → ligne §6 |

## Partie II — Infrastructure de skills et d'agents
| § | Exigence | Où / preuve | Vérifié comment | Statut | Manque → suite |
|---|---|---|---|---|---|
| 4 | Configurer Claude Code : skills, sous-agents, hooks, CLAUDE.md court | `.claude/`, hooks bornés, 22+4 tests de la garde et du statut | tests exécutés | V | « agent teams » non disponibles ici (dit, pas simulé) |
| 5 | Architecture documentaire (`docs/product`, `research`, `design`, `architecture`, `accessibility`, `security`, `quality`, `iterations`) | `docs/quality/`, `docs/research/`, `docs/DESIGN.md`, PRODUCT.md | arborescence listée | P | manquent `docs/architecture/` (ADR), `docs/security/`, `docs/accessibility/` → les créer quand une tâche les remplit, pas vides |
| 6a | grill-me / grill-with-docs | greffon de compte `mattpocock-skills` 1.2.3 (grill-me, grilling, grill-with-docs présents) | fichiers lus | P | grill-me et grill-with-docs non invocables par Claude (`disable-model-invocation`) ; grilling l'est ; rien dans le dépôt → protocole local (méthode B) |
| 6b | frontend-design, skill-creator, taste, impeccable, ui-ux-pro-max, gsap | greffons et skills installés par session (non commités) | liste des skills | P | React Bits bloqué par le réseau ; pas d'inventaire versionné |
| 6c | Playwright, Vitest, axe | package.json, 160 + 87 tests | exécutés (itération 003) | V | — |
| 6d | Lighthouse, régression visuelle | — | cherché dans package.json et tests | M | → mesure de performance et captures de référence au prochain sprint |
| 6e | Sécurité : plugin Claude Security, Security Guidance, supabase/agent-skills, ASVS, ZAP | — | cherché | M | CodeQL, Dependabot, secret scanning : V (activés le 17/12) |
| 6f | Inventaire des outils (dépôt, version, licence, usage réel) | — | cherché | M | → une table dans `docs/quality/README.md` |
| 7 | ~47 skills ttc proposés, regroupés sans doublon | 13 skills, tableau de regroupement du README | lu | P | regroupement validé par Adam le 17/12 ; non couverts : visual-regression, performance, privacy-register, canvas |
| 8 | ~37 agents + orchestrateur, implémentation ≠ vérification | 6 agents, règle `by ≠ fixed_by` vérifiée par script | script exécuté | V | — |

## Partie III — Interroger le groupe
| § | Exigence | Où / preuve | Vérifié comment | Statut | Manque → suite |
|---|---|---|---|---|---|
| 9a | Banque de questions + entretien itératif en français | Claude Doc (18 questions) ; `ttc-group-interview` | doc créé le 17/12 | P | réponses du groupe attendues (3 seuils, PERS-002) |
| 9b | ADR pour les décisions d'architecture | décisions dans la mémoire du projet | cherché `docs/adr` | M | → ADR quand une décision d'architecture est prise |

## Partie IV — Design Thinking
| § | Exigence | Où / preuve | Vérifié comment | Statut | Manque → suite |
|---|---|---|---|---|---|
| 10–11 | Méthode du cours, d.school + Double Diamond, pas en cascade | `ttc-design-thinking` + `references/methods.md` | lu | P | documenté, peu appliqué hors registre |
| 12 | Boucle d'amélioration ; 3 cycles substantiels | `ttc-improve-cycle` ; itérations 001–003 | registre exécuté | V | — |
| 13 | Quatre niveaux de besoin | methods.md | lu | P | aucune analyse produite |
| 14 | Recherche réelle, sans transcription inventée | protocole terrain Fourvière | lu | M | aucun entretien → question de groupe « qui interroger ce mois-ci » |
| 15 | Registre de preuves (niveaux 1–5) | — | cherché `evidence_level` | M | → champ niveau de preuve dans les entrées « hypothesis » |
| 16–18 | Cartes d'empathie, Jobs/Pains/Gains, 5 pourquoi, énoncés de problème | methods.md | lu | P | méthode seule, aucun livrable |
| 19 | Chaîne observation → insight → idée → produit | methods.md, workflow skill | lu | P | pas appliquée aux user stories |
| 20 | Matrice d'hypothèses, cartes de test | methods.md | lu | P | aucune carte de test réelle |
| 21–22 | DFV + responsabilité ; TAM, Rogers, Kano, SONCASE | methods.md (DFV) | lu | P | TAM/Rogers/Kano/SONCASE absents → avec le canevas (§66) |

## Partie V — Panel d'utilisateurs virtuels
| § | Exigence | Où / preuve | Vérifié comment | Statut | Manque → suite |
|---|---|---|---|---|---|
| 23 | Panel de 24 personas | `panel.json` (26) | fichier lu | V | — |
| 24 | Parcours navigateur en 18 étapes + états limites | harnais `browser.ts` ; journaux de 5 personas ; e2e (fin de guidage, avis, sources) | itérations 001–003 | P | étapes 16–18 (avis, suppression des préférences, retour) jamais faites par un persona |
| 25 | Enquête aveugle : bandes podotactiles, feux sonores, fixtures | panel, `besoins-donnees-fonctions.md` | cherché dans `src/` | M | aucune donnée ni fixture dans le moteur → décision de donnée (OSM `tactile_paving`, `traffic_signals:sound`) |
| 26 | Format des constats | `ttc-persona-test`, agent | journaux | V | — |
| 27 | Matrice de combinaisons, jamais assouplir en silence | coverage-matrix, `rollingConstraints` | test e2e fauteuil | P | combinaisons conflictuelles peu testées |

## Partie VI — Le produit
| § | Exigence | Où / preuve | Vérifié comment | Statut | Manque → suite |
|---|---|---|---|---|---|
| 28 | Inventaire des fonctions, 8 classes d'état | Excel « Sprint 4 » (4 classes) | lu | P | 8 classes (dont « expérimental », « validation réelle requise », « configuration externe ») → au prochain bilan de sprint |
| 29 | Personnalisation en 4 couches | profils, réglage du jour, prénom | e2e | P | couche « style de vie » absente |
| 30 | Accueil en 4 étapes (« Faisons connaissance »…) | accueil en 4 étapes (Vous, Rythme, Ce qui compte, Besoins), sautables | e2e | P | l’intitulé et l’ordre diffèrent du texte demandé ; le relecteur neuf (iteration-004, UX-013) trouve gênant de commencer par le prénom → user story à confirmer |
| 31 | Idées style de vie et exploration | — | — | H | idées, pas des engagements ; à trier avec le groupe |
| 32 | Exigences précédentes (liste) | voir le détail ci-dessous | grep + e2e | P | 5 manques nommés |
| 32 détail | Faits et testés (e2e) : vraie page d'accueil, accueil personnalisé, recherche compacte, comparateur, détails à la demande, avertissements visibles, noms d'alternatives utiles (« Autre possibilité » retiré), thème sombre, fonds de carte multiples, vérification GPS et heure avant guidage, recalcul, fin manuelle, avis avec seule la note obligatoire, page sources avec fraîcheur. Faits sans test dédié : jour/crépuscule/nuit, symboles de carte et collisions, fontaines vérifiées. **Manquent** : écran de lancement avec vrai chargement, fin automatique du trajet, écran de fin accueillant, GTFS amélioré, transport public vérifié. Vibrations : retirées avec trace (US-005). | | | | |

## Partie VII — Données et calcul
| § | Exigence | Où / preuve | Vérifié comment | Statut | Manque → suite |
|---|---|---|---|---|---|
| 33 | Audit des sources avec champs | Excel « Couverture des données », SourcesPage | lu | V | — |
| 34 | Fraîcheur distinguée | page sources (dernière vérification, échec gardé) | e2e « sources » | V | — |
| 35 | Fixtures de vérification du calcul | `scripts/trial.ts`, router/trip tests, `ttc-routing-integrity` | 160 tests verts | V | — |

## Parties VIII à XII — Direction créative, polish, techniques, mouvement, carte
| § | Exigence | Où / preuve | Vérifié comment | Statut | Manque → suite |
|---|---|---|---|---|---|
| 36 | Identité reconnaissable, références | rapport Sprint 4 (Claude Doc), DESIGN.md | lu | V | — |
| 37 | Trois palettes, le groupe décide | 3 directions comparées ; Adam a choisi A le 15/12 | mémoire du projet | V | choix d'Adam, pas encore du groupe entier → à confirmer au bilan |
| 38 | Un seul système de jetons | DESIGN.md, variables CSS | lu | V | — |
| 39 | 17 principes de polish | `principles.md` A ; critique itération 003 | exécuté | P | principe 7 (zéro barré pour les codes seulement) contre DES-004 rejeté : Atkinson dessine son zéro ainsi → **D**, garder la justification ou changer de police pour les chiffres |
| 40 | 10 techniques UI avancées | `principles.md` B | lu | P | appliquées au cas par cas, non auditées une à une |
| 41 | 20 principes mouvement et UX | `principles.md` C | lu | P | mouvement réduit non testé automatiquement |
| 42 | Carte | `principles.md` D, MapView, légende | critique 003 | P | DES-006 ouvert |

## Partie XIII — Sécurité et vie privée
| § | Exigence | Où / preuve | Vérifié comment | Statut | Manque → suite |
|---|---|---|---|---|---|
| 43 | Programme indépendant, revue de tout le code, modèle de menace | `ttc-security-review`, agent `ttc-security-auditor` | `token-usage.json` : agent jamais lancé ; `docs/security/` absent | M | **premier audit de sécurité jamais fait** → priorité du prochain sprint |
| 44 | 14 scénarios, liste de non-régression | scénarios dans le skill | lu | P | jamais exécutés ; 5, 7, 8, 14 « sans objet » à justifier par écrit |
| 45 | Données personnelles (CNIL) : finalité, stockage, durée, suppression | skill (section vie privée), schéma Supabase avec RLS | lu | P | pas de registre de traitement ; comptes non configurés |
| 46 | Signalements de la communauté | page Signaler, règles dans le skill | lu | NV | Supabase non configuré : rien à tester côté serveur |
| 47 | Sécurité continue | CodeQL, Dependabot, secret scanning, permissions des workflows déclarées | fichiers lus | P | pas de tests de permissions base de données ni de revue des scripts tiers |

## Parties XIV à XVI — Accessibilité, qualité, tests, score
| § | Exigence | Où / preuve | Vérifié comment | Statut | Manque → suite |
|---|---|---|---|---|---|
| 48 | WCAG 2.2 AA visé ; manuel + automatique ; lecteur d'écran | axe sur chaque page, 2 thèmes, 200 % | e2e exécutés | P | aucun vrai lecteur d'écran ; mouvement réduit non testé |
| 49 | Relecture de tout le français | revues ponctuelles | — | P | aucune passe complète (préfixe COPY vide) |
| 50 | Performance mesurée (LCP, INP, CLS), réseau lent, hors ligne | — | registre : aucune entrée PERF | M | → mesure de référence avant tout changement visuel |
| 51 | Matrice navigateurs et tailles | 1280 et 320 en e2e ; balayage Sprint 4 | coverage-matrix | P | Firefox et WebKit absents du conteneur ; aucun vrai téléphone |
| 52 | Critères Étant donné / Quand / Alors | Excel (125 critères) | lu | V | — |
| 53 | Régression visuelle | captures avant/après manuelles (`apercu/`) | lu | P | pas de comparaison automatique |
| 54 | Revue croisée « J'aime / Je m'interroge / Et si » | relecteur neuf (itération 001) | rapport | P | jamais de revue croisée humaine |
| 55 | Grille de qualité pondérée et prouvée | — | cherché | M | → grille avec preuves, poids à valider par le groupe |
| 56 | Portes de publication | `ttc-release-check` (12 portes), garde | exécuté (itération 003) | V | portes 9 (performance) et 10 (visuel) jamais réellement mesurées |

## Parties XVII à XIX — Plan, livrables, règles
| § | Exigence | Où / preuve | Vérifié comment | Statut | Manque → suite |
|---|---|---|---|---|---|
| 57 | Phase 1 découverte | itération 000, liste de tâches du 17/12 | registre | V | — |
| 58 | Phase 2 entretien du groupe | banque de questions | doc | P | réponses attendues |
| 59 | Phase 3 audit complet | itérations 001–003 (personas, design, calcul) | registre | P | sécurité, performance, copie jamais audités → `/ttc-audit` |
| 60 | Phase 4 cycles Design Thinking | — | — | P | voir §13–22 |
| 61 | Phase 5 direction créative | Sprint 4 | rapport | V | — |
| 62–64 | Phases 6–8 mise en œuvre, validation, répétition | itérations 001–003 | registre | V | — |
| 65 | DSC et backlog, 8 statuts | Excel Sprint 4 et Suivi | lu | P | 8 statuts → bilan de sprint |
| 66 | Canevas final du cours | — | cherché | M | entretiens réels nécessaires ; préparer un plan d'action pour l'équipe |
| 67 | Traces pour la soutenance | registres, captures avant/après, critères | lu | P | pas de recherche réelle ni de solutions rejetées regroupées |
| 68 | 24 livrables par itération | rapports 001–003 | lus | P | manquent : grille (19), performance (18), audit sécurité (17) |
| 69 | CLAUDE.md permanent | CLAUDE.md | relu, complété ici (publics, préférence/contrainte, déclencheurs par domaine) | V | — |
| 70 | Équipe produit rigoureuse, pas de refonte prématurée | CLAUDE.md, ce fichier | — | V | — |

## Partie XX — Personas persistants et cycles (§71–96)
| § | Exigence | Où / preuve | Vérifié comment | Statut | Manque → suite |
|---|---|---|---|---|---|
| 71–72 | Skills demandés, regroupés | tableau du README | lu ; validé par Adam le 17/12 | V | — |
| 73 | Identités stables | `PERSONA-<BESOIN>-NN` | panel | V | — |
| 74 | Mémoire persistante dans le dépôt | journaux + `agent-memory` | persona revenu en 002 et 003 | V | structure adaptée (pas de `profile.md`/`findings.json` séparés) |
| 75 | Registre des problèmes, statuts | `issue-register.json` + script | script exécuté | V | — |
| 76–78 | Cycle en 10 étapes ; passes A/B/C ; regard neuf | `ttc-improve-cycle`, `ttc-persona-test` | itérations 001–003 | V | — |
| 79–80 | Trois niveaux ; choix des personas par impact | `impact.mjs`, `impact-map.json` | exécuté | V | — |
| 81 | Conflits entre personas | `ttc-persona-test` | lu | P | peu exercé |
| 82 | Constats → tests automatiques | e2e ACC-001, UX-001, UX-003… | tests verts | V | — |
| 83 | Couverture, pas nombre d'agents | `coverage-matrix.json` | lu | V | — |
| 84 | Caveman interne seulement | `.claude/skills/caveman` | lu | V | — |
| 85–87 | Jetons : contexte minimal, modèles, mesures réelles | `token-usage.json` (9 exécutions mesurées) | lu | P | usage de la conversation principale non mesurable en cloud (limite dite) |
| 88–89 | Arrêt ; pas de développement circulaire | règles d'arrêt ; règle §89 ajoutée ici | lu | V | — |
| 90–91 | Indicateurs ; rapports compacts | `status.mjs`, gabarit | exécuté | V | — |
| 92 | Commandes, hooks bornés | 10 commandes, 2 hooks | tests | V | — |
| 93 | Héritage entre sprints | registres, `next_action` | lu | V | — |
| 94 | Contester quand c'est trop coûteux | CLAUDE.md, skills | — | V | — |
| 95 | Démontrer le système | itérations 001–002 | registre | V | — |
| 96 | Philosophie | — | — | V | — |

## Partie XXI — Méthode de revue d'Adam (§97–105)
| § | Exigence | Où / preuve | Vérifié comment | Statut | Manque → suite |
|---|---|---|---|---|---|
| 97 | Installation seule, référence courte liée aux skills | `methode-revue-adam.md` ; liens depuis improve-cycle, persona-test, fresh-reviewer, sprint-review | diff de cette branche | V | — |
| 98 | Cinq questions, relecteur neuf isolé | méthode A1 ; agent `ttc-fresh-reviewer` | essai à blanc écrit | P | à exercer au premier vrai cycle |
| 99 | Vraie tâche à Lyon, tableau des situations | méthode A2 | lu | P | Saint-Jean → Fourvière : RTE-003 « à re-tester » |
| 100–101 | Où va l'information ; relier texte et rue | méthode A3–A4 | essai à blanc 2 | P | premier vrai cycle |
| 102 | Question → amélioration (contre-exemple avant de coder) | méthode A5 ; improve-cycle | lu | P | premier vrai cycle |
| 103 | Apprendre des corrections : prédictions, notes | `product-review-notes.md` (3 prédictions R-001) | fichier | P | comparaison après la réponse d'Adam |
| 104 | Jusqu'à 5 cycles puis rendre la main | improve-cycle « One cycle or a batch » | essai à blanc 4 | P | premier lot demandé par Adam |
| 105 | Tester la méthode | `essais-a-blanc/2026-12-18-recuperation.md` | 5 cas | V | voir le fichier pour ce qui a tourné ou non |

## Partie XXII — Récupération et entretien de fin de sprint (§106–112)
| § | Exigence | Où / preuve | Vérifié comment | Statut | Manque → suite |
|---|---|---|---|---|---|
| 106 | Réconcilier, tableau de couverture, doublons | ce fichier | — | V | — |
| 107 | Grill Me à chaque fin de sprint, outil réel dit, états | sprint-review étape 7 ; méthode B1–B3 ; états dans les notes | essai à blanc | P | validation réelle = premier vrai bilan de sprint |
| 108 | Laisser Adam se faire un avis d'abord | méthode B4 | essai à blanc | P | idem |
| 109–110 | Cartes de décision, suivre la réponse | méthode B5 | essai à blanc | P | idem |
| 111 | Transformer ses réponses, comparer les prédictions | méthode B6 et C | essai à blanc | P | idem |
| 112 | Vérifier la passation | `essais-a-blanc/2026-12-18-recuperation.md` (7 cas) ; test `review-state` | tests exécutés + essais écrits | P | 2 cas seulement exécutés automatiquement ; l'entretien en direct reste à valider |

## Partie XXIII et section 14 — Méthode permanente (§113–126, 24/12)
| § | Exigence | Où / preuve | Vérifié comment | Statut | Manque → suite |
|---|---|---|---|---|---|
| 113 | Comprendre la personne, base de connaissances sourcée | `docs/research/knowledge-base.json` (KB-001…007) ; agent ttc-persona-tester | ronde R-004 (6 personas) | P | le réseau refuse la plupart des sites : aucune entrée ajoutée pendant la ronde |
| 114 | Scénarios dynamiques, matrice tournante | prompts de la ronde R-004 (une variable par persona) | ronde R-004 | P | matrice `scenarios` à ajouter à coverage-matrix.json |
| 115 | Observation : 11 questions, constat en 8 points | agent ttc-persona-tester | rapports R-004 | V | — |
| 116 | Cause racine, au moins deux options | champs `root_cause`, `alternatives` (issue-register) | 30 entrées R-004 | V | — |
| 117 | Désaccord structuré | éclaireur d'idées (contradictions), rapport de lot | ronde R-004 | P | — |
| 118 | Carte des compétences, outils gratuits | methode-partie-xxiii.md ; fast-check intégré | tests de propriétés | V | Stryker, Storybook écartés (raisons écrites) |
| 119 | Questions de routage | methode-partie-xxiii.md ; ttc-routing-auditor | rapport auditeur R-004 | V | — |
| 120 | Contrôles d'ingénierie, mesure avant/après | methode-partie-xxiii.md | banc, tests | P | Lighthouse avant/après pas relancé pendant R-004 |
| 121 | Lot de 3 tours, réconcilier, pas de chevauchement | methode-partie-xxiii.md ; ttc-improve-cycle | ronde R-004 | V | — |
| 122 | Évaluer les évaluateurs | `agent_evaluation` (iteration-010) | fin de ronde R-004 | P | — |
| 123 | Apprendre d'Adam : prédictions, leçons, Grill Me | product-review-notes.md | R-003 close, R-004 ouverte | P | entretien R-004 |
| 124 | Planification étudiée, jamais activée sans accord | methode-partie-xxiii.md | — | P | proposition dans le rapport R-004 |
| 125 | Rapport consolidé en français | message de fin de ronde | — | P | — |
| 126 | Section 14 : source unique, index, commandes courtes, consignes, historique, contrôle de dérive, file, essais contrôlés | README, consignes.json, methode-historique.md, work-queue.json, status.mjs, tests/methodology.test.ts | tests exécutés | P | les essais « nouvelle session » et « Continue » avec un agent neuf restent dépendants de l'environnement |

## Les manques qui comptent le plus (§1–70)
1. **Sécurité jamais auditée** (§43–47) : pas de modèle de menace, 14 scénarios jamais
   joués, pas de registre des données personnelles.
2. **Performance jamais mesurée** (§50, porte 9) : aucun chiffre LCP, INP, CLS.
3. **Aucune recherche réelle** (§14–15, §66–67) : pas d'entretien, pas de registre de
   preuves ; les personas restent au niveau de preuve 1.
4. **Pas de grille de qualité** (§55) ni de régression visuelle automatique (§53).
5. **Accessibilité sans vrai lecteur d'écran ni mouvement réduit testé** (§48, §51),
   Chromium seulement ; besoins des personnes aveugles absents des données (§25).
