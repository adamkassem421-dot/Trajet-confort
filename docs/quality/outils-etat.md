# État des outils de Ton Trajet Confort (contrôle du 24/12/2026, partie XXIV)

État initial noté avant toute réparation. « Non vérifié » = on ne sait pas. Une présence de fichier ne
prouve pas un usage. Preuves : `/mnt/project-files/ttc/evidence/partie-xxiv/` (fichiers du projet).

## Où je travaille
- Claude Code dans une session cloud d'un projet claude.ai (« Ton Trajet comfort »), lancée depuis
  l'application. Variable `CLAUDE_CODE_ENTRYPOINT=remote_projects`.
- Version : `claude --version` répond 2.1.358 ; la variable `CLAUDE_CODE_VERSION` dit 2.1.42. Les deux
  valeurs sont notées ; la première vient de l'exécutable.
- Environnement cloud « Default » (personnel), réseau limité, **aucun script d'installation**.
- Le conteneur est le même depuis le 15/12 (clones datés du 15/12 et du 22/12 dans /tmp). Un nouveau
  conteneur repartirait du dépôt seul.
- La session démarre dans `/home/user`, pas dans le dépôt : `CLAUDE_PROJECT_DIR` n'est pas défini.

## Quatre sortes d'outils
- **Plugin** : un paquet ajouté à ton compte claude.ai (ou à une machine) qui apporte plusieurs skills,
  agents, crochets ou serveurs MCP d'un coup.
- **Skill** : un dossier avec un `SKILL.md` d'instructions que Claude charge quand le sujet s'y prête ou
  quand on tape `/nom`.
- **Agent du projet** : un rôle écrit dans `.claude/agents/*.md` (persona, vérificateur…) que Claude lance
  comme sous-agent ; il vit dans le dépôt.
- **Bibliothèque de tests** : un paquet npm du dépôt (Playwright, Vitest, axe, fast-check) qui exécute les
  tests ; ce n'est pas une fonction de Claude.

Dépend de ton compte : les plugins (frontend-design 1.1.1, mattpocock-skills 1.2.3, superpowers 7.1.0,
vercel 0.58.3) et les skills du compte (xlsx, pdf, docx, caveman, requesting-code-review, find-skills…).
Accompagne le dépôt : les 13 skills `ttc-*` et `caveman` (commités), les 8 agents, `.claude/settings.json`
(crochets), la liste `.claude/skills.ttc-lock.json` (20 skills tiers, installés par conteneur, non
commités) et les bibliothèques npm.

