# AnliQuiz (anciennement PvpMaths)

Application de quiz **tout public** : culture générale de Mayotte (géographie, lieux, histoire et histoire
politique, sciences et découvertes) et maths, en autonomie ou en duel, en famille ou avec n'importe qui grâce à un code de partie.
Les maths vont du CP au niveau expert (10 niveaux, test de placement) ; les questions sur Mayotte ont 3 niveaux.

> **Direction actuelle : un jeu de quiz sur Mayotte, tout public.** Les maths (sauf les calculs sur Mayotte, mêlés au
> thème « Sciences et découvertes »), le casse-tête du jour, l'aventure, les bateaux et l'outil pédagogique (test de
> placement, indices, correction pas à pas, suivi par notion, espace parents) sont masqués par les interrupteurs de
> `frontend/src/features.ts` et `backend/app/features.py`, sans rien supprimer. Les raisons et le tri sont dans [`docs/conception.md`](docs/conception.md).

Deux façons de l'utiliser :

- **En ligne** (interface sur Vercel, serveur sur Render, base Neon, gratuit) : une **PWA** à installer depuis le navigateur sur téléphone,
  tablette ou ordinateur. Rien à lancer à la maison, et les duels marchent à distance.
- **À la maison** : le serveur tourne sur un PC du réseau local (`python run.py`), avec l'app Android
  (APK Capacitor) qui le trouve toute seule.

## Pourquoi pas un simple quiz ?

Un quiz à choix multiples à difficulté fixe ne répond pas au problème : en calcul mental, l'enfant doit
**produire** le résultat (un QCM se devine), et un niveau fixe est soit trop facile, soit décourageant.
PvpMaths garde le côté ludique du quiz, avec quatre différences :

| Mécanisme | Ce que ça change pour l'enfant |
|---|---|
| **Réponse saisie** sur un grand pavé numérique (virgule comprise ; touche « / » pour une fraction, « h » pour une durée en minutes). Les écritures équivalentes sont acceptées : « 3/4 » pour 0,75, « 1 h 30 » pour 90 min, « 28 kg », « 0,50 € » — sauf si elles recopient l'énoncé (« 3/4 » quand on demande 3/4 en décimal) | Il calcule vraiment, il ne devine pas, et n'est pas puni pour une écriture juste. |
| **Difficulté adaptative** par notion (10 niveaux, du CP à l'expert) : 4 réussites d'affilée → niveau suivant + une étoile ; 2 erreurs sur 3 → on redescend | Il reste dans la zone où il réussit environ 3 fois sur 4. |
| **Correction pas à pas** après chaque erreur (retenues colonne par colonne, décomposition, étapes du problème) et **indices progressifs** à la demande | L'erreur devient une leçon, comme quand un parent explique au tableau. |
| **« On le fait ensemble ? »** : après une erreur sur un problème en plusieurs calculs, on le refait étape par étape (chaque ligne de calcul de la correction devient une petite question, deux essais chacune, sans note) | Il refait lui-même le raisonnement au lieu de seulement lire la correction. |
| **Schéma en barres** (méthode de Singapour) : le dernier coup de pouce, puis complet dans la correction. Il est déduit de la formule de la réponse (parties d'un tout, groupes égaux, fraction d'une quantité) | Voir le problème aide à choisir l'opération. |
| **Lecture à voix haute** de l'énoncé (bouton 🔈 ; « 2/3 », « × », « m² » sont dits en mots). Par défaut, la voix française la plus naturelle de l'appareil ; dans *Moi → Voix de lecture*, on écoute chaque voix et on choisit la sienne et la vitesse (lent, normal, rapide). Une voix en ligne sans réseau laisse la place à la meilleure voix hors ligne. Dans l'application Android, c'est le moteur de synthèse d'Android qui lit (module `@capacitor-community/text-to-speech`). **Voix naturelles** : deux voix neuronales [Piper](https://github.com/rhasspy/piper) (Siwis, Tom ; ≈ 64 Mo chacune) se téléchargent une fois depuis le dépôt officiel des voix Piper, puis lisent hors ligne, sur le web comme dans l'app ; voir plus bas | Un enfant qui lit lentement fait quand même des maths. |
| **Questions sous d'autres formes** (une sur trois) : « Quel calcul ? », ordre de grandeur, vrai ou faux, corriger le calcul d'un personnage, donnée inutile, placer un nombre sur une droite graduée (`forms.py`, sans rien écrire dans les TOML) | Choisir l'opération, estimer, vérifier et trier les informations font partie du programme autant que calculer. |
| **Défi du jour** : 5 questions variées une fois par jour (deux sur Mayotte, un calcul mental, une notion de maths fragile, une erreur à revoir), série de jours 🔥, bonus d'XP qui grandit avec la série, badges à 3, 7 et 30 jours | L'habitude de quelques minutes par jour compte plus que de longues séances. |
| **Épaves** : chaque erreur à revoir (les 12 plus anciennes) coule dans l'archipel, à une place fixe dans les eaux déjà explorées. On y navigue, on répond juste : l'erreur est corrigée et l'épave livre son trésor (pièces d'or et XP) | La révision devient une chasse au trésor au lieu d'un menu à part. |
| **Révisions espacées** du cahier d'erreurs : une erreur se révise tout de suite, puis 1 jour plus tard, puis 4 jours après ; à la 3e bonne réponse espacée, elle est maîtrisée et quitte le cahier (une réponse fausse la fait repartir du début). Après la 1re révision, elle revient avec d'autres nombres. Le cahier, le défi du jour et les épaves (qui remontent à leur place le jour venu) ne proposent que les erreurs dont c'est le jour | Revoir au bon moment est ce qui fait le plus retenir ; changer les nombres vérifie la méthode, pas la mémoire de la réponse. |
| **Chantier naval** : les pièces d'or (épaves, défi du jour : 5 + 1 par jour de série, 2 par nouvelle étoile de mission) achètent un plus grand bateau et décorent la coque, la voile et le pavillon, visibles sur la carte et en course. Les bateaux vont de la barque du départ au bateau pirate, et chacun ne se vend qu'après un certain nombre d'îles terminées : barque (gratuite), voilier (40 🪙, 1 île), catamaran (80 🪙, 3 îles), goélette (130 🪙, 5 îles), yacht (200 🪙, 8 îles), bateau pirate (280 🪙, 11 îles). Un profil qui avait déjà terminé une île garde son voilier. | Une récompense à soi, qui ne fait jamais baisser le niveau (l'XP reste à part), et un but qui se voit de loin : naviguer un jour en yacht ou en bateau pirate. |
| **Équipage** : terminer toutes les étapes d'une île recrute son habitant (Gwen la matelote, Inès l'apprentie agricultrice…, +10 🪙) ; il monte sur le pont du bateau et a sa place dans l'écran « Mon équipage » | Un but visible à long terme : finir une île plutôt que papillonner. |
| **Carnet de bord** : après une longue traversée d'une île à l'autre, trois questions sur ce voyage-là : la distance réelle avec l'échelle de la carte, puis au hasard la durée à vitesse constante, l'heure d'arrivée (à choisir parmi quatre) ou l'essence du hors-bord, et enfin l'eau, les biscuits de l'équipage ou le prix du plein (1 🪙 par bonne réponse, 3 carnets payés par jour) | Les maths servent à naviguer : l'échelle et la proportionnalité prennent un sens concret. |
| **Espace parents** (depuis « Ma progression ») : la semaine en un coup d'œil (jours joués, temps de jeu, questions, réussite comparée à la semaine d'avant), les notions classées solides / en progrès / fragiles d'après les 14 derniers jours, les erreurs fréquentes du mois avec des exemples, et des conseils pour la semaine. Imprimable. Fermé par un code parent à 4 chiffres (chiffré sur le serveur, 5 essais puis 5 minutes d'attente) ; « code oublié » ne l'efface qu'au bout de 24 h, et la demande est annulée si quelqu'un utilise le code entre-temps | Les parents voient où aider, sans fouiller dans les statistiques. |
| **Cahier d'erreurs** : chaque question ratée (entraînement, chrono ou duel) est reposée plus tard jusqu'à être réussie | Les points faibles reviennent jusqu'à être acquis. |

### Niveaux de maths : du CP à l'expert

