# Méthode de revue d'Adam et entretien de fin de sprint

Source : prompt maître consolidé, parties XXI (§97–105) et XXII (§107–111). Le texte
complet est gardé hors du dépôt public (`/mnt/project-files/ttc/brief/`) ; l'index des
112 sections et leur état sont dans [`brief-coverage.md`](brief-coverage.md).
Ce fichier est la seule référence de la méthode. Les skills renvoient ici au lieu de la
recopier :
- `ttc-improve-cycle` (partie A, lots de cycles, prédictions),
- `ttc-persona-test` et l'agent `ttc-fresh-reviewer` (les cinq questions),
- `ttc-sprint-review` (partie B, l'entretien),
- les décisions et leçons vont dans [`product-review-notes.md`](product-review-notes.md).

Tout est en français pour Adam. Les simulations sont étiquetées « évaluation assistée
par IA ». Rien ici n'autorise une fusion, une publication ou un changement de priorité.

---

## A. Revue produit : poser les questions qu'Adam pose (§98–102)

### A1. Partir de là où l'utilisateur part (§98)
- Suivre d'abord les contrôles existants : `status.mjs`, périmètre, budget.
- Le relecteur neuf reste indépendant. Il reçoit seulement l'objectif, la situation de
  départ et la version. Il ne reçoit ni les problèmes connus, ni les corrections
  prévues, ni les goûts d'Adam, ni les réponses des autres relecteurs, tant qu'il n'a
  pas noté ses propres observations.
- Ouvrir le site qui tourne. Regarder le premier écran avant de toucher à quoi que ce
  soit, puis faire la tâche sur un écran de téléphone, et sur ordinateur si utile :
  lancement, accueil, profil, recherche, résultats, détail. Noter la version, la taille
  d'écran et la preuve. Si le site ne tourne pas, le dire : lire le code ne montre pas
  ce qui s'affiche.

Les cinq questions, dans l'ordre :
1. **Qu'est-ce que je remarque en premier ?** Couleurs, lisibilité, hiérarchie, action
   qui paraît la plus importante. Est-ce que je comprends à quoi sert le site et par où
   commencer ?
2. **Qu'est-ce que j'essaie de décider maintenant ?** Une décision par écran. De quoi
   ai-je besoin pour faire le pas suivant ?
3. **Qu'est-ce qui m'a fait hésiter ?** Option manquante, mot inconnu, avertissement
   caché, détail inutile, repère visuel trompeur, action difficile à annuler.
4. **Qu'est-ce que je m'attendais à voir changer ?** Changer un seul réglage, prédire
   le résultat, vérifier. Revenir en arrière, modifier, relancer la recherche.
5. **Qu'est-ce qui m'est venu d'autre ?** Suivre une question inattendue posée par
   l'écran, noter ce qui l'a déclenchée. Si rien de neuf, le dire.

Pour chaque observation importante : le fait visible, la conséquence humaine possible,
et le contrôle qui pourrait prouver que l'interprétation est fausse. Noter aussi ce qui
marche déjà.

### A2. Faire une vraie tâche à Lyon (§99)
- Lieux publics couverts par le réseau. Jamais l'adresse d'Adam.
- Tâche de départ conseillée : **Saint-Jean → Fourvière**. Lire d'abord RTE-003 dans le
  registre et vérifier le comportement actuel avant de conclure sur une ancienne entrée.
- Trajet ordinaire d'abord. Garder départ, arrivée et heure fixes, changer un seul
  réglage. Puis combiner des besoins qui peuvent se contredire, seulement ceux utiles à
  l'objectif et au budget.

| Situation | Question | Preuve à garder |
|---|---|---|
| Première visite | Trouver, créer, modifier, réutiliser un profil sans comprendre les pentes ? | première action, libellés, détours, valeurs gardées après réouverture |
| Fatigué aujourd'hui | Demander moins d'effort pour ce trajet et voir ce qui change ? | avant/après, explication, préférences permanentes inchangées |
| Fauteuil manuel, puis fatigué en plus | Repérer le passage bloquant ou comprendre pourquoi aucun trajet ne convient ? | contrainte, segment, qualité de donnée, alternative si elle existe, continuité jusqu'à l'arrivée |
| Personne âgée, texte agrandi | Comparer deux trajets à 200 % et retrouver la même sélection ? | coupures, focus, défilement, erreurs, état gardé |
| Femme ou adolescent seul la nuit | Où l'éclairage est documenté, absent ou inconnu ? Que vérifier avant de partir ? | heure, source, couverture, mises en garde visibles, texte équivalent |
| Voyageur aveugle | Préparer, comparer, corriger une erreur, comprendre le trajet sans la carte ? | ordre du clavier, noms, annonces, vrai lecteur d'écran si disponible |
| Écran dense difficile à supporter | Avoir une réponse courte et atteindre tous les détails de façon prévisible ? | éléments en concurrence, avertissements cachés, boutons d'ouverture, focus au retour |

Penser au temps, à l'autonomie, à l'énergie et à l'incertitude de la personne. Ne pas
parler pour tout un groupe. Un voyageur aveugle peut utiliser un lecteur d'écran, la
dictée ou autre chose : tester chaque outil à part quand il existe. L'arbre
d'accessibilité ne prouve pas que le guidage vocal a marché. Ne jamais déduire ni
demander un diagnostic. Séparer : retours réels, preuves techniques, observations
synthétiques, hypothèses de design. Ne jamais inventer un ressenti, un entretien ou une
citation.

### A3. Quelle information va où (§100)
Pour chaque élément de l'écran de résultats : **si je le cache, quelqu'un pourrait-il
choisir un trajet qu'il aurait évité ?**
- **Visible** : le choix, le compromis principal, la contrainte décisive, l'incertitude
  critique, l'action suivante. Des raisons courtes quand aucun trajet ne convient.
- **Facile à ouvrir** : où est le passage difficile, les alternatives, les autres
  comparaisons, « Pourquoi ce trajet ? ».
- **Déplacer ou retirer** : les répétitions et les chiffres décoratifs qui ne changent
  aucune décision. Les formules restent dans l'Excel « Paramètres et méthodes ».

Test inverse : si la vue simple laisse quelqu'un demander « Où est le passage dur ? »
ou « Ce réglage vaut-il aussi demain ? », remettre la réponse là où on en a besoin. Un
écran plus court n'est pas une preuve d'amélioration.
Français de tous les jours pour les besoins (« Je préfère éviter les montées », « Je
ne peux pas prendre d'escaliers ») ; garder la différence préférence / contrainte
stricte ; garder les réglages chiffrés quand il le faut ; ne jamais transformer une
phrase en nouveau seuil sans l'accord de l'équipe.

### A4. Relier l'explication à la vraie rue (§101)
- Un passage difficile doit pouvoir être situé, mesuré et compris. Tester un repère
  commun entre le texte et la carte (style, symbole ou motif de ligne, libellé, moyen
  au clavier de localiser le segment). Le texte seul doit donner l'essentiel.
- Une pente maximale sur tout le trajet ne situe pas une pente. Ne surligner que ce que
  les données par segment prouvent. Distinguer pente en %, distance et dénivelé.
- La nuit : éclairage connu, absence documentée, couverture inconnue. Un commerce n'est
  dit ouvert que si la donnée couvre l'heure choisie. Ne jamais déduire la sécurité ou
  la fréquentation de l'éclairage ou des horaires. Une couche manquante devient une
  proposition avec la donnée qu'il faudrait, pas une invention.

### A5. Transformer une question en amélioration (§102)
Relier d'abord à un problème du registre et à une user story ; sinon, garder une
proposition à part. Puis, dans les registres existants :
1. conditions de départ, action, résultat observé, preuve de reproduction ;
2. la décision devenue plus difficile, qui est touché, une autre explication plausible ;
3. le plus petit changement réversible, et une personne ou une tâche qu'il pourrait gêner ;
4. une condition de réussite et un contre-exemple **avant** de coder ; garder un test
   qui échoue ou une capture de référence quand c'est possible ;
5. seulement dans une tâche produit autorisée : corriger sur une branche de revue,
   tester le scénario et le contre-exemple, puis vérification indépendante (partie XX).

Corrections simples et réversibles dans le périmètre : on les fait. Promesse du
produit, règles, périmètre, coût, collecte de données ou choix de design important :
une question concrète à Adam, avec une recommandation et la conséquence de chaque option.

### A6. Lots de cycles (§104)
- `/ttc-improve-cycle` = un cycle borné par défaut.
- Lot seulement si Adam le demande explicitement : au plus min(5, sa limite, budget plus
  strict). Budget global noté avant de commencer, jamais remis à zéro. Cycles l'un après
  l'autre dans la même session, sans appel récursif.
- Chaque cycle a une raison distincte (vérifier la correction, la confronter à un autre
  persona, un problème nouvellement vu, une régression). Une entrée de registre par
  cycle réel. « Objectif atteint » se juge par un contrôle qui n'est pas celui du
  correcteur (test écrit avant la correction et vu en échec, persona, vérificateur) ;
  sinon on s'arrête quand même, avec la correction « à revérifier ». Arrêt anticipé dès
  que l'objectif est atteint, que les preuves
  s'épuisent, que le budget est dépensé ou qu'une décision est nécessaire. Ne pas
  dépenser les cycles restants en finitions.
- Dernière correction sans re-test indépendant : « à revérifier ». Interruption : noter
  la dernière étape faite et le budget restant.
- **Un seul bilan en français par lot** : version, cycles utilisés et raison d'arrêt,
  avant/après, ce qui a échoué ou reste inconnu, régressions, lignes de sprint
  proposées, une tâche courte qu'Adam peut essayer sans connaître la réponse attendue,
  coût mesuré s'il existe, décision demandée s'il y en a une.
- Excel : via `ttc-sprint-review`. Garder identifiants, formules, historique,
  priorités. Si le classeur n'est pas disponible, donner des lignes prêtes à coller et
  dire que l'Excel n'a pas changé. Adam et l'équipe clôturent le sprint.

---

## B. Entretien de fin de sprint avec Adam (Grill Me, §107–111)

### B1. Quand (§107)
- À la fin de **chaque sprint** : après la mise en œuvre, les re-tests indépendants et
  un résultat que l'on peut regarder. Aussi quand Adam demande le bilan d'un lot ou dit
  « on fait le bilan du sprint », « bilan », « revue de sprint ».
- Sprint sans écran qui marche (recherche, docs, build cassé, travail inachevé) :
  l'entretien porte sur les preuves réelles, les décisions et les limites. Jamais
  d'écran inventé.
- Pas d'entretien après chaque cycle interne.
- Un rapport, un questionnaire sans réponse ou « lance telle commande » ne suffit pas :
  l'entretien commence dans la conversation et attend les réponses.

### B2. Par quel outil (§107)
Ordre : `mattpocock-skills:grill-me` s'il est invocable ; il a
`disable-model-invocation: true` et renvoie vers `grilling`, donc Claude appelle
directement `mattpocock-skills:grilling` (l'outil sous-jacent) ; si aucun des deux
n'est installé dans la session (greffon de compte, pas dans le dépôt), suivre le
protocole B3–B6 ci-dessous, qui suffit seul : le contenu de l'entretien est le même
quelle que soit la voie, l'outil n'apporte que la discipline des tours. Dire à Adam quelle voie a été prise.
Aucune installation globale. Adam n'a pas à se souvenir d'une commande.
Le même raisonnement s'applique au travail de Claude : la décision prise, ses
hypothèses, la preuve contre, qui peut être désavantagé, quelle réponse change la
suite. Les faits observables, Claude les vérifie lui-même ; à Adam, on demande le
jugement, l'expérience, les priorités, les compromis.

### B3. États de la revue (§107) — dans `product-review-notes.md`
`prête pour la revue d'Adam` → `en attente de retour` → `décisions confirmées` →
`clôturée par l'équipe`. Ils sont distincts et ne changent pas les schémas des
registres. La ligne « Question ouverte » garde la question en cours : une nouvelle
session reprend là (`status.mjs` l'affiche). Le silence ne vaut jamais accord.

### B4. Laisser Adam se faire un avis d'abord (§108)
1. Avant de lui montrer quoi que ce soit : jusqu'à 3 prédictions datées (§103) dans
   `product-review-notes.md`. Elles ne vont pas dans le brief du relecteur neuf.
2. Donner une version à regarder (lien ou chemin d'aperçu local), le numéro de version
   et **une tâche courte en français**, sans le chemin prévu, la réponse attendue ni ce
   que Claude pense être faux. Sans aperçu : montrer les vraies preuves et dire quelle
   interaction manque. Les avertissements essentiels restent visibles.
   Une correction non revérifiée reste montrable, avec l'étiquette « à revérifier »
   visible dans le bilan ; on ne retarde pas la revue pour elle.
3. Exemple, seulement si ce parcours a vraiment été testé sur cette version (sinon,
   prendre une tâche du tableau A2 qui l'a été, et le dire) :
   > J'ai préparé la version de revue [version et lien]. Sur ton téléphone, imagine que
   > tu pars de Saint-Jean vers Fourvière et que tu es plus fatigué que d'habitude.
   > Essaie de choisir un trajet qui te convient aujourd'hui.
   > À quel moment as-tu hésité pour la première fois, si tu as hésité ? Tu peux
   > simplement me dire ce que tu voyais à ce moment-là.
4. **S'arrêter et attendre.** Si Adam a déjà réagi spontanément à cette version, partir
   de sa réaction et sauter la tâche. S'il veut les constats tout de suite, les montrer
   et noter que sa réaction a été guidée.

### B5. Rendre la contestation facile (§109–110)
- Après sa première réaction : le bilan court (A6). Pour chaque changement important :
  avant/après réel, tâche touchée, user story ou problème, l'intention, ce qui a changé,
  ce qui a échoué, ce qui reste improuvable, comment le reproduire. Au moins une limite
  ou un compromis crédible quand il y en a un ; ne jamais en fabriquer.
- Puis des **tours courts en français** sur la décision ouverte la plus lourde. Une
  question si elle commande la suivante ; jusqu'à trois si elles sont indépendantes.
  Attendre la réponse entre deux tours ; reconstruire les questions restantes à partir
  de la réponse ; sauter ce que les fichiers, les tests ou ses réponses ont déjà réglé.
- Une petite carte par décision :
  - **Repère** — l'écran, le bouton, le segment, la capture ou la tâche échouée à regarder ;
  - **Mon choix** — ce qui a été changé et pourquoi ;
  - **Point faible** — l'inconvénient le plus plausible, qui est touché, preuve ou incertitude ;
  - **Question** — une décision précise ; proposer une alternative, garder l'ancien
    comportement, ou une réponse avec ses mots ;
  - **Ma recommandation** — après qu'Adam a pu réagir ; facile à répondre en un mot.
- Une question de première impression reste ouverte, sans recommandation. Ne pas mettre
  d'avis dans sa bouche. Il peut contester, demander une démonstration, refuser les
  deux options. S'il demande « pourquoi ? » : montrer la preuve et les limites, sans
  supposer qu'il veut un changement et sans rien modifier.
- Si sa préférence enlèverait une information critique ou gênerait une autre personne :
  expliquer le conflit et proposer un test.
- Suivre la réponse, pas une liste. Exemples conditionnels, jamais tous par défaut :

| S'il dit… | Question suivante, après avoir regardé l'écran réel | Ce qu'on apprend |
|---|---|---|
| « C'est trop chargé. » | « Sur cette capture, quelle information as-tu dû chercher pour choisir le trajet ? » | encombrement, mauvaise hiérarchie ou information manquante |
| « Je ne vois pas où ça monte. » | « J'ai indiqué la pente dans le résumé. Sur la carte, quel passage pensais-tu devoir vérifier ? » | localisation, vocabulaire ou donnée peu fiable |
| « Je veux plus de couleurs. » | « Sur cette portion, qu'est-ce que la couleur devrait te permettre de distinguer immédiatement ? » | le sens voulu ; tester un équivalent en texte et motifs |
| « Je ne trouve pas mon profil. » | « Depuis l'accueil, où as-tu essayé d'appuyer en premier ? » | l'emplacement avant de renommer |
| « Je ne suis pas rassuré la nuit. » | « Sur ce trajet, quelle indication t'a fait hésiter entre les deux parcours ? » | donnée d'éclairage manquante, présentation, attente de sécurité non couverte |
| « C'est bien. » | « Qu'est-ce que tu voudrais absolument garder si on simplifie encore cet écran ? » | ce qui doit survivre ; accepter « rien d'autre » et s'arrêter |

  Branche type (hypothétique) : « trop de détails » → demander ce qu'il cherchait. «
  Où commence la montée » → vérifier les données par segment ; si elles existent,
  comparer un segment nommé relié à la carte avec le résumé actuel ; sinon, expliquer
  la limite et demander comment formuler l'incertitude. Ne pas lui faire choisir une
  couleur pour un segment que les données ne situent pas. « Je n'ai pas trouvé le
  bouton » → hiérarchie visuelle et ordre du focus ; ne pas cacher des informations
  de trajet parce que la première plainte parlait de densité.
- Finir par une occasion de signaler un oubli, sur le travail ou sur la méthode.
  Arrêter quand les décisions sont prises, qu'il reporte un point ou qu'il demande
  d'arrêter. Une question refusée = « reportée ». La revue reste reprenable.

### B6. Transformer ses réponses (§111)
1. Relire les décisions proposées en français simple : garder, corriger, revenir en
   arrière, étudier avec de vraies personnes, reporter. Chaque changement accepté reçoit
   une condition testable et un contre-exemple. Demander **une fois** de confirmer
   l'interprétation. Une préférence pour un écran ne devient pas une règle générale.
2. Après confirmation seulement : mettre à jour l'historique des décisions (mémoire
   `decisions.md`), le registre des problèmes et les lignes Excel proposées. Garder le
   constat d'origine, la preuve, le statut, la user story et la priorité. Clôture du
   sprint, accord sur le backlog, autorisation de coder et accord de publication sont
   quatre choses distinctes. Une décision qui demande toute l'équipe devient une
   question de groupe (`ttc-group-interview`) laissée ouverte.
3. Comparer les prédictions avec ses commentaires : ce qui était prévu, raté, contredit,
   sans réponse ; la question à ajouter, revoir ou retirer. S'il n'y a pas de leçon
   durable, le dire. Note courte et sans donnée privée dans `product-review-notes.md` :
   jamais de conversation brute, de santé ou de trajet personnel.
4. Au sprint autorisé suivant : rejouer une leçon dans un autre contexte, chercher un
   contre-exemple, revérifier la tâche d'origine. Suivre si le même échec revient, si
   une correction a créé une régression, si Adam a dû répéter le même retour. Les goûts
   d'Adam ne sont pas des preuves d'utilisateurs réels ; un accord ne prouve pas une
   amélioration.

---

## C. Apprendre des corrections d'Adam (§103)
Format des notes dans `product-review-notes.md`, seulement pour une décision qui compte
ou un oubli :

| Champ | Contenu |
|---|---|
| Contexte | version, tâche, écran, besoin, lien vers le problème |
| Prédiction | ce que Claude pensait qu'Adam relèverait, écrit avant la revue |
| Retour | ce qu'Adam a dit ou décidé, paraphrasé fidèlement |
| Issue | confirmée, contredite, ratée, sans réponse |
| Leçon | une question à poser la prochaine fois, quand elle s'applique, une exception |
| Contrôle | une autre situation qui révélerait une généralisation abusive |

Une instruction directe vaut dans son périmètre. Une préférence déduite reste une
hypothèse jusqu'à confirmation. Le silence = sans réponse. Une plainte sur un écran
chargé n'autorise pas à cacher une contrainte fauteuil ; un goût pour des couleurs de
carte n'autorise pas à se reposer sur la couleur seule. Si Adam revient sur une
décision, garder la raison et marquer l'ancienne consigne « remplacée ». Ne jamais
réécrire une prédiction après avoir vu la réponse.

---

## D. Essais à blanc (§105, §112)
Cas hypothétiques, hors des statistiques réelles (registres, personas, totaux de
sprint). Résultats du dernier passage : `docs/quality/essais-a-blanc/`.
