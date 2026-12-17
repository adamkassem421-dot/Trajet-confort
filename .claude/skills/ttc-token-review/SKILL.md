---
name: ttc-token-review
description: Measure and review the token cost of the improvement system (agent runs, skills, context) using real figures only, and propose cheaper settings. Use for /ttc-token-review or when a cycle feels expensive.
---

# ttc-token-review

## Sources of real figures (never estimate in their place)
- Each subagent run: the Agent tool's usage report (`total_tokens`, `tool_uses`,
  `duration_ms`) → append to `docs/quality/token-usage.json` right after the run.
- Local CLI sessions: `/usage` (session totals, split by subagent and skill),
  `/context` (what fills the window), the status line, or OpenTelemetry if Adam enables it.
- Cloud sessions: the main conversation's own usage is not exposed. Write `null`
  and say so; do not back-compute it.

## Review
1. Per iteration: sum of measured agent tokens, runs, findings, verified fixes.
   Ratio worth tracking: confirmed findings per agent run (counts, not percentages
   invented from nothing).
2. Look for waste: an agent that read code before observing; a persona re-reading
   the whole panel; repeated harness lessons (move them to agent memory); a level-3
   cycle for a wording change; a fresh reviewer every cycle at level 1.
3. Levers, cheapest first: narrower scope in the agent prompt; `model: haiku` for
   mechanical checks; fewer personas via impact selection; agent memory for
   harness tips; compact Caveman notes between agents; CLAUDE.md < 200 lines with
   workflows in skills; stop rules in ttc-improve-cycle.
4. Write the result as a line in the iteration report and, when settings change,
   in `docs/quality/README.md`.

## Never
Invent consumption figures or savings percentages. A saving is claimed only by
comparing two measured runs of the same task.