Chaque notion avance sur une échelle de 10 niveaux : CP (0), CE1 à CM2 (1 à 4), 6e (5), 5e, 4e, 3e (6 à 8) et
Expert (9). Le CP existe pour le calcul mental, les doubles et moitiés, les dizaines et unités et les petits
problèmes ; les autres notions commencent au CE1. Les niveaux 6 à 9 (`pedagogy/advanced.py`) ajoutent le calcul
mental sur de grands nombres et des décimaux, les produits de tête, les puissances de 10 et l'écriture scientifique,
les opérations posées avec décimaux, les fractions (somme, produit, quotient), les pourcentages, la vitesse moyenne,
les intérêts, les conversions d'aires, de volumes et de vitesses, les échelles et la proportionnalité inverse.
Au CP, l'entraînement ne pose que des calculs. La banque de situations couvre surtout le CE1 à la 6e ; à partir de la 5e, elle a les situations avancées des métiers et celles du thème « Histoire et sciences », mêlées aux calculs quand la notion en a.
**À l'écran, on ne parle pas de classes mais de difficulté** : « Très facile », « Facile », « Moyen », « Difficile »,
« Très dur », rapportés à l'étendue de chaque notion (les sciences vont de la 6e à l'expert : « très facile » y est la
6e). Les réglages d'un duel, d'un défi ou d'une partie sur grand écran proposent un niveau par cran
(`difficulty_levels`, `snap_level`, et `levelOptions` côté interface) ; la culture garde ses 5 niveaux, sous les
mêmes noms.

**Le village mystère** (`pedagogy/village.py`, onglet Thèmes → 🏘️) : le casse-tête du jour sur Mayotte, trois
énigmes de déduction par jour (facile : 3 amis, village et activité ; moyen : 4 amis ; difficile : 4 amis et un
fruit préféré). Qui vit où, qui fait quoi ? Les villages et leur commune viennent de `lieux.toml` (GeoNames) : un
indice peut dire « Faïza vit dans la commune d'Ouangani », et l'écran rappelle la commune de chaque village. Le
générateur écrit tous les indices vrais, en ajoute jusqu'à une seule solution (le solveur essaie toutes les
répartitions), puis retire les inutiles ; au niveau difficile, pas d'indice direct « X vit à Y » sauf s'il le faut.
On barre les indices utilisés, on choisit pour chacun ; deux fois le même choix s'affiche en rouge. Les grilles
ci-dessous ne sont proposées qu'avec les maths (`features.MATHS`).

**Casse-tête du jour** (« S'entraîner » → 🧩, `pedagogy/grilles.py`, `puzzles.py`, table `daily_puzzles`) : trois grilles
par jour, les mêmes pour tout le monde (graine = la date) : mini-sudoku 4 × 4 (facile), futoshiki 4 × 4 (moyen), sudoku
6 × 6 (difficile). Chaque grille est réduite tant qu'elle n'a qu'une solution (solveur qui s'arrête à deux). La solution
reste sur le serveur : l'appli signale seule les règles enfreintes (doublons, signes) et le serveur dit si la grille
complète est juste. Pas de chrono imposé : le temps mis et les vérifications ratées sont enregistrés à la première
réussite, avec une série de jours. La partie en cours est gardée sur l'appareil ; le résultat se partage.

