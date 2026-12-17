---
name: ttc-routing-integrity
description: Check that routes are correct, honest and stable — hard constraints, detour caps, distinctness, coverage honesty, data freshness — on a fixed bench of Lyon trips. Use when src/core, profiles or data change, or for /ttc-audit routing.
---

# ttc-routing-integrity

## Bench
- `npx tsx scripts/trial.ts` (fixed Lyon trips × profiles, prints length, time,
  climb, steepest slope and its source, stairs, score, coverage, warnings).
- The Excel tab « Banc d'essai 17-12 » (8 trips × 8 modes) is the reference grid;
  rerun the same trips after any routing change and diff the numbers.
- Unit tests: `tests/router.test.ts`, `trip.test.ts`, `effort.test.ts`, `compare.test.ts`.

## Invariants (each one is, or must become, a test)
1. Wheelchair need: no step, ever (`rollingConstraints`); missing data on a hard
   constraint is allowed but penalised and flagged « à vérifier » with the segment.
2. Slope limits follow the arrêté du 15/01/2007 defaults (5 %; 8 % ≤ 2 m; 12 % ≤ 0,50 m), user-adjustable.
3. Detour cap: a gentler route never costs an unbounded detour (Adam: « pas +2 km pour une pente plus douce »).
4. Up to 3 routes, genuinely distinct (overlap rule; RTE-002 tracks the breaches).
5. Every option shown in the form changes the calculation or says it does not (RTE-001).
6. Coverage never counts an estimated value as documented (RTE-005); score only when coverage supports it.
7. Works marked « circulation interdite » are avoided or flagged on the recommended route (RTE-004).
8. No walking solution → public transport proposal, not an empty screen (RTE-003 for Fourvière).
9. Data freshness: each source shows its date; nightly/weekly builds green.

## Workflow
Run the bench before and after; any change of a number must be explained by the
change made. Unexplained differences are issues (prefix `RTE-`). Never tune
weights to make a demo trip look good.

## Limits
Elevation for some segments is estimated (LiDAR coverage, esplanades); say so.
