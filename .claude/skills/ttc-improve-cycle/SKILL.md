---
name: ttc-improve-cycle
description: Run one bounded improvement cycle on Ton Trajet Confort (impact → personas → fix → retest → registers → report). Use for /ttc-improve-cycle, "next iteration", "improve the app", or after any change that users will see.
---

# ttc-improve-cycle — the iteration orchestrator

Merges the requested iteration-orchestrator, convergence-review, token-budget-manager
and the in-cycle part of quality-gate. One cycle = one entry in
`docs/quality/iteration-register.json`.

## Before anything
1. `node scripts/ttc/status.mjs` (also printed by the SessionStart hook). Read the
   last iteration's `next_action`. Do not re-derive what the registers already say.
2. Read only what the cycle needs: the issue entries it touches, the persona
   journals it will reuse. Never load the whole panel, the whole Excel or all of `docs/`.
   For the master brief, use the index `docs/quality/brief-coverage.md`; never reload
   the whole brief.
3. Product review method (Adam's questions, §97–104): `docs/quality/methode-revue-adam.md`
   part A. Persona and fresh-reviewer briefs use its five questions (A1) and the Lyon
   task table (A2); fixes follow A5 (pass condition and counterexample written before coding).

## Permanent method (Part XXIII, 24/12): read docs/quality/methode-partie-xxiii.md
Adam made it permanent: it applies to every iteration without being asked again.
Short commands (« Continue », « Lance la prochaine itération ») start from the first
unblocked item of `docs/quality/work-queue.json`. Every issue gets `root_cause` and
`alternatives` (≥ 2, one is « keep the current one »). Agents work independently first,
then their conclusions are confronted; no majority vote over accessibility. Agents are
evaluated at the end of each batch (`agent_evaluation` in the iteration entry).

## One cycle or a batch (§104, limit replaced by §121 on 24/12)
One cycle by default. A batch only when Adam explicitly asks for one: at most
min(3, his limit, any stricter budget) rounds (discovery, improvement and challenge,
validation), written in the first iteration entry before starting and never reset.
The former limit of 5 is superseded (consignes.json C-005 → C-011). Cycles run one after another in this session, each with a
distinct reason and its own iteration entry; no recursive calls. Stop early on any
stop rule. One French report per batch (method A6), not one per cycle.
Before Adam sees a result: up to 3 dated predictions in
`docs/quality/product-review-notes.md` (method C), kept out of reviewer briefs.

## The 10 stages
| # | Stage | Tool / skill | Output |
|---|---|---|---|
| 1 | Objective | registers + Adam's last ask | one sentence, written first in the iteration entry |
| 2 | Budget and stop rules | table below | `budget` field set *before* any agent runs |
| 3 | Impact | `node scripts/ttc/impact.mjs` (ttc-impact-review) | level 0–3, areas, personas, tests, issues to recheck |
| 4 | Retest | ttc-retest | statuses of "Ready for retest" issues in scope |
| 5 | Persona passes | ttc-persona-test (returning: A retest, B regression, C explore; plus one fresh reviewer at level ≥ 2) | compact findings blocks |
| 6 | Triage | this skill | register entries: new ids, severity, kind (issue / hypothesis / proposal), duplicates merged |
| 7 | Fix | smallest change that meets the acceptance criterion | code + an automated test per confirmed issue |
| 8 | Verify | tests from impact `run_first`, then the persona retest next cycle | "Ready for retest", never "Verified resolved" by the fixer |
| 9 | Convergence | rules below | continue / stop, with the reason |
| 10 | Record | registers, journals, token runs, `check-registers.mjs` | compact report (template below) |

## Levels and budgets
| Level | When (impact.mjs, orchestrator may override with a written reason) | Agent runs max | Personas |
|---|---|---|---|
| 0 | docs, tests, tooling only | 0 | none |
| 1 | one area, wording or style | 1 | the persona(s) who found the issue |
| 2 | several areas, or any user flow | 2 | owner persona(s) + one fresh reviewer |
| 3 | routing logic, profiles, data, or ≥4 rules and ≥5 areas; sprint end | 4 | impact list + cross-persona review + fresh reviewer |

Per agent run: model `sonnet` for persona and review work, `haiku` only for
mechanical checks (link lists, register lint), the main model for fixes and
judgement. Give each agent only: persona id, scope, the issue ids to retest, the
harness path. Never paste code or whole documents into its prompt.

## Status rules (never bend)
- New → Under investigation → Confirmed → Planned → In progress → Ready for retest → Verified resolved.
  Also: Reopened, Blocked, Deferred, Rejected with justification.
- Changing code moves an issue to "Ready for retest", nothing more.
- "Verified resolved" needs `last_verification {iteration, by, evidence}` and `by` ≠ `fixed_by`.
  Only a persona run, a human, or a test written *before* the fix and seen failing can verify.
- A regression reopens the issue: status "Reopened", add to `regression_history`.
- Never reclassify a user story as done, nor change a MoSCoW priority, silently.

## Convergence and stop
Stop the cycle when any holds, and write which one in `stop_reason`:
- the objective's acceptance criteria all pass and no Critical/High is open in scope;
- the agent-run budget is spent;
- two cycles in a row bring no new confirmed issue and no status change (diminishing returns);
- the same issue was reopened twice: stop, write a root-cause note, ask Adam;
- a fix needs a product decision (threshold, scope, data source): mark Blocked, ask Adam.
Never loop on cosmetic proposals; batch them for the sprint review.
Circular development (§89): before a change that reverses an earlier fix or a
« Rejected with justification » proposal, search the register. If it does, stop and
settle it by measurement, a setting, research or an explicit decision; never flip back
and forth.
A sprint ends with the end-of-sprint interview with Adam (`ttc-sprint-review`), never
with a report alone.

## Report template (≤ 25 lines, French for Adam, compact for agents)
```
Itération NNN — objectif — niveau (calculé X, retenu Y : raison)
Re-testés : ID statut-avant → statut-après (preuve)
Nouveaux : ID gravité titre court
Corrigés (à revérifier) : ID…
Régressions : aucune | ID
Tests ajoutés : …   Contrôles : tsc, vitest n/n, e2e n passés
Agents : n exécutions, jetons mesurés (token-usage.json)
Skills utilisés : skill → ce qu'il a changé à l'écran (ex. impeccable polish → boutons sur une ligne) ; règle des captures non appliquée : laquelle et pourquoi
Arrêt : raison   Suite : next_action
```

## Never
- Deploy, merge to main or push to main. That needs Adam's choice on a decision card
  (the PreToolUse hook blocks it otherwise).
- Present persona output as user research. It is "évaluation assistée par IA".
- Invent token figures, percentages or quotations.
