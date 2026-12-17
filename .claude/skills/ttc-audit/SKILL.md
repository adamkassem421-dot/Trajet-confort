---
name: ttc-audit
description: Whole-app audit of Ton Trajet Confort across product, accessibility, design, routing, security, performance and copy, feeding the issue register. Use for /ttc-audit, at sprint start, or when Adam asks "what is wrong with the site".
---

# ttc-audit — the wide sweep (level 3, sprint start or end)

An audit is expensive. Run it once per sprint, not per change; use
ttc-improve-cycle for everything in between.

## Workflow
1. Inventory: list routes/screens from `src/ui/pages`, features from
   `docs/USER-STORIES.md`, open issues from the register. Note what has no test.
2. Dimensions, each by its skill, each writing to the same register:
   | Dimension | Skill / tool | Prefix |
   |---|---|---|
   | Accessibility (WCAG 2.2 AA / RGAA) | axe via harness + persona BLIND/LOW-VISION/COGNITIVE | ACC |
   | Design and map | ttc-design-review | UX |
   | Routing honesty | ttc-routing-integrity | RTE |
   | Security, privacy, community | ttc-security-review | SEC / PRIV / COMM |
   | Performance | Lighthouse-style lab check: LCP ≤ 2,5 s, INP ≤ 200 ms, CLS ≤ 0,1 (lab numbers, say so) | PERF |
   | Copy (French) | read every visible string: plain, consistent verbs, no jargon, no English | COPY |
   | Product fit | user stories × evidence level (ttc-design-thinking scale 1–5) | PROD |
3. Personas: impact picks are replaced by a panel sample covering every
   `feature_area` once, plus one fresh reviewer and a cross-persona review.
4. Deduplicate, set severity (Critical: blocks a task or endangers; High: wrong
   or misleading result; Medium: hard but possible; Low: friction/taste).
5. Report: counts by severity and dimension, top 5 with evidence, what was not
   checked. Update the coverage matrix.

## Never
Claim compliance. An automated pass is "aucune violation détectée par axe sur N écrans".
