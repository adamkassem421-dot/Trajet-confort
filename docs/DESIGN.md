# Design system: "Explorateur urbain" (Sprint 4)

Ton Trajet Confort is a personal city companion, not a medical tool. Everyone can tune a walk to their pace, their wishes and their constraints. The design has to feel warm and personal at home, and stay calm, legible and quick in the street, on a phone, in glare, with one hand.

Previous system ("Signalétique", petrol and signal yellow, v2) is in the git history (`git show 9665b45:docs/DESIGN.md`).

## Directions compared (Sprint 4, §6)

The three palettes of the brief were injected as tokens on the same real screens: home, results and phone home. See `/mnt/project-files/apercu/v3/directions/`.

| Direction | Palette | Verdict |
|---|---|---|
| **A, Urban Explorer** (chosen) | botanical green #176443, lime #C5F36D, cream #FFF9EF, pale green #E5EEDF, plant black #232923, terracotta #B84332 | Green reads as walking, parks and calm. Lime is a clear "the way" marker. Terracotta gives the arrival a warm end point. It is the owner's preference and it holds every contrast pair. |
| B, City Lifestyle | brick red as brand | A red brand fights the meaning of errors and warnings, which this product uses constantly ("à vérifier", works, blocked routes). |
| C, Everyday Adventure | blue as brand | Readable but generic: the same blue as any transit or map app, and it collides with water on the map. |

## Colour roles (`src/ui/styles.css`, `:root` and `:root[data-theme='dark']`)

| Role | Light | Dark | Use |
|---|---|---|---|
| Ground / surface / sunk | #fff9ef / #fffdf8 / #f6f0e4 | #141a16 / #1c241f / #18201b | Page, cards, wells |
| Line / line-strong | #e4dccb / #8a8e80 | #2f3b34 / #74827a | Borders; strong line also for control edges (3:1) and the data coverage bar |
| Ink / ink-2 | #232923 / #4f574d | #eef2e6 / #b5bfae | Text, secondary text (both ≥ 4.5:1 on every ground) |
| Brand / brand-deep | #176443 / #0f4a31 | #7fd3a0 / #245c40 | Primary button, chosen route, links, active nav |
| Accent (lime) | #c5f36d on dark green or dark ground only | same | "The way": end dot of the mark, guidance distance, primary button in the dark theme, focus halo. Never text on cream (contrast too low). |
| Arrive | #b84332 | #ff9c85 | Arrival pin and dot only |
| Warn / error | #8a5a00 on #fcefd2 / #b3261e | #f2c46b / #ff8a80 | Always with an icon or words |
| Routes | best #176443 solid, fastest #3b4a6b dashes, other #b84332 dots | #8ee0ae / #a9b8e0 / #ff9c85 | Shape carries the difference; colour helps. On the night and aerial maps the light-theme routes switch to the dark-theme colours. |

Rules: one primary button per screen. Lime is a marker, not a surface. No gradients as decoration.

## Type (§7)

Specimen: `/mnt/project-files/apercu/v3/directions/typographies.png`.

- **Display: Plus Jakarta Sans (variable).** Titles, durations, buttons, the comfort number. Friendly and geometric, which suits a lifestyle product. DM Sans and Manrope were tested and dropped (too neutral, and Manrope is narrower in bold).
- **Body: Atkinson Hyperlegible Next.** Every sentence, label and figure in text. In the specimen, "Il1" and "0O" are ambiguous in Jakarta, Manrope and DM Sans but not in Atkinson. That matters for street names and times read outdoors.
- Scale: 0.875 / 1 / 1.25 / 1.5625 / 1.953 / 2.441 rem, multiplied by the "Taille du texte" setting (up to ×2). Times use non-breaking spaces ("19 h 34").

## Space, shape, depth, motion

- Space on a 4 px grid: `--s-1` 4 px to `--s-7` 48 px.
- Radii follow hierarchy: plates 8 px, controls 12 px, cards 20 px, the phone sheet 26 px, pills for chips and the nav.
- Borders first; one soft shadow (`--shadow-2`) only for what floats (chosen route, menus, sheet, main button).
- Motion 150 to 240 ms with one easing. The launch screen draws the mark once. The comfort number counts up once (GSAP). Route cards arrive in order. Everything is off under `prefers-reduced-motion`.

## Graphic language

A walk drawn as one curve: a **hollow start ring**, a curved or dotted path, a **filled end point** (lime in the mark, terracotta for the arrival on maps and in the trip summary). The same drawing is the logo, the favicon, the launch screen, the share image and the trip summary.

## Components

- **Home**: greeting ("Bonjour Camille, où allons-nous aujourd'hui ?"), the form, an aside with the 4-question invitation (until answered), sunrise and sunset in Lyon today, saved places, recent trips (opt-in), a real example trip and "Explorer la carte".
- **Form**: start and arrival with a swap; "Partir maintenant" and Mode as one-line settings with "Modifier". The modes for moving with a constraint (pushchair or suitcase, wheelchair, slow walk) are always offered. Permanent needs show as "Toujours appliqué : …". "Pour ce trajet seulement" holds today's state.
- **Results**: the search folds into a one-line summary. Compact route cards: title with line swatch, duration, arrival time, comfort mark (or "Non noté"), points to check, one line in figures, Démarrer and Voir les détails. The comparator and the details open on demand.
- **Comfort mark**: the score with a neutral coverage bar ("Données documentées : 99 % du trajet, 70 % au moins pour noter"). Below the threshold: "Non noté".
- **Map**: five base maps (Standard, Couleur, Nuit, Vue aérienne IGN, Contraste élevé; "auto" picks Nuit after sunset). Pictograms on square plates for transport and round plates for amenities.
- **Guidance**: map beside the panel on a computer, above it on a phone. A large instruction card with the distance in lime. During guidance the map only shows benches, toilets and fountains within 40 m of the route.
- **Mon espace**: identity (first name, avatar colour), display (theme, text size, base map), modes, permanent needs, places and history, data (export, clear).

## Rules

- Public text in French, sentence case, no arrows in buttons, no eyebrow labels.
- No fabricated data, reviews, figures, dates or claims. A missing value is "à vérifier", "inconnu" or "Non noté".
- The name and the avatar never change a route.
- Accessibility is checked with axe, keyboard tests, 200 % text and 7 screen sizes. That is not a compliance audit, so the site does not claim RGAA conformity.
- No third typeface, no second accent, no decorative gradients.
