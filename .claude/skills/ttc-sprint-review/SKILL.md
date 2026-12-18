---
name: ttc-sprint-review
description: End-of-sprint review of Ton Trajet Confort — prepare Excel rows, backlog and evidence, then interview Adam live in French (Grill Me) and record his decisions, without changing priorities or closing the sprint. Use for /ttc-sprint-review, « on fait le bilan du sprint », « bilan », « revue de sprint », after a batch of cycles, or at a release.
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

7. **End-of-sprint interview with Adam — mandatory** (`docs/quality/methode-revue-adam.md`
   part B). Prepared material above is not the review: the review is a live
   conversation in French that starts in this thread and waits for his replies.
   - Before showing anything: up to 3 dated predictions in
     `docs/quality/product-review-notes.md`; set « Revue en cours » to
     `prête pour la revue d'Adam`.
   - Open with a reviewable build (link or local preview path), its version and one
     short task, without the expected path or answer (B4). Then stop and wait; state
     becomes `en attente de retour`, « Question ouverte » holds the question.
   - After his first reaction: the concise report (A6), then short rounds of decision
     cards Repère / Mon choix / Point faible / Question / Ma recommandation (B5),
     following his answers rather than a checklist.
   - Tool: `mattpocock-skills:grill-me` delegates to `mattpocock-skills:grilling`
     (grill-me cannot be model-invoked); call grilling when it is installed, otherwise
     run the protocol in B3–B6 directly. Tell Adam which route was used.
   - After his answers: read back the decisions once (B6), then update memory
     `decisions.md`, the issue register and the proposed Excel rows; compare predictions
     with his feedback and write the lesson (method C). State `décisions confirmées`.
   - Only Adam and the team close the sprint (`clôturée par l'équipe`). Sprint closure,
     backlog approval, implementation authorisation and release approval stay separate;
     an endorsement is none of them. Team-wide questions go to `ttc-group-interview`.
   - If the conversation stops, the open question stays in the notes; `status.mjs`
     prints it and the next session resumes there.

## Output
Updated workbook (same conventions, Arial) or paste-ready rows if the workbook is not
available (say the Excel was unchanged); the backlog list; then the live interview.
A report on its own does not complete a sprint review.
