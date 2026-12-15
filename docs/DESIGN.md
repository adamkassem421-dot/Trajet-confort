# Design notes

**Subject.** Walking in Lyon for people whose bodies the city's hills and stairs do not fit, and for everyone who simply wants a pleasant walk. **Primary job:** choose, in seconds, a route you can trust, and see why.

## Tokens

| Token | Hex | Origin | Use |
| --- | --- | --- | --- |
| ink | `#17242C` | slate roofs at dusk | text, header |
| paper | `#F5F7F7` | morning mist on the Saône | page background |
| rhone | `#0E6E7E` | deep Rhône water | primary action, recommended route |
| silk | `#6B3FA0` | canut silk | alternative route |
| stone | `#56656D` | Lyon limestone in shade | secondary text, fastest route |
| ocre | `#8F5400` | Vieux Lyon façades, darkened for AA | "à vérifier" |
| ok | `#23703F` | park lawns | documented and compatible |

All text pairs reach WCAG AA (4.5:1) on paper; the route lines reach 3:1 against the map.

**Type.** One family: Atkinson Hyperlegible Next, drawn by the Braille Institute for low-vision readers. Scale ×1.25 from a 17 px body: 13.6 / 17 / 21 / 26.5 / 33. Figures are tabular so times line up.

**Layout.** Tool first, no marketing hero: the planner opens straight away. Desktop: a 27 rem column on the left (form, then results), the map fills the rest. Phone: the column comes first, the map is a toggle, because the text list is the accessible source of truth and the map only illustrates it. Text is left-aligned.

**The one bold element.** The relief ribbon: under each route, the shape of the walk drawn as an elevation profile, coloured by steepness, with stairs and "à vérifier" points marked. Everything else stays quiet: hairline borders, no shadows, no gradients.

**Avoided on purpose.** Score donuts, uppercase eyebrows, middle-dot meta strings, arrows in button labels, identical floating cards.
