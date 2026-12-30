# Journal PERSONA-NIGHT-TEEN-01 (persona synthétique, évaluation IA, pas de la recherche utilisateur)
Lycéenne 17 ans, rentre seule à pied la nuit. 390x844 sombre, une main, batterie faible.
Mémoire entre itérations ; les constats chiffrés sont des observations simulées.

## iteration-010 (R-004 tour 1, fresh, horloge 26/12 0 h 30)
Testé : Bienvenue, 4 questions (première visite, localStorage vide), accueil (note de nuit, saison), Bellecour → Croix-Rousse avec et sans « rues fréquentées et éclairées », détails, pourquoi, comparaison, guidage sans GPS, rechargement pendant guidage, signaler, sources.
Marche bien : invité en 1 geste, « Passer et chercher un trajet », note « Il fait nuit », « Un passage éclairé n'est pas une garantie de sécurité », guidage sans GPS à gros boutons, trajet retrouvé sur l'accueil après rechargement, type « Rue sombre la nuit » dans Signaler.
Ouverts (pas encore d'id, voir rapport iteration-010) :
- N1 « rues fréquentées » : aucune donnée de fréquentation, jamais dit (High)
- N2 70 m sans éclairage : ni rue ni position (High)
- N3 trajet de nuit par escaliers et passages (Thiaffait, Donat, impasse) sans alerte d'isolement (High, accès de nuit = hypothèse)
- N4 option rues éclairées cachée, absente des 4 questions ; la note de nuit ne la propose pas (Medium)
- N5 alternative sans portion sombre : la carte résultat ne le dit pas (Medium)
- N6 guidage perdu après rechargement, étape non reprise (Medium)
- N7 pas de partage d'arrivée ni numéro d'urgence (Low, proposition)
Hypothèses : passages/traboules fermés la nuit ; rechargement hors ligne non concluant.
Non couvert : guidage avec GPS, lecteur d'écran, réseau lent, axe.
Recherche web : bloquée par le proxy (403) ; seule base KB-001/004/005 utilisée.

## iteration-010 (R-004 tour 3, returning, évaluation simulée)
Conditions : 26/12 0 h 30, sombre, une main, 390×844 (+320 et texte 200 % pour le message), météo simulée. Preuves : evidence/iteration-010/PERSONA-NIGHT-TEEN-01/tour3/.
Parcours : bienvenue, invité, 4 questions, Passer, réglages du jour, Bellecour→Croix-Rousse avec/sans options, détails, Pourquoi, guidage sans GPS, rechargement, Signaler, axe (0 violation sur résultats).
Tenu : TRUST-006, TRUST-008 (détails), PERS-010, GUIDE-004 (N1, N2, N4, N6 réglés pour ce que j'ai vu ; N3 en partie).
Non tenu : DES-011 à 200 % (message sur « Trouver mon trajet »).
Ouverts : guidage muet sur portion sombre et passages (nouveau) ; TCL proposé à 0 h 30 sans dire si le métro circule (nouveau) ; carte résultat muette sur les passages ; N5 ; N7.
Hypothèses : passages fermés la nuit ; métro arrêté à cette heure (non vérifié).

## R-007 (30/12, live 98749a7, 390x844 sombre, horloge 02/01 0 h 30, évaluation simulée)
Mission: Terreaux -> Croix-Rousse seule; aussi Bellecour, Saint-Jean, points Thiaffait/Donat (géocodeur simulé).
Held: PERS-010, TRUST-010 (22 h-5 h, aussi heure saisie), GUIDE-004 (3 réglages gardés), UX-022.
Partial: TRUST-008 (rue nommée « Rue d'Algérie » ok, passage Mermet signalé; « voie sans nom » x2 non situable).
Open: alerte parc sans nom ni distance; « À voir » propose des traboules à 0 h 30; carte résultat muette sur l'éclairage.
Not tested: GPS, réseau lent, batterie, lecteur d'écran.
