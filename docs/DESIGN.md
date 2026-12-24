# Design system: « Plan de ville » (revue R-003, 22/12/2026)

Ton Trajet Confort is a city companion for walking and rolling. It should look like a well-made city map and a public service people trust: calm, legible outdoors, one clear answer per screen. Adam rejected the previous look as "AI-made" (cream ground, lime marker, logo on a plate) and chose this direction on a decision card on 22/12.

Previous systems are in the git history: « Explorateur urbain » (Sprint 4, `git show 1aa6804:docs/DESIGN.md`) and « Signalétique » (v2, `git show 9665b45:docs/DESIGN.md`).

## Directions compared (R-003)

The three directions were applied as tokens to the same real screens (home and result, 390 and 1280 px). Captures: `/mnt/project-files/ttc/revue/R-003/pistes/`.

| Direction | Palette | Verdict |
|---|---|---|
| **A, Plan de ville** (chosen) | cool grey ground #f4f6f9, white surfaces, slate ink #172033, cobalt #1f4fc4, route blue #1d5cf2, arrival red #d23a2c | Reads like a city map and a public service. The route is the only saturated line on the map; everything else is quiet. |
| B, Verdure | green brand on white | Closest to the old identity Adam rejected. |
| C, Ardoise et signal | dark slate with a signal colour | Strong, but heavy for long reading and close to generic "dark app" templates. |

## Colour roles (`src/ui/styles.css`, `:root` and `:root[data-theme='dark']`)

| Role | Light | Dark | Use |
|---|---|---|---|
| Ground / surface / sunk | #f4f6f9 / #ffffff / #eceff4 | #0f1520 / #182131 / darker well | Page, cards, wells |
| Line / line-strong | #d9dee6 / #8792a2 | dark equivalents | Borders; strong line for control edges (3:1) |
| Ink / ink-2 | #172033 / #475266 | light equivalents | Text, secondary text (≥ 4.5:1 on every ground) |
| Brand / brand-deep / tint / soft | #1f4fc4 / #173c96 / #e4ebfb / #f0f4fd | #8fb0ff (buttons #8fb0ff on #0f1520 ink) | Primary button, links, active nav, chosen states, deduction boxes |
| Arrive | #d23a2c | | Arrival pin and the end dot of the logo only |
| Warn / error / ok | #8a5a00 on #fcefd2 / #b3261e / #1f7a4a | | Always with an icon or words |
| Routes | chosen route #1d5cf2 solid; other routes #6f7b8e grey | #6f9bff / #9aa6b8 | Only the chosen route is drawn on the planner map. |
| TCL | each line in its official SYTRAL colour (`public/data/<zone>/lines.json`) | same | Line badges and ride legs; walks to and from stops dotted in route blue; stops as white squares with a slate ring. |

Rules: one primary button per screen. No gradients as decoration. Colour never carries meaning alone.

## Type

- **One family: Atkinson Hyperlegible Next.** Titles, durations, buttons and text. It separates "Il1" and "0O", which matters for street names and times read outdoors. Plus Jakarta Sans was removed (fewer requests, one voice).
- Scale: 0.875 / 1 / 1.25 / 1.5625 / 1.953 / 2.441 rem, multiplied by the « Taille du texte » setting (up to × 2). The route duration is the largest figure on the result (2 to 2.5 rem). Times use non-breaking spaces (« 19 h 34 »).

## Space, shape, depth, motion

- Space on one Fibonacci scale (Adam 24/12): `--space-2` … `--space-89` (2, 3, 5, 8, 13, 21, 34, 55, 89 px); no other spacing value. Aliases `--s-1` 5, `--s-2` 8, `--s-3` 13, `--s-4` 13 on phones and 21 from 48rem, `--s-5` 21, `--s-6` 34, `--s-7` 55. Radii 8 / 13 / 21. Exceptions: em margins tied to text, geometric calc() positions.
- Radii by hierarchy: controls 10 px, cards 16 px, phone sheet 20 px, pills for chips and option buttons.
- Borders first; one soft shadow tinted with the ink colour, only for what floats (menus, sheet, main button).
- Motion 150 to 260 ms. Opening animation (CSS only, about 1.3 s, skipped under `prefers-reduced-motion`): the start ring appears, the path draws, the pin drops with a small squash and settles, then the name rises. Chips press to 0.97. GSAP is not loaded: the CSS version weighs nothing.

## Graphic language

A trip drawn as one stroke: a **white start ring with a slate edge**, a **blue S-shaped path**, a **red end pin**. No plate behind the mark. The same drawing is the logo, the favicon, the launch animation and the map pins.

## Components

- **Home**: the form first; on a computer the map fills the right side. Aside: a one-line night note when it is dark (lit streets are favoured), saved places, three recent trips. No sunrise or sunset times, no example trip, no "to test" invitation.
- **Form**: start and arrival with a swap; three option pills (departure time, mode, « Pour ce trajet seulement ») that open one panel at a time. Permanent needs show as « Toujours appliqué : … ».
- **Result**: « Le trajet le plus adapté »: one card with the big duration, one line of reason, relief, points to check, « Suivre le trajet » and « Détails ». Weather chips. Other routes and the comparator fold under « Voir les autres trajets ».
- **Details** (`#/trajet/<n>`): its own screen with the map, why this route, relief and steps, points to check, criterion by criterion.
- **TCL panel**: option choice when a rail option is close in time, steps as buttons (« Rejoignez l’arrêt … », « Prenez le métro C jusqu’à … », « Rejoignez votre destination ») that centre the map; data date shown.
- **First visit** (`#/bienvenue`, opened once on a first visit): three screens. 1, how you move (six tiles), with the deduced strict limits written out at once and editable. 2, chips (benches, avoid stairs, avoid cobbles) and a pace slider. 3, summary, optional first name, « Continuer sans compte » or « Créer un compte ».
- **Account**: until real accounts open, a local demonstration account (pseudo only, labelled « Démonstration », nothing sent).
- **Mon profil** (`#/profil`): identity, rhythm and needs (pace slider), modes, places, account. **Paramètres** (`#/parametres`): language and position, display (theme Automatique / Clair / Sombre, text size, base map), my data.
- **Map**: five base maps; credits bottom-left, clear of the legend.

## Rules

- Public text in French, sentence case, no arrows in buttons, no eyebrow labels. Verbs that suit walking and rolling (« Rejoignez », not « Marchez »).
- No fabricated data, reviews, figures, dates or claims. A missing value is « à vérifier », « inconnu » or « Non noté ».
- The name and the avatar never change a route.
- Accessibility is checked with axe, keyboard tests, 200 % text and several screen sizes. That is not a compliance audit, so the site does not claim RGAA conformity.
- One typeface, one brand colour, no decorative gradients.
