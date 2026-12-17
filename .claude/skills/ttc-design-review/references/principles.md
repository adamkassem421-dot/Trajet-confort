# Design rules (from Adam's master prompt §39–42, reworded as checks)

## A. Polish (17)
1. Few alignment lines: shared gutters and content edges; icons, headings, buttons on the same axes.
2. Meta and previews: title, description, Open Graph, share image, favicon, theme-color, manifest — checked on the deployed Pages URL. Hash routes have no per-route preview: do not claim one.
3. Smooth motion: transform/opacity, no layout thrash; aim at the display refresh rate, 24 fps is a floor, not a goal.
4. Coherent hue families: one neutral ramp; semantic hues only for meaning (error, warning, route, info).
5. Buttons on one line when the copy allows, never at the cost of clipping, zoom or overflow.
6. Eased gradients only where useful; check interpolation (OKLCH) for mud.
7. Slashed zero / tabular figures only for codes, ids, figures in tables.
8. Overlapping elements fade as a group; never fade controls, warnings or focus.
9. Selected state stands out by more than colour (shape, weight, marker).
10. Use the design system tokens; new token = written reason.
11. Keep the focus ring, both themes, every control.
12. Nothing scrolls sideways by accident (320 px, 200 %); wide tables and the map have an alternative.
13. No thin small text; no weight under 400 for body, no grey-on-grey.
14. Urgency in words (« Ascenseur signalé indisponible. »), never colour alone, never fake urgency.
15. Viewport units chosen per component (svh/dvh), safe areas, virtual keyboard, toolbars.
16. Tinted, restrained shadows; not on every card.
17. Hanging punctuation and French quotes « » only where quotations really exist.

## B. Craft techniques (10), used only where they help
1. Concentric radii: inner = outer − padding.
2. Alpha borders, but identifiable controls keep 3:1.
3. OKLCH palettes with fallbacks; measure the rendered contrast.
4. OKLCH gradients; inspect midpoints and gamut.
5. Matched icon weight and family; transport and map symbols stay distinct.
6. Masked edges for overflow hints; never over instructions or controls.
7. Blurred icon swaps, restrained, with a reduced-motion version.
8. Dark mode as its own system (tonal elevation), map and route overlays readable.
9. Dynamic viewport: keyboard, orientation, bottom sheet.
10. Multiply blending for decoration only, never on map data, text or warnings.

## C. Motion (12) and UX laws (8)
Animation: squash/stretch, anticipation, staging, pose-to-pose, follow-through,
slow in/out, arcs, secondary action, snappy timing, clear feedback, solid form,
appeal. Where: route calculation, route switch, sheet expand, comfort reveal,
form success, guidance step change, end of trip. Subtle; no bouncing navigation;
safety feedback calm and exact; never block input for decoration.
UX: Fitts (primary actions large and near), larger hit areas, Hick (fewer
choices at once), Miller (group meaningfully, no magic 7), Doherty (feedback
< 400 ms), Postel (tolerant input, strict validation), Jakob (familiar patterns),
frequency of use (common tasks first).

## D. Map
Hierarchy (water, green, buildings, roads, labels); routes distinct by colour
and line pattern; POI collision and zoom visibility; markers readable; controls
reachable; dark and high-contrast variants; style change keeps map state;
attributions kept and in French where the provider allows; a text alternative
(steps, comparison table) for people who cannot read the map; never alter
routing data for looks.
