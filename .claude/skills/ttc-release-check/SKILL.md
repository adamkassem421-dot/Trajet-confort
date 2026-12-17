---
name: ttc-release-check
description: Quality gate before a merge to main or a deploy of Ton Trajet Confort. Use for /ttc-release-check, before asking Adam to publish, or when someone wants to merge.
---

# ttc-release-check — the gate (merges quality-gate and release gates)

Output: a table gate | result | evidence, then « Prêt à proposer à Adam » or « Bloqué : … ».
Passing the gate does **not** authorise the merge: Adam decides on a decision card,
then the command is run as `TTC_RELEASE_APPROVED=1 <command>` (the hook blocks it otherwise).

| # | Gate | How | Pass when |
|---|---|---|---|
| 1 | Types | `npx tsc --noEmit` | 0 errors |
| 2 | Unit | `npx vitest run` | all pass |
| 3 | E2E | `CHROME_PATH=/usr/bin/google-chrome npx playwright test --trace off` | all pass; skips listed with reason |
| 4 | Accessibility | axe in e2e on every page, both themes, 200 % zoom | 0 violations; manual checks listed as not done |
| 5 | Registers | `node scripts/ttc/check-registers.mjs` | OK; no Critical open; High open only with Adam's written acceptance |
| 6 | Retest debt | `node scripts/ttc/status.mjs` | no "Ready for retest" older than one iteration on a High |
| 7 | Routing | ttc-routing-integrity bench | numbers unchanged or each change explained |
| 8 | Security | `npm audit --omit=dev`, `grep -r service_role dist/`, no `.env` tracked | no high/critical advisory unexplained; no secret |
| 9 | Performance | lab check on home and results | LCP ≤ 2,5 s, CLS ≤ 0,1 (lab) |
| 10 | Visual | screenshots 320/390/1280, light/dark, vs previous release | differences intended |
| 11 | Copy | French only in the UI, no placeholder, no English credit left untranslated where avoidable | reviewed |
| 12 | Docs | Excel sprint tab, USER-STORIES.md, DESIGN.md updated if touched | done, MoSCoW unchanged unless Adam said so |

Never mark a gate passed that was not run. "Non exécuté" is a valid result.
