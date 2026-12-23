---
name: ttc-design-review
description: Review the interface against the Urban Explorer identity, the 17 polish rules, 10 craft techniques, 20 motion/UX principles and map rules. Use for /ttc-design-review or before any visual change ships.
---

# ttc-design-review — polish, craft, motion, map (merged)

Merges the requested ttc-ui-polish, ttc-advanced-ui-craft, ttc-motion-design and
the cartography review. Rules are in `references/principles.md`; tokens and
identity in `docs/DESIGN.md`. The third-party design skills (impeccable,
design-taste-frontend, ui-ux-pro-max, gsap-*) are pinned in `.claude/skills.ttc-lock.json`
and installed by `node scripts/ttc/install-skills.mjs`. Adam requires them on every
site iteration (22/12): use them, and list in the report which ones changed what.

## Inputs
Screens or areas (default: those from `node scripts/ttc/impact.mjs`), themes, widths.

## Workflow
1. Build + preview, then capture each screen at 390×844, 1280×800 and 320×640,
   light and dark (`scripts/ttc/browser.ts` `shot`, `overflow`, `axe`).
2. Walk `references/principles.md` top to bottom. For each rule, one line:
   `rule | applies to | ok / issue / n.a. | evidence (screenshot path or selector)`.
   A rule that does not fit the component is "n.a.", not a forced change.
3. Each "issue" becomes a register entry (prefix `UX-`, or `ACC-` if it fails WCAG),
   kind "issue" if it hurts a task, "proposal" if it is taste.
4. Fixes respect DESIGN.md tokens; a new token needs a written reason in DESIGN.md.
5. Before/after shots go to `/mnt/project-files/apercu/<iteration>/` (not the repo).

## Hard floor (never traded for looks)
Focus ring visible in both themes; text ≥ 4.5:1 (lime #c5f36d never as text on
cream); targets ≥ 24 px (44 px for primary); no sideways scroll at 320 px and 200 %
zoom; nothing essential conveyed by motion or colour alone; `prefers-reduced-motion`
honoured; French copy professional and plain.

## Stop
All rules walked for the scoped screens; findings registered. Do not redesign
outside the scope; a redesign is a sprint decision for Adam.
