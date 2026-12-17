# ttc-persona-tester memory
- Scripts: /tmp/*.mts, run `cd /home/user/trajet-confort && npx tsx /tmp/x.mts`.
- Search: pickPlace x2 then focus button "Trouver mon trajet" and Enter (no search button named Chercher); wait 3 s; focus lands on h2#results-title.
- Do not press Enter after pickPlace of Arrivée and again: opens details (focus h3#details-title).
- "Pour essayer" button is disabled until the network loads (~2 s): wait 2.5 s.
- Guidance cannot be opened by direct hash goto; go via results link "Démarrer : <trajet>".
- Guidance: "Suivre les étapes sans GPS" -> step UI; announced() misses the polite live region on first text, read live regions via evaluate('[aria-live]').
- geolocation: context.grantPermissions + setGeolocation (45.7578,4.832) gives "à 120 m du départ" state.
