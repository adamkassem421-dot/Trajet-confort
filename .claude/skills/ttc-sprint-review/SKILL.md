---
name: ttc-sprint-review
description: Close or open a sprint of Ton Trajet Confort — user stories status in the Excel, backlog, evidence, demo script — without silently changing priorities. Use for /ttc-sprint-review or at a release.
---

# ttc-sprint-review

## Inputs
`/mnt/project-files/Trajet_Comfort_User_Stories (2).xlsx` (latest sprint tab +
« Critères d'acceptation », « Couverture des données », « Banc d'essai »), the
registers, `docs/USER-STORIES.md`. Adam's uploads may be older copies: compare first.

## Workflow
1. Back up the workbook to `/mnt/project-files/archives/` with a dated name.
2. For each story: état (Fait / Partiel / À faire / Hors périmètre), what is in
   place, what is missing, the linked issue ids, the evidence level of the need.
   A story is « Fait » only if its acceptance criteria pass (tests or persona
   verification). MoSCoW stays as the group set it; propose changes in a separate column.
3. Recount (Fait/Partiel/À faire/Hors périmètre, Must done) with formulas, recalc, check 0 errors.
4. Backlog for the next sprint: Critical/High open issues, Blocked items needing a
   decision (→ ttc-group-interview), the 2–3 riskiest hypotheses (→ ttc-design-thinking).
5. Demo script for the group: 3 trips that show the sprint's value, with what is
   real data and what is estimated.
6. Deliverables the course asks for (DSC, backlog, canvas, evidence file): update
   only from real material; AI evaluation is labelled as such.

## Output
Updated workbook (same conventions, Arial), a short French summary, the backlog list.