**Remettre dans l'ordre** (`order_question`, premier format interactif) : on touche les éléments dans l'ordre, ils se
numérotent (`OrderPad`). La réponse envoyée est la suite des positions touchées (« 3142 »), vérifiée par le serveur
comme une autre ; la correction montre la bonne place de chaque élément. En culture, un bloc porte `ordre = [...]`
(dans le bon ordre) au lieu de `choix`, avec une source par élément si besoin : 12 questions (frises, étendues,
étapes de l'ylang ou du sucre). En maths, `ranger.py` fait ranger des décimaux (du CE2), des fractions et des relatifs
(de la 5e), une fois sur sept environ, sous-thème « Comparer et ranger ».

**Casse-têtes** (`pedagogy/casse_tetes.py`, notion Logique, du CM2 à l'expert) : carrés magiques (3 × 3, puis 4 × 4
avec plusieurs cases vides), pyramides d'additions (on cherche le sommet, puis une brique du bas : il faut
redescendre), balances de fruits (petits systèmes d'égalités). Chacun est construit depuis sa solution et vérifié :
la case demandée se déduit de ce qui est montré, sans deviner. La grille part dans `Question.visual` (`grille`,
`pyramide`), sans les cases cachées. Ce sont des sous-thèmes de Logique, réglables dans les duels.

**Sous-thèmes** (`pedagogy/topics.py`) : dans ces mêmes réglages, une notion peut se restreindre à un sous-thème,
par exemple Sciences → Électricité, Opérations posées → Division posée, Logique → Suites de nombres. Chaque calcul
reçoit son sous-thème à la génération (`Question.topic`, déduit de l'énoncé, ou donné par le générateur pour les
sciences et la logique). Un sous-thème n'existe pas à toutes les difficultés : `topic_levels` le mesure une fois,
`GET /api/skills` le donne à l'interface, et seuls ces crans sont proposés.

**Test de placement** (`pedagogy/placement.py`, mode de session `placement`) : 8 questions de calcul mental,
problèmes, dizaines et puissances de 10, tables. On part du CM1 ; une bonne réponse fait monter, une erreur
descendre, de 3 niveaux puis 2 puis 1. Le niveau trouvé (le plus haut réussi, un cran plus bas si une erreur est
venue en dessous) devient le niveau de chaque notion qui sait le poser ; les réponses et les étoiles sont gardées.
Pas d'indice, pas de cahier d'erreurs. L'accueil le propose tant qu'il n'est pas fait (`placed`), et *Moi* permet de
le refaire.

**Notions du collège** (`pedagogy/college.py`) : nombres relatifs et calcul littéral (dès la 5e), puissances et
équations (dès la 4e), jusqu'au niveau expert. Elles n'apparaissent qu'à l'approche de leur niveau : quand le
meilleur niveau du joueur dans une notion de l'école atteint la classe juste avant (`open_skills`). Leurs réponses
peuvent être négatives : le pavé ajoute alors une touche « ± » (et la touche « - » au clavier). Les pourcentages
sont dans la proportionnalité (5e et 3e).

**Énigmes et logique** (`pedagogy/logique.py`, dès le CM2) : suites de nombres (écarts constants, multiplications,
carrés, suites de Fibonacci, écarts qui grandissent), âges, poules et moutons, poignées de main, championnats,
multiples dans un intervalle, nombres consécutifs, carrés dans une grille, nombre de diviseurs, angle des aiguilles
d'une horloge, suites définies par une règle. Chaque réponse est calculée, jamais écrite à la main.

**Sciences** (`pedagogy/sciences.py`, dès la 6e) : une formule par question, avec des valeurs réalistes.
6e : distance d'un orage (son à 340 m/s), distance = vitesse × durée. 5e : masse volumique, énergie électrique en kWh.
4e : poids (g = 10 N/kg), loi d'Ohm, puissance P = U × I. 3e : énergie cinétique, distance de freinage proportionnelle
au carré de la vitesse. Expert : pression, chute libre (g = 9,8), énergie de position, longueur d'onde, rendement,
coût d'un chauffage.

### Notions (programme de l'école)

Calcul mental + / − · Tables et produits · Numération et puissances de 10 · Opérations posées
(addition, soustraction par compensation, multiplication à 1 et 2 chiffres, division euclidienne) ·
Nombres décimaux (calcul, comparaison, arrondi) · Fractions (d'une quantité, écriture décimale) ·
Résolution de problèmes (1 et 2 étapes, monnaie, durées, division avec reste) ·
Mesures et durées (conversions, heures, périmètres, aires) · Proportionnalité (recettes, échelles, vitesses,
pourcentages simples).

### Des maths de la vraie vie : la banque de situations

Changer les nombres ne suffit pas à varier : au bout de deux parties, on reconnaît la question.
La banque `backend/app/pedagogy/situations/*.toml` contient **194 situations** de la vie courante,
réparties en 13 thèmes : cuisine, courses et argent, sport, voyages, animaux et nature, espace, jeux et écrans,
maison et jardin, heures et histoire, musique et cinéma, corps et santé, écologie, histoire et sciences.

**Histoire et sciences** (`histoire_sciences.toml`, 40 situations, du CM1 à l'expert) : refaire les calculs des grandes
découvertes (le tour de la Terre d'Ératosthène, la chute des corps de Galilée, la couronne et le levier d'Archimède, la
vitesse de la lumière de Rømer, le baromètre de Pascal, al-Khwârizmî, Fibonacci, Gauss, le carbone 14) et ceux de
l'histoire de Mayotte : le boutre et la mousson, le sonar et les séismes de 2018, l'île qui s'enfonce, le corail de
Darwin, l'ylang-ylang, les usines sucrières à vapeur, le chikungunya, l'eau et l'électricité.

- **Plusieurs formes de questions** : saisie d'un nombre, comparaison d'offres (« quel lot est le plus
  avantageux ? »), estimation (« environ combien ? »), vrai/faux (« A-t-il raison ? »), lecture d'heure, problème
  à l'envers, division avec reste à interpréter.
- **Une correction qui explique l'erreur** (`diagnosis.py`) : en plus de la bonne réponse et des étapes, on dit à
  l'enfant ce qui s'est sans doute passé. Par exemple : « On dirait que tu as additionné 14 et 20 (34). Ici, il
  fallait multiplier », « Tu as trouvé 1/3 de 84. Pour les 2/3, il faut encore multiplier par 2 », « Ta réponse est
  10 fois trop grande. As-tu bien converti en kg ? », « Un seul chiffre est faux, celui des dizaines : vérifie la
  retenue ». Quand l'erreur n'est pas reconnue, on ne devine pas.
- **Pas de répétition** : le profil garde les 80 dernières situations vues, en base, donc d'une séance à l'autre.
  Le tirage choisit d'abord un thème (jamais le même deux fois de suite), puis une situation.
- **Mode « Maths de la vraie vie »** : uniquement des situations, chaque notion à son propre niveau.
- **Duels à thème** : l'hôte peut choisir un thème, par exemple un duel 100 % sport.
- L'entraînement classique mélange calculs « nus » (40 %) et situations (60 %). Le défi chrono reste en calcul pur.

**Les modèles des îles : le décor séparé du calcul.** `backend/app/pedagogy/modeles/*.toml` contient
**45 modèles** : une structure de calcul fixe (ranger par paniers, rendre la monnaie, les trois quarts d'un stock…),
racontée avec le décor d'une île tiré au sort. Chaque fichier de métier a une table `[decor]` avec des lieux
(« au fournil »), des personnages (« Chloé:f ») et des objets (nom, pluriel, genre, contenant, nombre par contenant,
prix, masse). Un modèle écrit `vars = { o = "@objet", p = "@gens", l = "@lieu" }`, puis `{o}`, `{o_s}`, `{o_un}`,
`{o_b}`, `{o_par}`, `{o_prix}`, `{p_il}`, `{l_L}`… (détails dans `bank.Decor`). 45 modèles × 15 îles font
plus de 600 histoires différentes, à des nombres toujours nouveaux.
- Entraînement et défi du jour : les modèles se racontent seulement sur les îles que l'enfant a trouvées. Elles
  pèsent comme 3 thèmes dans le tirage. Le nom de l'île n'est envoyé que si elle n'est plus dans la brume.
- Missions : la relance mêle questions du métier et modèles racontés sur l'île. Quand on rejoue une étape déjà
  réussie, une question sur deux devient un modèle de la même notion : même maths, autre histoire.
- Une erreur revue plus tard (cahier, épave) revient avec d'autres nombres, sur la même île.
- `tests/test_modeles.py` essaie chaque modèle sur chaque île, à chaque niveau : nombres valides, pas d'accolade
  oubliée, pas de « 1 croissants ». Pour en ajouter, écrire le bloc et lancer ce test.

### Culture générale : Mayotte

Les questions de géographie, de lieux, d'histoire et de sciences sont dans `backend/app/pedagogy/mayotte/*.toml` : énoncé, choix (la
première réponse est la bonne), explication et **source obligatoire**, à prendre dans `sources.toml`. Un fait qui peut
changer reçoit une date `jusqu_au` : passé ce jour, la question n'est plus posée. Pour contrôler la banque et voir les
questions à mettre à jour : `python questions_mayotte.py`, depuis `backend/`.

La banque compte environ 515 questions : 178 de géographie, 84 sur les lieux (dont les questions village → commune
générées automatiquement), 193 d'histoire, dont 100 d'histoire politique (de 1841 à la loi de 2025), et 60 de
« Sciences et découvertes » (`decouvertes.toml`), là où l'histoire de l'île croise les sciences : l'enquête sur le
volcan Fani Maoré, le lac Dziani et la Terre primitive, le corail et la théorie de Darwin, les baleines du lagon,
la distillation de l'ylang-ylang, les usines sucrières à vapeur, le chikungunya et le choléra, l'électricité et
l'eau potable, le cœlacanthe des Comores. Elles ne reprennent pas les faits déjà posés en géographie. Chaque question
a un niveau de 1 (facile) à 3 (difficile). Les nouvelles questions passent par une branche à relire avant d'aller sur
`main` : au moins deux personnes vérifient les faits et les sources.

### Maths : les situations

**Ajouter une situation ne demande aucun code.** Il suffit d'écrire un bloc TOML :

```toml
[[q]]
id = "cuisine-crepes-oeufs"
skill = "proportion"                  # notion travaillée
levels = [1, 2]                       # niveaux où elle peut sortir
vars = { pers = [2, 3, 4], k = [2, 3], oeufs = "2..4" }
calc = { cible = "pers * k", total = "oeufs * k" }
text = "Pour {pers} personnes, il faut {oeufs} œufs. Combien d'œufs pour {cible} personnes ?"
answer = "total"                      # ou : choices = [...] + correct = …
unit = "œufs"
hints = ["{cible} personnes, c'est combien de fois {pers} personnes ?"]
steps = ["{cible} personnes, c'est {k} fois plus.", "{oeufs} × {k} = {total} œufs."]
erreurs = [{ valeur = "oeufs + cible - pers", texte = "Tu as ajouté autant d'œufs que de personnes en plus…" }]
```

`erreurs` (facultatif) décrit une erreur prévisible et ce qu'on dira à l'enfant s'il donne cette réponse.
Le schéma en barres est déduit de `answer` et des `calc` ; `schema = false` le retire quand il serait trompeur.

Le moteur (`bank.py`) fait ses calculs avec des fractions exactes, donc sans erreur d'arrondi, et évalue les
formules dans un interpréteur restreint, sans `eval`. Il tire de nouvelles valeurs tant que la condition `when`
n'est pas remplie. Les tests génèrent 150 questions par situation et par niveau, et vérifient :

- que la réponse est cohérente ;
- que tous les textes sont remplis ;
- que les choix sont distincts ;
- que l'énoncé varie ;
- l'accord de « 1 » avec un nom au pluriel, qui ne doit pas donner « 1 places ».

### L'archipel des métiers (jeu d'aventure 2D)

Chaque métier est une **île** de l'archipel, avec son climat : pluie de cendres sur l'Île du Volcan (pompier·ère),
nuit éternelle pour l'astronome, brume de farine sur l'Île Dorée (boulanger·ère)… On navigue en bateau d'île en île :

- sur téléphone, en touchant l'endroit où aller ;
- sur ordinateur, en cliquant, ou au clavier avec les flèches, ZQSD ou WASD.

Le bateau contourne seul les côtes. Une fois amarré au ponton, on **débarque sur l'île** avec son avatar et on marche
jusqu'à ses habitants : il y en a un par étape (la directrice de l'école, le capitaine, la cheffe de chantier…). Chacun
raconte sa demande, puis on accepte la mission, qui se joue en course en mer. Au-dessus de chaque habitant, un signe
indique son état : ❗ pour l'étape à faire, ⭐ pour les étapes réussies, 🔒 pour celles qui ne sont pas encore ouvertes.

**Le voyage est différent pour chaque profil.** On commence sur une île de départ tirée au sort, qu'on parcourt en
entier (tous ses habitants aidés) avant de pouvoir prendre la mer. Terminer une île ouvre la suivante, elle aussi tirée
au sort : elle sort de la brume quelque part dans l'archipel, sans marque sur la carte. Une boussole donne seulement sa
direction depuis l'île qu'on vient de finir, et il faut naviguer pour la trouver. Les îles encore fermées ne sont que
des bancs de brume : on ne sait ni où elles sont parmi eux, ni ce qu'elles cachent (pas de nom, ni dans l'équipage,
ni dans la liste des missions). Les îles s'allongent avec le voyage : les 5 premières n'ont que leur première mission,
et les étapes passent de 3 questions (3 premières îles) à 4, puis 5 en fin de voyage. Les profils qui jouaient déjà
gardent leurs îles terminées et commencées en tête de leur voyage.

La carte ressemble à un **carnet de bord** : aquarelle, contours à l'encre, grain du papier. Ce qu'on n'a jamais exploré
est encore la page blanche du cahier : le bateau dessine la carte en naviguant.
De petits sons (cloche au ponton, carillon « terre en vue », bouées et poursuivant pendant la course) se coupent avec
le bouton 🔊.

La carte (`/monde`) est un jeu **Phaser 4**, chargé à la demande. Les îles, le bateau et la météo sont dessinés par le code,
sans images. Les questions et les menus restent en React. Pour ajouter une île, on ajoute une ligne `ile = { … }` dans le TOML
du métier. Pour l'habitant d'une étape, on ajoute `pnj = { nom = "…", icone = "…" }` dans cette étape. Les décisions techniques et la suite des travaux sont dans [`docs/aventure.md`](docs/aventure.md).

### Missions métiers

L'enfant se met dans la peau d'un métier, par exemple développeur·se d'applications. Chaque métier propose des
missions (« Coder une application pour une école »), découpées en étapes (« Répondre à la demande du client »).
Chaque étape commence par un texte de contexte, puis enchaîne des questions liées au métier.

15 métiers, 30 missions (2 par métier) :

| Métier | Missions | Poursuivants | Paysages | Notions surtout travaillées |
|---|---|---|---|---|
| 🚜 Agriculteur·rice | Cultiver les légumes du marché · Récolter les pommes du verger | la grêle · les étourneaux | ferme (orage, soir) | aires, fractions, prix au kilo, pourcentages |
| 📐 Architecte | Construire une cabane pour le centre de loisirs · Rénover la bibliothèque du quartier | l'orage · un cabinet concurrent | chantier (orage), ville | échelles, aires, périmètres, division avec reste |
| 🔭 Astronome | Observer la pluie d'étoiles filantes · Organiser la soirée des planètes | les nuages · le lever de la Lune | observatoire (nuit, soir) | grands nombres, moyenne, échelles, durées |
| 🥖 Boulanger·ère | Réussir la grande fournée du dimanche · Préparer la pièce montée d'un mariage | le lever du soleil · l'heure de la fête | port (aube), ville | recettes, conversions g/kg, horaires à rebours |
| 🚆 Conducteur·rice de train | Conduire le train des montagnes · Conduire le train de nuit | un train de marchandises · le train express | montagne, ville (nuit) | horaires (même après minuit), vitesses, distances |
| 👩‍🍳 Cuisinier·ère | Préparer le banquet de la fête du village · Cuisiner au refuge de montagne | l'heure du repas · la tempête de neige | lac, montagne (soir) | proportionnalité, budget, horaires de cuisson |
| 💻 Développeur·se d'applications | Coder une application pour une école · Créer un jeu pour le musée des sciences | un studio concurrent · un virus | ville (jour, soir) | problèmes, pixels, fractions, pourcentages |
| 🏅 Entraîneur·e sportif·ve | Préparer l'équipe au tournoi d'aviron · Préparer la course en montagne | l'équipe des Requins · le club des Chamois | stade, montagne (aube) | durées, chronos, comparaison de décimaux, moyenne |
| 🦌 Garde forestier·ère | Compter les animaux de la forêt · Préparer les sentiers de randonnée | le brouillard · les premiers randonneurs | forêt (aube), montagne | échelles, fractions, intervalles, comparaisons |
| 🏭 Ingénieur·e de production | Lancer la production des œufs de Pâques · Fabriquer des vélos pour la ville | une chocolaterie rivale · le camion de livraison | usine (jour, soir) | cadences, durées, division avec reste, bénéfice |
| 🎣 Marin-pêcheur·se | Partir à la pêche au lever du jour · Nettoyer la baie avec l'école | la tempête · la marée montante | port (aube, jour) | masses décimales, partage, pourcentages |
| 🎸 Musicien·ne | Donner un concert au bord du lac · Enregistrer un album | l'averse · le groupe des Tornades | stade (soir), ville | fractions (noires, croches), durées, recettes |
| 🚒 Pompier·ère | Protéger la forêt du feu · Assurer la sécurité du festival | le feu de forêt · le feu d'artifice | forêt (soir), ville (nuit) | débits, vitesses, grandes quantités, durées |
| 🧵 Styliste | Créer les tenues de la chorale · Organiser le défilé de mode | le concert du soir · une styliste rivale | usine (soir), ville (nuit) | métrage de tissu, périmètres, conversions |
| 🩺 Vétérinaire | Soigner les animaux du refuge · Soigner les animaux de la ferme | la nuit · la rivière en crue | forêt (soir), ferme (orage) | doses, masses, horaires, dates, décimaux |

Chaque mission compte 3 étapes de 5 questions, plus 3 ou 4 questions de relance, soit 544 situations en tout.

**Niveaux avancés.** Chaque métier a aussi 4 situations de la 5e à l'expert (60 en tout), à la fin de son fichier
TOML : rendement et engrais pour l'agriculteur·rice, Pythagore et pente d'une rampe pour l'architecte, vitesse de la
lumière pour l'astronome, hydratation de la pâte pour le boulanger·ère, vitesse moyenne et croisement de trains,
seuil de rentabilité, nœuds marins, débit d'une lance, perfusion du vétérinaire… Quand le joueur a dépassé la 6e dans
la notion d'une question de l'étape, elle est remplacée par une de ces situations (`Metier.avances`,
`sessions._advanced`), de la même notion si possible et jamais deux fois dans la même course.
Ces situations se comprennent seules : elles sont aussi dans la banque, sous le thème « Métiers » (`bank.METIERS_THEME`).
L'entraînement les mêle aux calculs à partir de la 5e, le mode « vraie vie » et les duels à thème peuvent les tirer,
et une erreur revient avec d'autres nombres.
Les missions d'un métier se débloquent l'une après l'autre.

**Paysage et ambiance.** Chaque mission garde un `decor` (lac, usine, ville, chantier, ferme, forêt, port, montagne,
stade, observatoire) et une `ambiance` (jour, aube, soir, nuit, orage). Depuis la course en mer, ils ne servent plus
qu'à l'icône de la mission dans la liste : le paysage de la course est celui de l'île du métier (son biome et son climat).

Chaque étape est une **course en mer vers l'île du métier**, calculée par le serveur (`pedagogy/race.py`) :

- **Bateau** : la première réponse décide de l'embarquement (juste → hors-bord, faux → barque). Ensuite, une erreur
  fait descendre d'un bateau, et 2 bonnes réponses d'affilée font monter d'un bateau. Seule la justesse compte, pas le temps.
- **Poursuivant adapté au métier** (un studio concurrent, un orage…) : l'écart se creuse ou se réduit selon le bateau.
- **Rattrapé** : 2 questions de relance, un niveau plus facile, puis on repart. Il n'y a jamais de fin de partie :
  on arrive toujours au bout, avec 3 étoiles moins une par rattrapage (minimum 1).
- Les étapes se débloquent dans l'ordre. Les réponses comptent pour la progression par notion et le cahier d'erreurs.

**Ajouter un métier ne demande aucun code** : un fichier `backend/app/pedagogy/metiers/<metier>.toml` décrit les missions,
les étapes, le poursuivant, les questions de relance et les situations elles-mêmes (même format que la banque).
Ces situations ne sortent pas dans le mode « vraie vie », car leurs énoncés supposent le contexte de la mission
(sauf les situations avancées, qui se comprennent seules : voir plus haut).

API : `GET /api/metiers`, `GET /api/profiles/<id>/metiers` (avec étoiles et déblocages), puis
`POST /api/sessions` avec `{"mode": "mission", "etape": "developpeur/appli-ecole/demande-client"}`.
Les réponses de `next` et `answer` contiennent l'état de la course (`race` : bateau, écart, phase, événements à animer).

À l'écran (`MissionScreen`, `SeaRace`, `game/RaceScene.ts`), la course est une scène Phaser vue de dessus. Elle part
d'un ponton de départ, passe une porte de bouées par question (verte une fois franchie, jaune pour la suivante) et
arrive au ponton de l'île du métier, dessinée avec son climat. Le poursuivant suit le bateau, à autant de crans que
l'avance (`gap`) : un nuage d'orage pour la météo, une vague, une lueur pour le soleil, la lune ou le feu, ou un bateau
rival pour un concurrent. Quand il se rapproche, la caméra zoome ; quand il rattrape le bateau, il se met à sa hauteur
et l'écran tremble. On voit aussi le bateau changer : barque, voilier, hors-bord. La question s'affiche sur un panneau
flottant, en gros caractères, au-dessus du pavé numérique. Si l'appareil demande moins de mouvements, il n'y a plus
d'animations, et chaque événement de la course est aussi annoncé en texte.

Pendant une mission, la course occupe tout l'écran : la question est une page du cahier qui flotte sur la mer
(immobile pendant qu'on réfléchit), et le pavé de réponse est le pont du bateau. Sur téléphone, la mer est en haut,
la page puis le pont en bas ; sur grand écran, la page et le pont forment une colonne à droite. La caméra cadre
le bateau, la bouée suivante et le poursuivant dans la partie de mer laissée libre. La carte des métiers devient une liste où un seul métier est ouvert à la fois.

Le poursuivant met la pression de quatre façons, selon son icône (`chaserBehavior`) : une **menace** qui arrive
derrière (orage, vague), un **rival** qui fait la course, une **échéance** (le ciel change et une horloge se remplit :
aube, nuit, fête) ou la **brume** qui se referme depuis les bords. La pression ne monte qu'avec les erreurs, jamais
avec le temps de réflexion, et être rattrapé ne fait jamais perdre.

Chaque poursuivant a son **habillage** (`game/chaserSkins.ts`, reconnu par son nom) : les rivaux ont leur bateau,
leurs couleurs et leur cargaison (le train de marchandises qui fume, le studio Turbo-Code en hors-bord, les chèvres
du club des Chamois…), les menaces leur forme (ailerons des Requins, nuée d'étourneaux qui tournoie, tornade, virus
qui grésille, nuage de grêle, de neige ou d'orage avec ses éclairs, rivière en crue boueuse), et les échéances la
couleur de leur ciel (aube, nuit, fête, braises du feu de forêt, fusées du feu d'artifice). En développement,
`#/__poursuivants/<n>` montre chacun d'eux sur la mer.

Les autres modes se jouent aussi sur la mer (`SeaLayout`, `usePracticeSea`), purement pour le décor : on tourne
autour de l'île où le bateau est amarré. L'entraînement a le poursuivant de cette île, le défi du jour le courant 🌊,
et le défi chrono la nuit 🌙, qui tombe avec le temps seulement. Le cahier d'erreurs, les épaves et le carnet de bord
se jouent en mer calme. Le **duel** devient une régate (`DuelSea`, `game/DuelScene.ts`) : un couloir par joueur, et
le bateau avance d'une bouée à chaque bonne réponse jusqu'à la ligne d'arrivée. Chacun voit son propre bateau, avec
les couleurs du chantier naval.

### Navigation

Un menu à cinq onglets, toujours visible : en bas de l'écran sur téléphone et tablette, dans la marge du cahier sur
ordinateur. Pendant une partie (questions, mission, île, duel lancé), il disparaît pour garder l'attention.

| Onglet | Contenu |
|---|---|
| 🏠 **Accueil** | Seulement ce qui compte aujourd'hui : défi du jour, reprendre l'aventure, entraînement du jour, erreurs à revoir (ou un duel) |
| 🏝️ **Aventure** | La carte de l'archipel, ses îles et missions ; le chantier naval et l'équipage depuis le bandeau |
| 🎯 **S'entraîner** | Entraînement du jour, défi chrono, mes erreurs (pastille rouge sur l'onglet quand il y en a), toutes les notions |
| ⚔️ **Duel** | Créer ou rejoindre une partie |
| 🦊 **Moi** (l'avatar) | Changer de joueur ; ma progression, mon bateau, mon équipage, la voix de lecture ; pour les grands : espace parents, réglages, installer l'app |

Le bouton retour d'une page ouverte depuis plusieurs onglets (chantier, équipage, progression…) ramène là d'où l'on vient.

### Modes de jeu

- **Entraînement du jour** : 10 questions tirées en priorité dans les notions les moins maîtrisées.
- **Entraînement par notion** : 10 questions sur une seule notion.
- **Défi chrono** : un maximum de calculs mentaux en 60 secondes, avec un record personnel.
- **Cahier d'erreurs** : révision des questions ratées.
- **Maths de la vraie vie** : 10 situations de la vie courante, de thèmes variés. Ce mode est masqué pour l'instant
  (`SHOW_REAL_LIFE` dans `TrainingScreen.tsx`), mais il existe toujours, ainsi que les duels à thème.
- **Duel** (de 2 à 6 joueurs, par code de partie) : l'hôte choisit la notion (et éventuellement un sous-thème) ou un thème, la difficulté,
  et le nombre de questions. Tout le monde reçoit la même question en même temps, avec **un temps propre à chaque
  question** (`pedagogy/timing.py`) : lecture de l'énoncé et des réponses proposées, réflexion selon la notion et la
  difficulté, écriture de la réponse, arrondi aux 5 s, de 10 à 90 s. Une question peut fixer le sien (`temps = 45` dans
  un TOML, `Question.time_s` pour un générateur, par exemple les futurs casse-têtes interactifs). Le temps est enregistré
  avec chaque question des défis entre amis (les anciens défis gardent leur réglage). Chaque bonne réponse fait avancer
  son bateau d'une bouée : le plus avancé gagne la régate. À égalité, les points départagent (100 par bonne réponse,
  plus un bonus de vitesse et un bonus de série). Revanche en un clic.
- **Équipage** (coopération, de 2 à 6 joueurs, même salle et même code que le duel) : tout le monde est sur
  le même bateau, en route vers une île choisie par l'hôte, avec l'un des poursuivants de cette île aux trousses.
  Après chaque question, si au moins la moitié de l'équipage a trouvé, le bateau prend de l'avance ; si personne
  n'a trouvé, le poursuivant se rapproche ; sinon rien ne bouge. Pas de scores individuels ni de vainqueur, et,
  comme en solo, être rattrapé ne fait jamais perdre : l'équipage arrive toujours. Chacun gagne 5 XP par bonne
  réponse, plus un bonus d'arrivée (15 XP avec de l'avance, 10 sinon). On s'encourage avec quelques emojis choisis
  (👏 💪 🔥 😂 🙌 🤔 ; jamais de texte libre, au plus un par seconde et par joueur), dans le duel aussi.
- **Profil** : un pseudo et un avatar. Le profil garde le niveau et l'XP, les étoiles par notion, les badges,
  l'activité des 14 derniers jours et les statistiques de duel.

## Architecture

```
pvpmaths/
├── docs/aventure.md             décisions et lots du jeu d'aventure (archipel des métiers)
├── backend/                     Python, Flask + Flask-SocketIO
│   ├── run.py                   lance le serveur (0.0.0.0:5000) et affiche l'adresse LAN
│   ├── app/
│   │   ├── __init__.py          fabrique de l'app (REST + Socket.IO + service du build web)
│   │   ├── db.py                SQLite (mode WAL)
│   │   ├── repositories.py      profils, progression, erreurs, historique, badges
│   │   ├── sessions.py          sessions solo (entraînement, chrono, révision)
│   │   ├── pedagogy/
│   │   │   ├── generators.py    calculs « nus » de l'école (CP à 6e), échelle des niveaux, catalogue des notions
│   │   │   ├── advanced.py      niveaux 5e à expert des notions de l'école
│   │   │   ├── college.py       relatifs, calcul littéral, puissances, équations
│   │   │   ├── logique.py       énigmes et logique ; sciences.py : phénomènes physiques
│   │   │   ├── placement.py     test de placement
│   │   │   ├── bank.py          moteur de la banque de situations (TOML, calcul exact)
│   │   │   ├── situations/      194 situations de la vie courante, 13 thèmes
│   │   │   ├── modeles/         45 modèles racontés avec le décor des îles
│   │   │   ├── questions.py     choix de la question suivante, sans répétition
│   │   │   ├── campaigns.py     missions métiers (metiers/*.toml), déblocage des étapes
│   │   │   ├── race.py          course en mer : bateau, poursuivant, relance
│   │   │   └── adaptive.py      règles de montée et de descente de niveau, XP
│   │   ├── realtime/
│   │   │   ├── rooms.py         état des duels en mémoire (salles, scores, chrono)
│   │   │   └── events.py        événements Socket.IO + boucle de jeu
│   │   └── routes/api.py        API REST
│   └── tests/                   pytest (générateurs, moteur adaptatif, API, duel complet)
└── frontend/                    React + TypeScript (MVVM), Tailwind compilé avec SCSS, Capacitor
    ├── src/
    │   ├── game/                carte du monde en Phaser 4 (îles, météo, bateau, navigation), sans accès réseau
    │   ├── models/              M : types partagés avec l'API, catalogue
    │   ├── services/            accès aux données : REST, Socket.IO, stockage, adresse du serveur
    │   ├── viewmodels/          VM : hooks qui portent l'état et la logique (aucun JSX)
    │   ├── views/               V : écrans et composants, uniquement de l'affichage
    │   └── styles/              SCSS : jetons, base, composants (@apply Tailwind)
    ├── capacitor.config.ts
    └── android/                 projet Android Studio généré par Capacitor
```

### MVVM côté React

- **Model** (`models/`, `services/`) : les types et les appels réseau. Les services ne connaissent pas React.
- **ViewModel** (`viewmodels/use*VM.ts`) : un hook par écran. Il expose un état prêt à afficher
  (`phase`, `question`, `result`, `remainingMs`…) et des actions (`submit`, `next`, `showHint`, `create`, `join`…).
  `AppViewModel` porte l'état global : profil actif sur l'appareil et adresse du serveur.
- **View** (`views/`) : des composants sans logique métier, qui lisent le VM et relaient les actions.

### Téléphone, tablette, ordinateur

Une seule requête « grand écran » sert partout (`WIDE` dans `useMediaQuery.ts`, `$wide` en SCSS, l'écran `lg`
de Tailwind) : un écran d'au moins 1024 px de large, **ou un téléphone tenu à l'horizontale** (large mais bas).

- Téléphone en portrait : menu en bas, la mer en haut, la question et le pavé (le « pont ») en bas.
  La course ne dézoome pas sous 0,75 : le bateau reste visible, un poursuivant encore loin entre par le bas.
- Téléphone à l'horizontale : menu en colonne à gauche, la mer à gauche, l'énoncé et le pavé côte à côte
  à droite (`$wide-short`), sans faire défiler.
- Ordinateur : menu dans la marge du cahier, la mer en grand, la colonne de la question à droite.
- Les textes d'aide parlent de « cliquer » et des flèches avec une souris, de « toucher » sinon (`POINTER`).
- Carte de l'archipel : on zoome à la molette (ordinateur) ou en pinçant à deux doigts (téléphone, tablette),
  sans dépasser les bords de la carte. Les noms des îles grossissent quand on voit la carte de loin. Sur une île, la caméra
  vise entre le joueur et le centre de l'île : au ponton, on voit l'île plutôt que la mer (sur un écran en hauteur,
  elle suit encore moins le joueur verticalement : l'île tient presque entière). L'île se zoome aussi (molette, pincement) ;
  son sol est peint à la densité de l'écran, donc net même zoomé.
- Bandeau de l'aventure : les boutons sont regroupés par thème en barres segmentées (carte : 🪙 chantier + équipage
  à gauche, îles + son à droite ; île : ⛵ retour à gauche, habitants + son à droite), et le titre forme une
  étiquette avec les étoiles. Sur téléphone, l'étiquette passe sous les boutons. Le mode d'emploi en bas
  s'efface au bout de quelques secondes.
- Duel : sur téléphone, « Rejoindre une partie » passe avant le formulaire de création.
  Chantier naval : l'aperçu du bateau reste en haut de l'écran pendant qu'on essaie les décorations.

### Temps réel et base de données

- **Transport** : Socket.IO (WebSocket) via Flask-SocketIO en mode `threading` avec `simple-websocket`.
  On a de vrais WebSockets sans eventlet ni gevent.
- **État des parties en cours : en mémoire**, dans le processus serveur (`realtime/rooms.py`).
  C'est la solution la plus rapide pour un duel local : aucun aller-retour disque pendant une manche.
  Le serveur est le seul arbitre : il génère la question, chronomètre et corrige. La réponse n'est jamais envoyée
  aux clients avant la correction.
- **Persistance : deux moteurs, un seul code SQL** (`app/db.py`). Elle stocke ce qui doit survivre : profils,
  progression (notions, étoiles des missions, bateau dans l'archipel), cahier d'erreurs et historique. Les résultats d'un duel sont écrits une seule fois, à la fin de la partie.
  - **SQLite en mode WAL** à la maison : un seul fichier, rien à installer.
  - **PostgreSQL** en ligne (Neon), choisi automatiquement si `DATABASE_URL` est défini. Le disque des hébergeurs
    gratuits est effacé à chaque redémarrage, donc SQLite n'y survivrait pas. Le pool de connexions vérifie chaque
    connexion avant usage, car Neon coupe les connexions quand la base se met en pause.
  - Le SQL est portable : paramètres `?` traduits pour PostgreSQL, dates ISO fournies par Python, `INSERT … RETURNING id`.
- **Redis n'a pas été retenu** : avec un seul processus et quelques joueurs, il n'apporterait rien et ajouterait
  un service à installer à la maison. Il ne deviendrait utile qu'avec plusieurs workers (`message_queue` de Flask-SocketIO).

### Protocole du duel (Socket.IO)

| Sens | Événement | Contenu |
|---|---|---|
| client → serveur | `room:create` | `{profileId, settings}` → accusé `{ok, code}` |
| | `room:join` | `{code, profileId}` (marche aussi pour se reconnecter en cours de partie) |
| | `room:settings`, `room:start`, `room:rematch` | réservés à l'hôte |
| | `round:answer` | `{answer}` (une seule réponse par manche) |
| | `room:leave` | |
| serveur → salle | `room:state` | joueurs, scores, statut, réglages |
| | `game:countdown` | `{seconds}` |
| | `round:question` | `{index, total, question, durationMs}` (sans la réponse) |
| | `round:reveal` | `{expected, explanation, results[]}` |
| | `game:over` | `{ranking[]}` |

Si l'hôte part, un autre joueur devient hôte. Quand tout le monde est parti, la salle est supprimée.

### Profils privés et codes de partie (mode en ligne)

En ligne, n'importe qui peut jouer, donc pas de code famille. Les profils sont privés :

- À la création, le serveur renvoie un **jeton secret** de 12 caractères (≈ 59 bits). Il ne stocke que son empreinte
  SHA-256. L'appareil garde le jeton et l'envoie dans l'en-tête `X-Profile-Token`, et aussi à `room:create` / `room:join`.
- Le serveur **ne liste jamais les profils**. Chaque appareil affiche les siens. Deux inconnus peuvent avoir
  le même pseudo.
- Pour retrouver son profil sur un autre appareil, on scanne le **QR code** affiché dans « Ma progression »
  (ou on envoie le lien), ou on recopie le **code de profil** (`42-K7PQ-M3XZ-9ABC`). Toute la progression suit, puisqu'elle est sur le serveur, jusqu'à la place
  du bateau dans l'archipel.
- Pour jouer avec quelqu'un, l'hôte partage le **code de partie** ou le lien `…/#/duel/CODE`. On rejoint une partie
  uniquement tant qu'elle est au salon.
- Le salon affiche aussi un **QR code** de ce lien. Il se scanne **depuis l'appli** (« Rejoindre » → « 📷 Scanner le QR
  code », `QrScanner` : `BarcodeDetector` ou jsQR) : l'appareil photo du téléphone ouvrirait le lien dans le navigateur,
  où le profil de l'appli installée n'existe pas (toujours sur iPhone, souvent sur Android). Le manifeste demande quand
  même d'ouvrir les liens dans l'appli quand le système le permet (`handle_links`, `launch_handler`).

À la maison (`PVPMATHS_PUBLIC=0`, le défaut sans `DATABASE_URL`), le comportement reste celui de la v1 :
liste des profils partagée sur le réseau de confiance, pseudos uniques. Les bases SQLite de la v1 sont migrées
automatiquement.

## Mise en ligne gratuite (Render + Neon)

L'image Docker (`Dockerfile`) lance Flask seul (API + temps réel), avec
`gunicorn -w 1 --threads 64`. Un seul worker, car l'état des duels est en mémoire.

1. **Base Neon** : crée un compte sur neon.com, puis un projet (région Europe). Copie la chaîne de connexion
   `postgresql://…?sslmode=require`.
2. **Serveur Render** : sur render.com, choisis *New → Blueprint*, sélectionne ce dépôt (le fichier `render.yaml`
   est détecté), puis colle la chaîne Neon dans `DATABASE_URL`. Le déploiement démarre tout seul, puis à chaque push sur `main`.
3. Héberge l'interface sur Vercel (section suivante), ouvre son adresse sur le téléphone, puis **Installer** (Android/Chrome) ou
   *Partager → Sur l'écran d'accueil* (iPhone).
4. Facultatif, pour l'APK : ajoute une variable de dépôt GitHub `PVPMATHS_SERVER_URL` avec l'adresse Render.
   Le workflow l'intègre à l'APK.

Limites du gratuit : le service Render s'endort après 15 minutes sans activité et met environ une minute
à se réveiller. L'app s'ouvre quand même tout de suite (interface en cache) et affiche
« Le serveur se réveille… ». Neon offre 1 Go de stockage et met la base en pause quand elle ne sert pas.

### Interface sur Vercel

L'interface peut être hébergée sur Vercel, Flask restant sur Render : elle s'ouvre même quand Render dort.

1. Sur vercel.com : *Add New → Project*, importe ce dépôt, choisis **Root Directory** = `frontend` (Vite est détecté).
2. Ajoute la variable `VITE_DEFAULT_SERVER` = `https://<nom>.onrender.com`, **sans** `/` final, puis déploie.

3. Sur Render, ajoute `PVPMATHS_WEB_URL` = l'adresse Vercel : Flask y redirige les visiteurs au lieu de servir l'interface.

`render.yaml` ignore les commits qui ne touchent que l'interface : Flask ne redémarre pas.
Les profils sont enregistrés par adresse web : pour passer de l'une à l'autre, utilise le code de profil.

### Partie sur grand écran (PC, TV)

Ouvre `/#/ecran` sur l'ordinateur ou la TV (ou « Diffuser une partie sur cet écran » à l'accueil) : l'écran affiche un QR code,
jusqu'à 12 joueurs rejoignent avec leur téléphone, et la partie se lance depuis l'écran. Il est l'hôte, mais ne joue pas :
s'il est coupé ou rechargé, la partie continue et il y revient tout seul.

## Installation à la maison

### 1. Serveur (sur l'ordinateur de la maison)

```bash
cd backend
python -m venv .venv && source .venv/bin/activate      # Windows : .venv\Scripts\activate
pip install -r requirements.txt
python run.py
```

Le terminal affiche l'adresse à utiliser sur les autres appareils, par exemple `http://192.168.1.20:5000`.
Si besoin, autorise Python dans le pare-feu, sur le réseau privé.

Variables d'environnement facultatives : `PVPMATHS_PORT`, `PVPMATHS_DB` (chemin de la base),
`PVPMATHS_DISCOVERY` / `PVPMATHS_DISCOVERY_PORT` (balise de découverte),
`PVPMATHS_SECRET`, `PVPMATHS_CORS`.

### 2. Interface web (servie par le serveur)

```bash
cd frontend
npm install
npm run build          # produit frontend/dist, que Flask sert automatiquement
```

Ensuite, n'importe quel navigateur du réseau ouvre `http://<ip-du-pc>:5000` : ordinateur, tablette ou téléphone.

Pour développer avec rechargement à chaud : lance `python run.py` d'un côté et `npm run dev` de l'autre
(Vite redirige `/api` et `/socket.io` vers le port 5000).

### 3. Application Android (Capacitor 8)

**APK automatique (GitHub Actions)** : à chaque push sur `main`, le workflow `.github/workflows/android.yml`
lance les tests, construit l'APK et le publie dans la pré-version **« derniere-version »**
(onglet *Releases* du dépôt). Il suffit d'ouvrir ce lien depuis le téléphone, d'autoriser l'installation
depuis cette source et d'installer. Un tag `vX.Y.Z` (`git tag v1.0.0 && git push --tags`) crée une
version publiée. Le build est aussi lançable à la main (*Actions → Tests et APK Android → Run workflow*).
L'APK est signé avec la clé de debug : parfait pour la famille, pas pour le Play Store.

**Build local**, avec Android Studio :

Il faut un JDK 21 et un SDK Android récent.

```bash
cd frontend
npm run cap:sync       # build + copie dans android/
npx cap open android   # ouvre Android Studio → Run, ou Build > Build APK(s)
```

**Recherche automatique du serveur** : au premier lancement, l'app trouve seule le PC qui fait tourner
`python run.py` et s'y connecte s'il n'y en a qu'un. Si l'adresse change ensuite (partage de connexion,
box redémarrée), l'app s'en rend compte au démarrage et retrouve le serveur toute seule. La saisie
manuelle reste possible dans Réglages.

