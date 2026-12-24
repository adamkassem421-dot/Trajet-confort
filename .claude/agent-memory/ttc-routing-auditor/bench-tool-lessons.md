---
name: bench-tool-lessons
description: How to run and compare the routing bench, and what scripts/trial.ts does not cover
metadata:
  type: feedback
---

- `scripts/trial.ts` uses `new Date()`, daytime, no weather, no reports, and only quotidien / fauteuil / effort-limite.
  **Why:** a change to night, heat, poussette or report rules shows zero bench diff; a season rule shows a diff that depends on the run date.
  **How to apply:** write extra cases in /tmp that call `findRoutes`/`summarize` with fixed `when`, `light`, weather and reports. To attribute a diff to the season rule, rerun HEAD with `seasonal: false` on each profile and compare with base.
- Throwaway scripts in /tmp that use top-level await must be `.mts` (tsx treats `.ts` there as CJS).
- Base run without touching `.git`: `git archive <ref> src scripts public/data package.json tsconfig.json | tar -x -C /tmp/...`, then symlink `node_modules`.
- To simulate a cost option without editing sources, wrap `CostModel.prototype.evaluate` in the /tmp script.
- `overpass-api.de` was unreachable through the proxy; do not count on live OSM tag checks.
