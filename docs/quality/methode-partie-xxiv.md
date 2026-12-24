# Partie XXIV : partir du problème vécu (Adam, 24/12)

Complète `methode-partie-xxiii.md` et sa section 14 ; ne remplace rien. Mêmes limites : 3 tours par lot,
budget convenu, User Stories validées, aucune fusion ni publication sans la carte d'Adam.
Consigne tracée : C-024 (méthode) et C-025 (contrôle des outils) dans `consignes.json`.

## But
Une personne prépare, comprend et suit un trajet adapté, même pressée, fatiguée, inquiète, avec une aide
technique ou un plan qui change. Chaque lot doit pouvoir dire : ce qui lui posait problème, ce qui est
devenu plus facile, la preuve, ce qui reste à vérifier.

## Au démarrage d'une session (C-025)
- Ne contrôler que ce qui a changé, les outils nécessaires au lot et les points encore incertains.
  Bilan complet seulement si l'environnement change fortement ou si Adam le demande.
- Pour chaque outil important, séparer : prévu, présent, disponible ici, utilisé pour cette tâche,
  résultat vérifié. « Non vérifié » si on ne sait pas. La présence d'un fichier ne prouve pas l'usage.
- Outil exigé absent : le nommer, dire l'impact et l'alternative réellement utilisée.
- Inventaire de référence : `docs/quality/outils-etat.md`.

## Avant un lot
Relire le dernier bilan, le dernier rapport « Ce que les agents ont fait », les réponses d'Adam et les
décisions récentes. Vérifier séparément la version testée, les fusions et la version en ligne. Reprendre
la liste « à retester » par identifiant et retester sur la version de référence avant de la modifier.

## Tour 1 : observer le problème
1. Une fonctionnalité, sa User Story, une phrase : la personne, sa situation, ce qu'elle veut réussir,
   ce qui rendrait le trajet inutilisable. La réussite est définie avant d'ouvrir le code.
2. Premier testeur : une mission réaliste, sans le bouton attendu, le défaut connu ni la solution.
   Un second testeur peut reproduire le défaut connu.
3. Suivre la tâche de bout en bout ; noter le premier endroit où il faut deviner, mémoriser, revenir,
   ressaisir ou choisir sans comprendre. Tester retour, interruption et erreur. Noter ce qui marche.
4. Faire varier un facteur à la fois (premier passage ou retour, taille du texte, clavier, luminosité,
   fatigue, donnée absente), puis une combinaison réaliste si utile. Pas tout le panel pour un contrôle.
5. Pour chaque difficulté : action exacte, résultat observé, preuve, impact possible. Séparer ce qu'une
   vraie personne a dit, ce qu'un test démontre et ce qu'un agent suppose. Cause incertaine : écrire ce
   qui départagerait deux explications.
6. Ordre : contrainte perdue, trajet impraticable, blocage ; puis mauvaise décision ; puis irritant.
   Un obstacle grave pour un seul profil reste prioritaire. Plusieurs agents ne prouvent pas une fréquence.

## Tour 2 : comprendre, comparer, corriger
- Cause d'abord : calcul, données, choix oublié, formulation ou organisation de l'écran.
- Solutions existantes : réutiliser les recherches du projet ; si le réseau le permet, une référence
  reconnue et un service comparable, avec URL, date, observation réelle et limite. Sinon le dire.
- Compétences : celles de `.claude/skills.ttc-lock.json` réellement chargées ; « règle reprise » + source
  quand une règle tierce est appliquée sans exécuter l'outil.
- Comparer l'existant, une correction minimale et, si le choix compte, une seconde approche : bénéfice,
  qui peut y perdre, comment le vérifier. Essayer d'abord de retirer, rapprocher ou reformuler.
- Branche de revue, solution la plus simple ; contraintes strictes, confidentialité, état ponctuel contre
  profil permanent préservés ; aucun seuil ni priorité changés sans décision.

## Tour 3 : refaire la même tâche et mesurer
- Même tâche, mêmes données, même appareil, même profil, sur les deux versions ; un seul facteur change.
  Puis un autre profil qui pourrait y perdre.
- 2 ou 3 mesures choisies avant la correction (tâche réussie sans aide, contrainte gardée, retours,
  ressaisies, obstacle bien situé, reprise au bon endroit). Un clic de moins ne compense jamais une
  information perdue ; le temps d'un robot n'est pas une compréhension humaine.
- Vérification par quelqu'un qui n'a pas écrit la correction ; test de non-régression si possible.
  Un contrôle automatique ne remplace pas VoiceOver ou NVDA. Compréhension incertaine : préparer une
  courte tâche neutre pour de vrais utilisateurs.

## Cas à appliquer au fil des lots
PERS-012 « Je vois mal », GUIDE-005 « Je suis bloqué », RTE-015 effort limité et ombre, nuit et poussette
(différences compréhensibles au choix et au guidage ; un commerce ouvert ne prouve ni fréquentation ni
sécurité).

## Présentation à Adam
Détails techniques dans les registres. Grill Me : d'abord la version testable et une mission courte sans la
réponse, attendre sa première réaction, puis un bilan sur les 3 problèmes principaux (voulait, bloquait,
preuve avant, référence ou compétence, modification, résultat après, limite), captures côte à côte, liens.
Une question précise à la fois sur un vrai arbitrage ; comparer aux prévisions ; leçon confirmée → test.
Son silence n'est jamais un accord. Pour chaque compétence utilisée : « J'ai utilisé X pour vérifier Y.
J'ai observé Z. Voici ce que cela a changé et la preuve. » Résultat négatif ou incertain : le dire.