## Tableau
| Outil | Prévu | Présent | Disponible ici | Utilisé (24/12) | Résultat vérifié |
|---|---|---|---|---|---|
| 20 skills tiers de la liste | oui (§6) | 20/20 dans `.claude/skills/` | oui | voir lignes suivantes | 20/20 SKILL.md identiques à GitHub au commit fixé ; licences MIT ou Apache-2.0 |
| install-skills.mjs | oui, « au démarrage » | oui | lancé à la main : « 20/20 présents » | oui, contrôle | aucun appelant : ni crochet, ni script d'environnement |
| Crochet SessionStart → status.mjs | oui | dans `.claude/settings.json` | **non chargé** | non | statut absent du contexte ; lancé à la main |
| Garde de publication guard.mjs | oui | oui ; bloque quand on l'appelle | **non chargée** | non | `git push --dry-run origin HEAD:main` n'a pas été bloqué |
| frontend-design (plugin du compte) | oui | oui | oui | non | appelé plus tôt dans ce fil (sprints précédents) ; pas pour PERS-015 : non prouvé |
| design-taste-frontend (Taste) | oui | oui | oui | non | non utilisé en R-004 ni pour PERS-015 |
| impeccable | oui | oui | oui | non | appelé plus tôt dans ce fil (Sprint 4) ; pas en R-004 ni pour PERS-015 : non prouvé |
| ui-ux-pro-max (+ design, brand, design-system, ui-styling, banner-design, slides) | oui | oui | oui | **ui-ux-pro-max oui** | `search.py` exécuté : critères « Focus Not Obscured » et « Content Jumping » (preuve : ui-ux-pro-max-recherche.txt) ; les 6 autres non utilisés |
| gsap-* (8) | oui | oui | oui | non | aucune animation touchée ; bibliothèque gsap 3.15 dans le code |
| ttc-design-review | oui | oui (commité) | oui | via l'agent designer | seul outil de design exécuté en R-004 et pour PERS-015 ; ses principes reprennent des règles tierces (« règle reprise », `references/principles.md`) |
| grill-me, grill-with-docs | oui | oui (plugin) | **toi seul** (`/mattpocock-skills:grill-me`) | non | `disable-model-invocation: true` ; grill-with-docs = grilling + domain-modeling, tous deux présents |
| grilling | oui | oui | oui, Claude peut l'appeler | non | secours local : protocole B3–B6 de `methode-revue-adam.md` |
| Playwright (bibliothèque) | oui | 1.66.0 | oui (Chrome du conteneur) | **oui** | e2e 127 réussis, 5 ignorés ; démonstration DES-011 |
| playwright-cli (skill) | oui | oui | oui | non | doublon de la bibliothèque pour nos usages |
| Connecteur MCP Playwright | évoqué | aucun | non | non | inutile : la bibliothèque suffit |
| axe (@axe-core/playwright) | oui | 4.14.1 | oui | oui, dans les e2e | aucune violation sur les écrans testés ; pas un essai VoiceOver ou NVDA |
| Vitest | oui | 5.1.2 | oui | oui | 225/225 |
| fast-check | oui | 5.0.1 | oui | oui, dans Vitest | tests/router.test.ts |
| Supabase (skills + supabase-js) | oui | skills et paquet présents | non vérifié | non | variables du dépôt illisibles d'ici (proxy 403) ; comptes encore en démonstration |
| Contrôles défensifs | oui | CodeQL, Dependabot, ttc-security-review, agent ttc-security-auditor | CodeQL oui | CodeQL sur PR 17 | CodeQL vert ; l'agent sécurité n'a **jamais** été lancé (0 run mesuré) |
| Agents du projet (8) | oui | oui | oui | designer (PERS-015) | 33 lancements mesurés au total |
| React Bits | demandé | non | non | non | site refusé par le proxy |

## Démonstration (DES-011, message de confirmation, 320 × 640, texte 200 %)
Version : build local de main 539bc51, identique à la version en ligne.
- Critère (ui-ux-pro-max, exécuté) : l'action principale n'est jamais couverte (« Focus Not Obscured »,
  High) ; ce qu'on lit ne saute pas (« Content Jumping », High).
- Test (Playwright, exécuté) : avant, pendant, après disparition (4,8 s), en haut et après défilement.
- Résultat : le bouton « Trouver mon trajet » n'est jamais couvert et ne bouge pas (0 px). Mais le message
  occupe tout le premier écran (612 px) et, à sa disparition, le champ « Départ » remonte de 629 px et
  sort de l'écran. Nouveau constat DES-013 (Medium, New). DES-011 reste « à retester » par un autre agent.
- Preuves : `demo/mesures.json`, `demo/saut-du-contenu.json`, `demo/comparaison-pendant-apres.png`.

## Réparé ici, et ce qui attend
- Fait : file Q-001 corrigée (17 identifiants), méthode partie XXIV, consignes C-024 et C-025.
- En attente d'Adam (Q-017) : faire tourner install-skills et status au démarrage d'un conteneur neuf ; la
  garde de publication ne protège pas les sessions du projet (la règle reste appliquée à la main et le
  mode automatique bloque aussi les fusions). À vérifier au vrai prochain démarrage.

## Vérifier toi-même
- Plugins et skills du compte : claude.ai → Personnaliser (claude.ai/customize/plugins et /skills).
- Dans Claude Code au terminal, dans le dossier du dépôt : `/skills`, `/plugin` (onglet Installed),
  `/agents`, ou `claude plugin list`.
- Dans ce fil : pas de menu ; demande « inventaire des outils » et je relance les contrôles ci-dessus.
