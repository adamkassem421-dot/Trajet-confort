---
name: ttc-retest
description: Retest issues marked "Ready for retest" and guard against regressions. Use for /ttc-retest, after a fix lands, or at the start of a cycle.
---

# ttc-retest — targeted retest + regression guardian

## Inputs
Issue ids (default: every "Ready for retest" from `node scripts/ttc/status.mjs`).

## Workflow
1. For each id, read its register entry only: `acceptance_criterion`, `tests`, `affected_personas`, `found_by`.
2. Automated part: run the listed tests (`npx playwright test --trace off -g "<ID>"`,
   `npx vitest run -t "<ID>"`). A test that never failed before the fix is supporting
   evidence, not verification.
3. Human-like part: send the persona who found it (ttc-persona-test, returning mode,
   pass A) with just the ids. If that persona is unavailable, a different persona
   that shares the need may verify; the fixer never verifies their own fix.
4. Regression pass (B): the same persona replays the journeys in its journal's
   "Working" lines that touch the changed areas.
5. Update the register:
   - pass → "Verified resolved" + `last_verification {iteration, by, evidence}`;
   - partly → stays "Ready for retest" or goes "Planned", with a `notes` line saying what remains;
   - fail → "Reopened" + `regression_history` entry `{iteration, what}`.
6. `node scripts/ttc/check-registers.mjs` must print "Registers OK".

## Converting findings into tests
Each confirmed issue gets one automated check named with its id (e2e title or
vitest `describe`), asserting the acceptance criterion, not the implementation.
If it cannot be automated (real screen reader, real phone), say so in `tests`.

## Stop
All ids processed, or the budget is spent (record the rest as still "Ready for retest").