Fonctionnement, en deux voies lancées en parallèle :
1. le serveur diffuse toutes les 2 s une annonce UDP broadcast sur le port 5001
   (`{"app":"pvpmaths","port":5000,"name":"<nom du PC>"}`), que le plugin Android natif
   `LanDiscoveryPlugin.java` écoute avec un `MulticastLock` ;
2. en secours, si le réseau filtre le broadcast, l'app balaie le /24 de chaque interface du téléphone
   (Wi-Fi ou point d'accès) sur le port 5000.

Chaque candidat est confirmé par `GET /api/health`, qui renvoie `"app": "pvpmaths"`.
La balise se désactive avec `PVPMATHS_DISCOVERY=0`.
Le projet Android est déjà configuré pour joindre un serveur HTTP local : schéma `http`, `usesCleartextTraffic`
et `network_security_config.xml`.

## Tests

```bash
cd backend && pip install -r requirements-dev.txt
python -m pytest -q                                    # SQLite (maison + public)
PVPMATHS_TEST_PG=postgresql://… python -m pytest -q    # + PostgreSQL : 252 tests
cd frontend && npm run typecheck
```

La CI GitHub Actions lance les tests sur SQLite et PostgreSQL, construit et démarre l'image Docker
de production, puis construit l'APK.

Les tests backend couvrent :

- la cohérence de chaque générateur, à chaque niveau de chaque notion (CP à expert) ;
- le test de placement (un joueur simulé de chaque niveau est placé à un niveau près) ;
- les règles adaptatives ;
- le cycle complet des sessions solo ;
- un duel complet à deux joueurs via Socket.IO : création, droits de l'hôte, double réponse refusée, classement,
  enregistrement en base, revanche ;
- le transfert d'hôte et le nettoyage des salles ;
- la confidentialité des profils en ligne : accès refusé sans le bon jeton, aucune liste, transfert par code ;
- la migration d'une base SQLite de la v1.

## Pistes pour la suite

- **iOS** : `npx cap add ios`, rien à changer dans le code.
- **Handicap parent/enfant en duel**, par exemple plus de temps ou des questions plus difficiles pour l'adulte.
- **Espace parent** : export de la progression, réglage des notions travaillées en classe cette semaine.

## Voix naturelles (Piper)

Les voix de l'appareil sont souvent robotiques ; *Moi → Voix de lecture → Voix naturelles à télécharger*
propose des voix [Piper](https://github.com/rhasspy/piper) (licences libres), synthétisées **dans l'application**,
sans serveur :

- **le moteur** est livré avec l'application dans `piper/` (≈ 29 Mo, copié depuis `onnxruntime-web` et
  `@diffusionstudio/piper-wasm` par un petit plugin de `vite.config.ts`) ; il n'est jamais préchargé par le
  service worker et n'est lu que si on choisit une voix Piper ;
- **la voix** (modèle ONNX ≈ 64 Mo) est téléchargée une fois depuis `huggingface.co/rhasspy/piper-voices`
  et rangée dans le cache du navigateur (`pvpmaths-piper`) ; ensuite tout marche sans Internet ;
- **la synthèse** tourne dans un worker (`services/piper/`) : espeak-ng (WebAssembly) transforme le texte en
  phonèmes, ONNX Runtime les transforme en son ; on lit phrase par phrase, la suivante se prépare pendant
  qu'on écoute la précédente, et les dernières phrases restent en mémoire (relire est immédiat) ;
- une voix Piper téléchargée passe en tête : c'est elle que choisit « Automatique » ; si elle ne peut pas lire
  (voix effacée, moteur indisponible), une voix de l'appareil prend le relais.

## Les amis

*Moi → Mes amis* : chaque joueur a un **code d'ami** (6 caractères, comme `K7P-2QX`, sans 0/O ni 1/I/L pour
se recopier sans erreur). On donne son code en vrai ; l'autre le tape et envoie une demande, qu'il faut accepter.

