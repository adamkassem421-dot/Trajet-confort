# Journal PERSONA-PARENT-HEAT-01 (persona de synthèse, évaluation assistée par IA, pas une recherche utilisateur)
Parent avec poussette et deux enfants qui marchent, forte chaleur. Téléphone 390×844, une main, thème clair.
Les identifiants PH-x sont provisoires : l'orchestrateur attribue ceux du registre.

## iteration-010 (R-004 tour 1, découverte)
Conditions : 15/07/2027 15 h, météo simulée ressenti 32 °C (main et worker), première visite, géocodeur simulé ; Tête d'Or et Part-Dieu ajoutés en fixture locale.
Parcours : accueil guidé poussette + bancs ; Bellecour→Terreaux, Terreaux→Croix-Rousse, Tête d'Or→Part-Dieu ; résultat, choix, comparaison, Pourquoi, détails, carte, guidage sans GPS, heure, profil.
Fonctionne : 4 questions courtes avec « Ce que nous avons compris » ; poussette = sans escaliers, 1,40 m, pavés évités ; météo affichée ; détails « Sur le chemin » (eau, bancs, toilettes, réserve sur les fontaines) ; choisir « Plus ombragé » ; pas de débordement horizontal.
Ouverts :
- PH-1 High : été 32 °C, le trajet mis en avant est à 10 % d'ombre, celui à 28 % est replié ; la phrase « les rues ombragées passent devant » n'est pas tenue.
- PH-2 High : résultat et guidage muets sur eau / bancs / ombre ; Tête d'Or→Part-Dieu : aucun point d'eau, 670 m sans banc, vus seulement dans Détails.
- PH-3 High : Terreaux→Croix-Rousse poussette : trajet par défaut à 25 % de pente, alternative 16 % pour 1 min de plus, repliée.
- PH-4 Medium : points d'eau et bancs comptés mais jamais situés.
- PH-5 Medium : aucune aide sur l'heure de départ par forte chaleur.
- PH-6 Low : « 1 minute supplémentaires », « 1 toilettes publiques (1 accessible…) ».
Hypothèses : durée avec enfants sous-estimée (4,2 km/h) ; « ombre » = arbres seulement, pas dit sur la carte résultat ; besoin d'eau / ombre absent des questions d'accueil et de « Pour ce trajet ».
Non testé : carte avec tuiles et équipements (tuiles bloquées), GPS en marche, hors ligne, interruption.

## iteration-010 (R-004 tour 3, returning, évaluation simulée)
Conditions : 15/07/2027 15 h, météo simulée 32 °C (contrôle à 18 °C), poussette + bancs, 390×844 clair. Preuves : evidence/iteration-010/PERSONA-PARENT-HEAT-01/tour3/.
Parcours : accueil guidé ; Bellecour→Terreaux, Terreaux→Croix-Rousse, Tête d'Or→Part-Dieu ; résultats, détails, comparaison, choix, Pourquoi, guidage sans GPS, rechargement.
Tenu : TRUST-005 (texte Été conforme, plus de bouton l'été), RTE-008 (15 % mesuré ; 25 % « estimé, à vérifier »), UX-024.
Fonctionne : guidage repris à la même étape ; comparaison lisible ; pas de débordement.
Ouverts : PH-2 (eau / bancs absents de la carte résultat) ; nouveau : à 32 °C le trajet mis en avant Terreaux→Croix-Rousse monte à 15 % / 91 m (11 % / 82 m à 18 °C), trajet 11 % non proposé ; nouveau Low : « court passage (0 m) ».
Non retesté : PH-4, PH-5 ; carte avec tuiles ; GPS.
