---
name: ttc-impact-review
description: Work out what a change can break and who must look at it, then track test coverage. Use for /ttc-impact-review, before choosing personas or tests, or when asked what a diff affects.
---

# ttc-impact-review — impact analysis + coverage tracker

## Run
```bash
node scripts/ttc/impact.mjs                  # diff against origin/main
node scripts/ttc/impact.mjs --files a.tsx,b.css   # a planned change, before coding
```
It reads `docs/quality/impact-map.json` (glob → areas, tests, level hint) and
`docs/research/personas/panel.json` (feature_areas), and prints: level, areas,
`personas_first` / `personas_also`, `run_first` commands, e2e grep, and
`issues_to_recheck` (open issues whose areas intersect).

## Read the result
- An unmatched `src/` file forces level ≥ 2: add a rule to `impact-map.json` in the same change.
- Level 3 is computed only for routing/profile/data rules or ≥ 4 rules and ≥ 5 areas.
  The orchestrator may lower it with a reason written in the iteration entry
  (`level_computed` + `level_note`). Never lower a routing change.
- Run `run_first` before anything else; the full suite only at level 3 or before a release.

## Coverage tracker
`docs/quality/coverage-matrix.json`: journeys × {auto, persona, human}, plus
conditions (viewports, browsers, themes, zoom, motion, offline, account states).
After each cycle, write the iteration id in each cell it exercised and keep
`gaps_next` honest. "none" is a valid, useful value. Never mark "human" from an AI run.

## Acceptance
- Every changed file maps to at least one area.
- Every open issue in those areas is listed for recheck.
- The chosen personas cover each changed area at least once (or the gap is written).

## Limits
Glob mapping is coarse: a shared module (e.g. `src/core/summary.ts`) fans out.
When in doubt, read the importers (`grep -rl "from './summary'" src`) instead of guessing.
