# Journal PERSONA-WHEELCHAIR-MANUAL-01/journal.md
Synthetic AI-assisted evaluation, not user research.
Fresh mode.

## iteration-003
Scope: welcome 4 steps, Mon espace, mode fauteuil, search Bellecour->Croix-Rousse, 390x844.
Working: step 4 checkbox « Je me déplace en fauteuil roulant »; mode fauteuil defaults pente 5 %, largeur 1,4 m, marches « Impossible pour moi »; search gives « Pas de trajet à pied adapté » + TCL accessible (C13, 29 min) + 3 assouplissements opt-in.
Open: fauteuil mode hidden in welcome step 3 and planner (Afficher unchecked by default) -> hypothesis; no cap on descent for chair users beyond welcome checkbox; no max continuous slope-length setting.
Hypothesis: strict constraint respected (no walking route) - good.

## iteration-004
Scope: 390x844, Saint-Jean -> Fourvière with chair profile (welcome step 4), tired-today, change one choice.
Conditions: touch phone, light, keyboard Enter to search; map tiles blank in offline harness.
Working: RTE-003 text path: no walking route, F2 offered (11 min), two sentences name the unknown stretches (25 m at start, 47 m at end) without relaxing; "Plus fatigué" is per-trip ("1 réglage pour ce trajet"), 11->12 min, profile unchanged; trip kept after relax click (same screen, URL #/).
Open: RTE-003 (acceptance met by text; map side not judgeable offline, route line not visible); new: relax button writes profile maxSlope 5->8 permanently, no confirmation/announcement, result unchanged, then offers 11 %; map legend covered by "Revenir à la liste"/"Fond" buttons at 390 px.
Hypotheses: tired flag gives no stated change in results; ttc:personal written lazily (only after a change).

## iteration-010
Returning user, new device (empty storage), guest, "En fauteuil roulant"; winter 28/12 10 h; 1280x800 + 390x844, light.
Journeys: welcome 4 Q, corner edit, skip, Bellecour/Terreaux -> Croix-Rousse (Terreaux stands for Hôtel de Ville), TCL card,
per-trip relax, lift report, guidance Bellecour -> Terreaux (steps + simulated GPS), return "Bon retour".
Working: 4 questions, limits shown and editable; no walking route with stairs once saved; per-trip relax keeps profile and has undo
(iteration-004 open item not reproduced); "Bon retour"; winter note; off-route "Recalculer depuis ma position".
Open: PERS-006 not fixed. New (report): skip after "fauteuil" drops all limits -> route with stairs, 18 %;
own slope 8 % shown but 5 % routed; typing in slope field gives 15 %, summary stays 5 %; reported broken lift ignored by TCL;
no "blocked here" in guidance, step lost on leaving; TCL option has no guidance, direction or walk-leg detail.
Hypotheses: winter ice/cold matters for hands on push rims; backup plan (other line, paratransit) needed at a broken lift.
Not tested: live lift status, real GPS, sunlight, gloves, web sources (proxy refused).

## iteration-010 (tour 3, after fixes)
Synthetic AI-assisted evaluation. 390x844, touch, light, winter night, guest first visit, FR keyboard.
Journeys: welcome 4 Q + exits (keep, logo, hash, back), slope/width edit, Mon profil, planner line,
Bellecour -> Croix-Rousse (TCL C13 / metro C, relax), -> Terreaux (details, guidance reload).
Working: keep-answers button + message (PERS-007 main path); erase 5 type 8 (ACC-004, comma ok in FR);
welcome says 5 % wins (PERS-009); no walking route with stairs; per-trip relax + undo, profile unchanged;
metro C lift warning + tcl.fr link (new); guidance resume at step 2 after reload.
Open: PERS-009 partial: planner "Toujours appliqué ... pente de 8 % au plus" while chair mode routes at 5 %;
Mon profil no notice either. PERS-007 partial: back to welcome then "Chercher un trajet tout de suite"
saves no-limit profile silently; logo/hash exit drops chair, route with 5 stair passages, no notice.
PERS-006 partial: chair deduces 5 % not 8 % (Adam's open choice).
Hypotheses: TCL still lacks direction and walk-leg detail (not retested as defect).
Not tested: live lift status, real GPS, sunlight, gloves, 1280 px this round.

## R-007 (30/12, live 98749a7, 390x844, évaluation simulée)
Mission: Bellecour -> Terreaux (tient lieu d'Hôtel de Ville) en fauteuil, puis -> Croix-Rousse.
Held: PERS-007 (garder, retour+garder, logo), PERS-009 (accueil, planificateur, profil), UX-022, GUIDE-004, TRUST-010.
Partial: TRUST-009 (ttc:launched reste en sessionStorage après effacement; aucune donnée perso vue).
Open: carte résultat ne dit ni marches ni pente; 76 m de départ non qualifiés sur la carte à pied; ligne « Toujours appliqué » dit 8 % puis 5 %.
Not tested: GPS réel, 1280 px, lift.
