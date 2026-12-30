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
- Fixed trips (trial.ts, night comparison) miss rare breaks. Also fuzz about 250 seeded random pairs x all presets x day/heat/night, base vs head, and compare: verified and suspected stairs on the best route, `role: 'fastest'` time against the true fastest time, warning flags.
- To claim "no gentler route exists", search with slopes over a threshold marked forbidden on the stored `maxUp` columns (patch a /tmp copy to export `dijkstra`); the router's own gentle search is not proof.
- Attribute a changed route by ablating one rule at a time in a /tmp copy (global flags), and mutation-test new unit tests the same way.
- To isolate one commit's rule, extract base with `git archive` and import both `findRoutes` in one /tmp script, feeding the same graph and inputs; compare best-route edges. Compare `overDetourLimit` on the best route, not "any route" (an alternative can already be flagged and hide it).
- `detour` can be exceeded legitimately when the hard-penalty route (evaluate scale 0, cost minimum) is longer than the ratio cap; recompute it before reporting a cap breach.
- Slope warnings are de-duplicated by text ("Pente à vérifier (street)"): when fuzzing "over limit without à vérifier", match the warning by street name, not by distance, or false breaks appear.
- Comparing cold vs mild routes also triggers the cold-stairs rule; ablate that line in a /tmp copy before blaming the cold time weight.
- To test whether tree shade still steers routes, compare best edges on a graph whose `shade` column is zeroed (no source edit needed).
- Mutation-test in /tmp: copy src + tests and symlink node_modules/public; methodology, review-state and e2e failures there are copy artefacts.
- UI checks: a node script using `createRequire` on the repo's `@playwright/test`, `/usr/bin/google-chrome`, `serviceWorkers: 'block'`, and routed geocode/open-meteo lets you plan arbitrary coordinates; the relief slider's `aria-valuetext` gives per-section slopes.
