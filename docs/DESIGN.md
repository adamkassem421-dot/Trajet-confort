# Design system: "Signalétique"

**Subject.** Walking in Lyon for people whose bodies the city's hills and stairs do not fit, and for everyone who wants a calmer walk. **Primary job:** choose, in seconds, a route you can trust, and see why.

**Idea.** The site is dressed like good street wayfinding: a deep petrol panel for the header and the things you follow, signal yellow for "you are here" and for what is chosen, numbers set like the minutes on a pedestrian sign, and a pale limestone ground shared with the map. The world lends only type, colour, density and one signature move. Navigation, forms and controls stay standard web controls.

Product facts and principles live in [PRODUCT.md](../PRODUCT.md).

## Directions considered

| Direction | What it was | Why not, or why |
| --- | --- | --- |
| **Signalétique** (chosen) | Lyon's pedestrian wayfinding: petrol panels, yellow signal, sign numerals | Comes straight from the act of walking and finding your way. Dark panels and big numerals read well outdoors in glare. It gives the comfort score a home (a sign plate) that is not a generic donut. |
| Quais (Rhône and Saône) | River teals and quay limestone, routes drawn like water | The Impeccable concept seed's assigned candidate. Closest to the old teal design, so it would not have been the transformation asked for, and it carries less meaning for constraints and slopes. |
| Relief (topographic) | Contour lines, IGN map tints, elevation everywhere | Slope is the product's core, but contour texture on a working screen becomes a costume and fights legibility. Kept as data only: the relief chart. |

Rejected outright: an editorial serif on cream (a common generated look) and a dark UI with an acid accent (poor outdoors, also a common generated look). No violet anywhere (the old "silk" violet route is gone).

## Tokens (in `src/ui/styles.css`, `:root`)

### Colour

| Token | Hex | Use | Contrast |
| --- | --- | --- | --- |
| `--ground` | `#ECEEE8` | page and map background (limestone) | |
| `--surface` | `#FBFCF9` | cards, inputs, panels | |
| `--sunk` | `#F3F5F0` | facts box, inactive plates | |
| `--line` | `#CDD4CB` | hairlines | decorative |
| `--line-strong` | `#76847D` | input and button borders | 3.8:1 on surface |
| `--ink` | `#13201C` | text, focus ring | 14.4:1 on ground |
| `--ink-2` | `#45534E` | secondary text | 6.9:1 on ground |
| `--placeholder` | `#5D6B65` | placeholders | 5.4:1 on surface |
| `--petrol` | `#0F5C55` | primary action, recommended route, links | 6.7:1 on ground, white on it 7.8:1 |
| `--petrol-deep` | `#0A3F3A` | header, chosen states, comfort plate, guidance panel | white on it 11.8:1 |
| `--balise` | `#F2C230` | signal: chosen dot and tick, "here" markers, focus halo, active nav bar | 7.0:1 on petrol-deep; ink on it 10:1 |
| `--warn` / `--warn-ink` / `--warn-tint` | `#9A5B00` / `#6B3F00` / `#FAEFD9` | "à vérifier", works | warn-ink on tint 7.9:1 |
| `--error` / `--error-tint` | `#B3261E` / `#FBE7E4` | errors | 6.4:1 on surface |
| `--ok` | `#2D6A3E` | documented, compatible | |

**Routes** never rely on colour alone: each has a colour **and** a line pattern on the map, in the cards and in the legend (`src/ui/components/RouteSwatch.tsx`).

| Route | Colour | Pattern |
| --- | --- | --- |
| Le plus adapté | `#0F5C55` | solid |
| Le plus rapide | `#4E5D66` | dashed |
| Autre possibilité | `#2E58A6` | dotted |

**Relief bands** by slope: under 2 % `#B5D0C4`, 2 to 5 % `#5F9A88`, 5 to 8 % `#C27A12`, over 8 % `#8F2D1F`.

**Map** (OpenFreeMap positron, repainted at load in `MapView.tsx`): ground `#ECEEE8`, streets and paths white, parks `#D5E4CD`, woods `#CADCC0`, water `#B6D2D5`, buildings `#DFE2DA`, labels in the site's inks.

### Type

- **Overpass** (700, 800; latin subset): headings, durations, the comfort score, guidance distances. Its letterforms follow highway signage lettering, which is the world of the site.
- **Atkinson Hyperlegible Next** (400, 600, 700): everything else. Drawn by the Braille Institute for low-vision readers. Figures are tabular.
- Scale ×1.25 from a 17 px body: 14.5 / 17 / 21 / 26.5 / 33 / 41.5 px. Body lines under 70 characters. The text-size setting multiplies the root size.

### Space, shape, depth, motion

- Space on a 4 px grid: `--s-1` 4 px to `--s-7` 48 px.
- Radii by role: sign plates 6 px, controls 10 px, cards 16 px, the phone sheet 22 px.
- Two shadows only: `--shadow-1` for resting cards and maps, `--shadow-2` for what floats (chosen route, menus, sheet, main button).
- Motion 150 to 240 ms with one easing. One orchestrated moment: route cards arrive in order (60 ms apart). The comfort number counts up once (GSAP, loaded only when needed). The active nav bar slides in. Everything is off under `prefers-reduced-motion`, including the count-up.

## Signature: the comfort plate

`src/ui/components/Comfort.tsx`. The score sits on a petrol sign plate (`73 /100 confort`). Beside it, a bar shows how much of the route the score rests on: the documented share solid, the unknown share hatched, a tick at the 70 % threshold. Below the threshold there is no number: the plate says "Non noté" and the bar shows why. Screen readers get one sentence that says both the score and its coverage.

## Other components

- **Trip card**: start as a hollow ring, arrival as a petrol square with a yellow centre, joined by a dotted walk.
- **Profile tiles**: pictogram then label; chosen = petrol panel, yellow pictogram and a yellow tick (never colour alone).
- **Route card**: swatch and title (the select button), duration on a plate, times and distance, comfort plate, reasons, facts, relief, points to check, actions. Other routes are tinted down and show less.
- **Relief**: on the chosen route it is a keyboard slider (`role="slider"`, arrows, Home, End, Escape) and responds to pointer and touch; the place looked at shows as a yellow dot on the map and in words under the chart.
- **Phone map**: the map opens full screen with a sheet: switch routes, see the plate, expand for points to check, guidance and the legend. Expanding works with the button, a swipe on the handle, or the keyboard.
- **Header**: petrol panel, a yellow finger-post mark, nav with a sliding yellow bar under the current page (a side bar in the phone menu).
- **Pages**: big Overpass title over a heavy ink rule, then the content.
- **Guidance**: the instruction is a petrol sign, the distance in yellow sign numerals.

## Rules

- Public text in French, sentence case, no arrows in buttons, no eyebrow labels, no middle-dot strings.
- No fabricated data, reviews, figures or claims. The example trip on the first visit is a real computation on the real network.
- Accessibility is checked with axe and keyboard tests; that is not a compliance audit, so the site does not claim RGAA conformity.
- Do not add a third typeface, a second accent, or decorative gradients.
