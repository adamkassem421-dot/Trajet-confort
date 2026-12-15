# Product

<!-- impeccable:product-schema 1 -->

Facts below come from the scoping sessions with the project owner (Adam) and from the repository. Lines marked *(inferred)* were written without a direct answer and should be confirmed.

## Platform

web

## Users

- People who walk in Lyon and Villeurbanne and for whom "the shortest route" is not the right route: wheelchair users, people with reduced mobility or limited stamina, people pushing a pram or pulling a suitcase, and everyday walkers who want a calmer, shadier or better-lit way.
- They use it on a phone, often outdoors and in motion (glare, one hand, interruptions), and on a computer to prepare a trip at home.
- A secondary audience is the Métropole de Lyon and similar public bodies, which the owner hopes may one day adopt or publish the service. *(inferred: hope stated, no contact made)*

## Product Purpose

Find the walking route that suits the person, not just the fastest one, and explain why. The route is computed in the browser on a pedestrian network built from open data, with costs that follow the person's profile (slope, steps, width, works, shade, light, weather). Success means a person with a constraint can trust the suggestion enough to leave the house with it.

## Positioning

- Own routing on open public data (Grand Lyon, OSM, TCL), not re-ranked results from a commercial map service.
- Honest about missing data: a segment without data is labelled "à vérifier" with its exact place, and no comfort score is shown when data coverage does not support one.
- Effort is modelled on published science (Minetti et al. 2002) with explicit formulas, and short steep pieces are told apart from long gentle climbs.
- Free to use, no tracking, works offline once loaded.

## Operating Context

- Phone in the street, sometimes with live guidance; computer at home to plan ahead or for a given arrival time.
- Weather from Open-Meteo, address search from IGN Géoplateforme with an offline fallback, map tiles from OpenFreeMap.
- Public transport (TCL) is offered when no walk fits or when it saves real time.

## Capabilities and Constraints

- Profiles: Quotidien, Fauteuil roulant, Mobilité réduite, Effort physique limité, Poussette / valise, Personnalisé.
- Up to three genuinely distinct routes; hard constraints follow the French 2006 accessibility decree by default (5 % slope, 8 % under 2 m, 10 % under 0.5 m, 1.40 m clear width, 2 cm step), adjustable.
- Departure or arrival time, night mode, weather, works, lifts and TCL alternatives.
- Pages: planner, guidance, profile, report a problem (account needed), account (email magic link, optional), method.
- Stack: TypeScript, React, Vite, MapLibre GL, Web Worker routing, static hosting on GitHub Pages. Zero running cost.
- Public interface stays in French.

## Brand Commitments

- Name: "Ton Trajet Confort".
- Voice: plain, calm, direct French; says what is known and what is not.
- No fake reviews, statistics, partnerships or compliance claims.

## Evidence on Hand

- Real routing results on the real Lyon network (tests in `tests/trip.test.ts`).
- No user testimonials, usage figures or partnerships exist. Do not invent any.

## Product Principles

1. Fit the person before speed.
2. Never hide uncertainty; show where data is missing.
3. Explain every choice in plain words.
4. Work for everyone first: accessibility is the product, not a layer on it.
5. Cost nothing and collect nothing.

## Accessibility & Inclusion

Target RGAA 4.1 / WCAG 2.2 AA. Checked with axe in automated tests; no formal audit has been done, so the site is not claimed compliant. Respect reduced motion, large touch targets (48 px), readable type outdoors.