- Pas de recherche par pseudo : on ne peut trouver un enfant que si on a son code, et le code seul ne suffit pas.
  Si deux joueurs s'ajoutent l'un l'autre, ils deviennent amis tout de suite.
- La fiche d'un ami : son bateau, son équipage, ses badges, et ses stats à côté des miennes (niveau, étoiles des îles,
  équipage, carte d'Odile, secrets, série du défi du jour, duels, record chrono). Que des choses dont on peut être fier :
  ni erreurs, ni taux de réussite, ni notions fragiles.
- Refuser, annuler ou retirer un ami : la relation disparaît des deux côtés. 50 amis et 20 demandes en attente au plus.
- Serveur : `app/friends.py` (mélangé au dépôt), tables `friend_codes` et `friendships`,
  `GET|POST /api/profiles/<id>/amis`, `POST …/amis/<ami>/accepter`, `DELETE …/amis/<ami>`, `GET …/amis/<ami>` (stats).

### Défier un ami : en même temps ou chacun à son heure

Sur la fiche d'un ami, *⚔️ Défier* : on choisit une notion, une difficulté, 5, 10 ou 15 questions et le temps par
question (les réglages du duel). L'ami reçoit le défi tout de suite, avec **les mêmes questions**.

- Chacun joue sa course quand il veut. Si l'autre joue au même moment, on le voit : « 🟢 Lina joue en ce moment !
  Rejoins la course » (Mes amis, Moi, et l'écran du défi). On peut rejoindre en cours de partie.
- Le bateau de l'autre navigue à côté du mien. Pour chaque question qu'il a déjà jouée, il avance au moment où il
  avait répondu (« Lina avait déjà répondu ici… ») ; s'il joue en même temps, ses réponses arrivent au fur et à
  mesure (l'écran du défi regarde où il en est toutes les 2,5 s). S'il a fini, c'est son **bateau fantôme** 👻.
- Celui qui finit le premier attend l'arrivée de l'autre sur l'écran du défi, ou la retrouve plus tard (🆕).
- Le plus de bonnes réponses gagne ; à égalité, les points de rapidité départagent, et sinon c'est une égalité.
  *Revanche* relance un défi avec les mêmes réglages.
- Le serveur chronomètre chaque question (recharger la page ne relance pas le chrono) et ne donne jamais les réponses
  avant qu'on ait répondu. Les questions ratées vont dans le cahier d'erreurs, comme ailleurs.
- XP : 5 par bonne réponse, +20 au gagnant. Les défis comptent dans les duels joués et gagnés.
- Un défi reste ouvert 7 jours après sa création. 10 défis envoyés en cours au plus, dont 3 par ami.
- *Moi* et *Mes amis* signalent les défis à relever et les résultats arrivés.
- Serveur : `app/challenges.py`, table `challenges`, `GET|POST /api/profiles/<id>/defis`, `GET …/defis/<défi>`,
  `POST …/defis/<défi>/question`, `POST …/defis/<défi>/reponse`. Les questions sont tirées par `round_question`,
  la même fonction que le duel.

## Le secret de l'archipel (bouteilles à la mer)

La Capitaine Odile Brouillon, cartographe de la légende, a caché une seizième île, l'Île Oubliée, et semé les
morceaux de sa carte dans tout l'archipel. Ses messages sont écrits dans le langage des métiers (et très mal) :
**chaque bouteille ne se lit qu'avec le membre d'équipage de ce métier à bord**, c'est-à-dire une fois son île terminée.

- Les bouteilles flottent sur la carte du monde, comme les épaves ; près d'une bouteille illisible, on apprend
  qui saurait la lire.
- Une énigme (`backend/app/pedagogy/enigmes/<métier>.toml`) : une découverte, le message d'Odile, puis 2 ou 3
  étapes. À chaque étape, le membre d'équipage explique un vrai bout de culture de son métier (la règle des
  douzièmes des marins, par exemple), parfois avec un tableau, puis pose une question de CM2. Les nombres sont fixes :
  l'énigme fait partie de l'histoire.
- Jamais bloqué : une erreur donne une explication (erreurs prévues dans `diagnostics`) et une piste, on réessaie ;
  une deuxième erreur montre la correction et on passe à l'étape suivante.
- La récompense : un morceau de la carte (un par membre d'équipage, 15 en tout), de l'or, de l'XP et une page du
  **journal d'Odile** (*Moi → Le journal d'Odile*), qui raconte le monde petit à petit.
- **La carte d'Odile** se reconstitue dans le journal : un vrai plan de l'archipel découpé en 5 × 3 cases
  (`fragment` = numéro de la case, ligne par ligne). Les cases manquantes restent des trous dans le parchemin ;
  la dernière trouvée, celle de l'astronome, montre l'Île Oubliée (`ILE_OUBLIEE`) dans son brouillard.
- **Les bouteilles à deux bouchons** (`enigmes/duo-*.toml`, champ `aide`) : en verre ambré sur la carte, elles ne
  se lisent qu'avec **deux** membres d'équipage à bord, et chacun explique ses étapes (`par`). Elles rapportent
  les 5 **secrets du brouillard**, ce qu'il faudra pour aborder l'Île Oubliée : la soupe (Pedro et Inès),
  la mer d'huile (Elsa et Gwen), la chanson des rameurs (Rosa et Mia), le signal du phare (Noé et Jules)
  et la nuit de la pleine lune (Nora et Gwen).
- Serveur : `pedagogy/enigmes.py` (chargement et vérification des fichiers, correction), table `enigma_progress`,
  `GET /api/profiles/<id>/enigmes`, `GET|POST /api/profiles/<id>/enigmes/<énigme>`.

Les 15 bouteilles sont écrites, une par membre d'équipage : les marées (Gwen), le pain (Chloé), le champ (Inès), la soupe (Pedro), les cernes des arbres (Elsa),
le rythme (Rosa), la piste du stade (Mia), les doses du vétérinaire (Théo), le plan à l'échelle (Noa), le vieux train
(Jules), les boucles d'un programme (Noé), la symétrie d'une broderie (Lou), les engrenages (Ada), l'eau des pompiers
(Morel) et les étoiles (Nora). Chaque page du journal donne un indice pour la suite : l'Île Oubliée ne s'ouvre qu'à
un équipage, sur une mer calme, à la pleine lune.

**L'histoire se lit dans l'ordre de découverte.** Comme chaque profil a son propre ordre des îles, la N-ième bouteille
d'Odile résolue donne toujours la N-ième page du journal (« Jour 1 », puis « Jour 9 »…) et le même morceau de carte,
lue par le membre d'équipage qui vient de monter à bord. Le message et la récompense disent « le {rang} morceau » :
le serveur y met « premier », « deuxième »… selon la place de la bouteille, retenue au moment où on la résout
(colonne `rang` d'`enigma_progress`). La bouteille de Nora reste la dernière : elle ne se lit qu'une fois les
14 autres résolues, et c'est elle qui montre où se cache l'Île Oubliée.

### L'Île Oubliée (la grande énigme finale)

- **Sur la carte**, au nord-est du phare de l'Île Néon, un banc de brouillard immobile : un obstacle, le bateau en fait
  le tour. Devant, un panneau dit ce qui manque (les morceaux de la carte d'Odile, puis les secrets du brouillard).
- **Elle sort du brouillard** quand la carte est complète (15 morceaux) et que les 5 secrets sont trouvés : une petite
  île avec un grand arbre couvert de bouteilles. Le journal le signale aussi.
- **La finale** (`backend/app/pedagogy/ile_oubliee.toml`, `ile_oubliee.py`) : l'arrivée, puis six étapes qui reprennent
  les secrets dans l'ordre du voyage (la soupe de Pedro, la pleine lune de Nora, la chanson des rameurs avec Mia,
  le signal de Noé, le brouillard qui s'écarte avec Gwen, puis la question de l'île avec Théo). Notions : contenances,
  durées, conversions, suite de nombres, proportionnalité, problème en deux étapes. Mêmes règles que les bouteilles :
  une piste, puis la correction, jamais bloqué. L'île dit alors son vrai nom (l'Île des Retrouvailles) : 50 🪙,
  50 XP, le badge 🏝️ *Retrouvailles* et la dernière page du journal, écrite par tout l'équipage.
- **Seul ou à deux** (`backend/app/expeditions.py`) : « elle s'ouvre quand on arrive ensemble ». Celui dont l'île est
  sortie du brouillard invite un ami ; l'invitation apparaît dans *Moi* et *Mes amis*. Chacun joue sur son appareil,
  à tour de rôle (le capitaine répond aux étapes 1, 3, 5, le matelot aux étapes 2, 4, 6) ; celui qui attend voit
  la même étape, peut aider, puis voit la correction. Les deux appareils se synchronisent toutes les 2 secondes.
  Chacun gagne l'XP ; l'or et le badge vont à ceux dont la carte était complète (un ami plus jeune dans l'aventure
  a vu l'île, mais doit encore finir sa carte). Une expédition qui n'avance plus disparaît au bout d'un jour.

