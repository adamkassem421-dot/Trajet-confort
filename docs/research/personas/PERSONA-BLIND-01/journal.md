# Journal PERSONA-BLIND-01 (synthetic persona, AI-assisted evaluation, not user research)
Personne aveugle, lecteur d'écran, clavier seul, 1280x800.
Format: une section par iteration, 25 lignes max.

## iteration-001
- Journeys (desktop 1280x800, keyboard, a11y tree + live regions): but du site, saisie clavier, resultats Bellecour>Terreaux et Bellecour>Croix-Rousse, comparaison, details, avertissements.
- Working: empty-submit puts focus on Départ [invalid] with aria-describedby error text; skip link, h1 clair, tab order logique, axe 0 violation, focus va sur h2 "2 trajets proposés" apres recherche, tableau de comparaison avec "(le mieux)" en texte, 'Étapes' en texte.
- Open (new, ids to assign by orchestrator): ambiguous duplicate names (Modifier x2, Démarrer x2, Voir les détails x2); recommended route has closure warning only as "! 1 point à vérifier" in card; contradictory slope wording (9 % estimé vs 5 % mesurée).
- Hypotheses open: Escape does not close comparison; selection of a suggestion not announced.
- Not tested: guidage (journey 6), dark theme, text zoom.

## iteration-002
- Conditions: desktop 1280x800, keyboard only, a11y tree + live regions, geolocation Bellecour. Retest ACC-001, ACC-002, TRUST-001, TRUST-002; regression; guidance + "Pour essayer".
- Retest: ACC-001 fixed on cards ("Démarrer : Le plus adapté à vous", "Voir les détails : …"), "Modifier l’heure de départ"/"Modifier le mode"; residual: details panel link still bare "Démarrer". ACC-002 fixed (no "!" in text). TRUST-001 fixed ("1 point à vérifier : chantier"). TRUST-002 slope line fixed ("5 % mesurée ; un passage plus raide est seulement estimé, voir les points à vérifier"); card still says "calculé sur 100 % de données documentées" next to an estimated 9 % passage.
- Working: skip/h1, search -> focus h2 "2 trajets proposés", "Pour essayer" shortcut runs the search, axe 0 on home/results/guidage, "Choisi : Place Bellecour." confirmation text, step nav (Étape suivante/précédente, Terminer le trajet with confirm "Oui, terminer" focused).
- Guidance: step text is in a polite live region (announces instruction on change, without "Étape n sur N"). After "Suivre les étapes sans GPS" focus goes to body (lost). After "Démarrer le guidage" with position 120 m away, focus moves to the "Vous êtes loin du départ" group (good). Entering guidage focuses main#contenu.
- Open: focus lost after "Suivre les étapes sans GPS"; bare "Démarrer" in details; 100 % coverage wording; Escape/comparison and suggestion announce untested.
- Not tested: dark theme, text zoom, real GPS turn announcements, arrival.

## iteration-003
- Conditions: desktop 1280x800, keyboard, a11y tree + live regions. Bellecour>Croix-Rousse (3 trajets) and >Terreaux (2), Mon quotidien, details, criteria, guidance sans GPS, manual end.
- Retest: ACC-001 ok (cards and details "Démarrer : <trajet>"; details link fixed). GUIDE-001 ok (focus on step div after "Suivre les étapes sans GPS"). GUIDE-002 ok (live region "Étape 1 sur 7 / consigne / Sur 210 m"). TRUST-002/RTE-005 ok: "98 % mesuré ou documenté, 1 % estimé", never 100 % beside an estimate; Terreaux 100 % only with "9 % mesurée" and no estimate; plate, card, criteria text agree. RTE-004 ok: list "Points à vérifier": "Chantier : Rue des Capucins (rue fermée aux véhicules, passage à pied non précisé)".
- Working: h2 focus on results, axe 0 on results, manual end: confirm "Oui, terminer" focused, then "Trajet arrêté" group.
- Open (minor, new): card "pente maximale de 22 % au lieu de 18 %" compares measured 22 % to an estimated 18 % (details say "18 % estimée") without saying so; after "Oui, terminer" focus goes to a div "Trajet arrêté" (acceptable).
- Not met: "Un seul trajet proposé" sentence.
- Not tested: dark theme, zoom, real GPS arrival.
