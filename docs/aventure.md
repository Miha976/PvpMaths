# L'archipel des métiers : jeu d'aventure 2D

Ce document garde les décisions prises pour passer des « missions métiers » à un jeu d'aventure 2D,
jouable sur ordinateur et sur mobile (PWA et APK Capacitor).

## Le principe

Chaque métier est une **île**, avec son propre climat lié au métier : volcan et cendres pour le pompier,
nuit éternelle pour l'astronome, brume de farine pour le boulanger, etc. On navigue en bateau entre les îles.
Une fois amarré à une île, on choisit une mission, puis on répond aux questions comme avant.

L'idée des îles à climat vient des mangas d'aventure en mer, mais le nom, le style graphique et les
personnages sont entièrement les nôtres.

## Décisions

| Sujet | Décision |
|---|---|
| Moteur | **Phaser 4** pour le monde (mer, îles, bateau, météo). Les questions, le pavé et les menus restent en **React** (MVVM conservé). |
| Lien jeu ↔ React | Un bus d'événements typé (`WorldBridge`). Le jeu ne fait aucun appel réseau. |
| Navigation | **On touche ou on clique une destination.** Le bateau y va seul en contournant les îles (A* sur une grille, puis lissage). Sur ordinateur, on peut aussi barrer au clavier : flèches, ZQSD ou WASD. |
| Course | ✅ **La course en mer vers l'île** remplace la traversée du lac. Le poursuivant apparaît sur la mer derrière le bateau. Les règles de `race.py` n'ont pas changé. |
| Sur l'île | ✅ **On débarque et on marche** avec son avatar jusqu'aux habitants : un par étape, chacun avec son nom et son icône (`pnj` dans le TOML). Chaque habitant raconte le contexte de son étape, puis on accepte la mission. La liste des missions reste accessible depuis le panneau du ponton. |
| Ouverture du monde | **Les îles se débloquent avec les étoiles.** On compte le total des étoiles gagnées, tous métiers confondus (`ile.etoiles` dans le TOML). Trois îles sont ouvertes dès le départ. Le test vérifie qu'on atteint toutes les îles même avec une seule étoile par étape. |
| Graphismes | ✅ **Style « carnet de bord »** (`inkStyle.ts`) : l'archipel est une carte dessinée dans un cahier d'écolier. Couleurs à l'aquarelle (aplats légers, taches, bord plus foncé là où la peinture sèche), contours à l'encre tracés deux fois comme à la main, grain du papier, écritures à l'encre détourées de papier. Les couleurs sont celles de l'interface (encre `#1D2B53`, papier, surligneur jaune). Tout reste dessiné par le code (Canvas 2D) : aucune image à télécharger. |
| Brouillard | ✅ Ce que le bateau n'a jamais vu est la **page blanche du cahier**, avec ses lignes. Le bateau découvre la carte autour de lui (420 px) ; les eaux des trois îles de départ sont déjà dessinées. Un « ? » jaune signale une île encore cachée : on peut le toucher pour y aller. La liste des îles dit « Terre inconnue » tant qu'on ne l'a pas vue. |
| Sons | ✅ Petits sons synthétisés (Web Audio, aucun fichier) : cloche au ponton, carillon « terre en vue », deux notes graves pour une île fermée, bonjour d'un habitant. Pendant la course, un son par réponse, le plus important seulement (`raceSound`) : arrivée (petite fanfare) > rattrapé (grondement) > on repart > meilleur ou moins bon bateau > le poursuivant se rapproche (deux bips) > bouée passée (gerbe d'eau et « ding ») ou erreur (deux notes douces). Bouton 🔊/🔇 dans le bandeau de la carte, de l'île et de la mission ; choix retenu sur l'appareil. |
| Netteté | Le canevas est en pixels réels de l'écran (densité limitée à 2), puis réduit en CSS. |
| Poids | Phaser fait environ 390 Ko compressés. Il est chargé à la demande, seulement sur la carte, et mis en cache par la PWA. |
| Économie | La météo n'est animée que pour les îles à l'écran, et le jeu se met en pause quand l'onglet est caché. Si l'appareil demande moins d'animations, il n'y a plus de particules : il reste seulement le halo de couleur de chaque climat. |
| Accessibilité | Une liste des îles permet de choisir une destination sans viser sur la carte (clavier, lecteur d'écran). Les annonces se font en texte. La liste des missions (`/metiers`) reste disponible. |

## Ajouter un métier, donc une île

Tout se fait dans le TOML du métier, sans code :

```toml
ile = { nom = "Île du Volcan", biome = "volcan", climat = "cendres", x = 3950, y = 1250, etoiles = 54 }
```

- `biome` : le paysage dessiné. Valeurs possibles : marees, doree, prairie, epices, brumes, echos, stade, jungle,
  chantier, cimes, neon, soie, engrenages, volcan, nuit.
- `climat` : la météo. Valeurs possibles : soleil, pluie, orage, neige, brouillard, cendres, etoiles, vapeur, vent,
  petales, farine, chaleur.
- `x`, `y` : la position sur la carte, qui fait 4400 × 2600. Il faut au moins 400 px entre deux îles.
- `etoiles` : le total d'étoiles à gagner pour pouvoir y accoster.

Chaque étape peut aussi dire qui l'enfant rencontre sur l'île :

```toml
[[mission.etape]]
id = "demande-client"
titre = "Répondre à la demande du client"
pnj = { nom = "Mme Diallo, la directrice de l'école", icone = "👩‍🏫" }
```

Sans `pnj`, c'est « Un habitant de l'île » qui s'affiche. Les 90 étapes actuelles ont chacune leur personnage.

## Lots

1. ✅ Phaser dans React, carte du monde, bateau qui navigue (toucher, clic, clavier), 15 îles dessinées par biome,
   avec leur météo.
2. ✅ Accoster une île, ouvrir le panneau des missions, jouer, puis revenir au ponton (`/monde?ile=<metier>`).
   La position du bateau est retenue (voir le lot 4).
3. ✅ Graphismes : le style « carnet de bord » (voir les décisions), l'écume animée autour des côtes (deux anneaux qui
   s'élargissent et s'effacent, immobiles si l'appareil demande moins d'animations) et les sons.
4. ✅ Le bateau est retenu **sur le serveur**, par profil (table `world_state`, `GET/PUT /api/profiles/<id>/monde`,
   protégé par le jeton du profil) : position, île où il est amarré, îles déjà visitées. Sur un autre appareil, avec
   le code du profil, on repart du même endroit. L'appareil en garde une copie : hors ligne, la position reste
   « à envoyer » et part au serveur au prochain chargement de la carte. Le serveur ramène la position dans la carte
   et refuse un ponton sur une île fermée.
   Le brouillard aussi : la carte est découpée en cases de 100 px (1 bit par case, `explored` en hexadécimal) et
   le serveur additionne ce que chaque appareil a exploré. Côté jeu, `Exploration` (sans Phaser) tient la grille et
   `FogLayer` dessine le papier par morceaux de 400 px : seuls les morceaux touchés sont redessinés.
   Sur un nouvel appareil, le plus simple est le **QR code** de « Ma progression » : il ouvre `…/#/rejoindre?code=…`,
   qui montre le profil et demande « C'est moi ». Le code est après le `#` : il n'est jamais envoyé au serveur.
5. ✅ La course en mer (`RaceScene`) : départ d'un ponton, une porte de bouées par question, arrivée au ponton de l'île du
   métier, dessinée avec son climat. Le bateau change selon les réponses (barque, voilier, hors-bord). La forme du
   poursuivant dépend de son icône (`chaserKind`) : nuage d'orage, vague, lueur ou bateau rival. Il est placé à `gap`
   crans derrière le bateau, et la caméra zoome quand il se rapproche. Sur téléphone, la scène reste chargée mais
   cachée pendant la question, puis réapparaît animée après la réponse. Le serveur envoie l'île dans `mission.ile`.
6. ✅ L'île vue de près (`IslandScene`, écran `/ile/<metier>`) :
   - Le sol est dessiné selon le biome, avec un sentier en lacets du ponton jusqu'aux habitants, dans l'ordre des étapes.
     Le climat de l'île s'applique aussi.
   - On s'y déplace avec son avatar, en touchant ou en cliquant, ou au clavier.
   - Au-dessus de chaque habitant, un signe indique son état : ❗ pour l'étape à faire, ⭐ pour les étapes réussies,
     🔒 pour celles pas encore ouvertes.
   - Arrivé devant un habitant, une bulle de dialogue s'ouvre : son nom, le contexte de l'étape, le poursuivant,
     puis « Accepter la mission ». Un habitant dont l'étape est fermée dit laquelle il faut finir avant.
   - En fin de mission, on revient devant le même habitant (`?etape=`).
   - Une liste des habitants permet de choisir où aller sans viser sur l'écran.

## Fichiers

```
frontend/src/game/
├── world.ts          constantes du monde, données des îles, WorldBridge (événements jeu ↔ React)
├── navigation.ts     grille, A*, lissage du chemin, glissement le long des côtes (sans Phaser)
├── islandArt.ts      dessin Canvas 2D des îles, selon leur biome
├── weather.ts        halo et particules de chaque climat
├── textures.ts       textures communes (mer, bateaux, îles, écume) et style des écritures
├── inkStyle.ts       le style « carnet de bord » : aquarelle, encre, grain, page du cahier, motif de la mer
├── exploration.ts    la grille des cases explorées (sans Phaser), en hexadécimal pour le serveur
├── fog.ts            le brouillard : la page du cahier, percée là où le bateau est passé
├── WorldScene.ts     la scène Phaser : mer, îles, bateau, commandes, caméra, accostage
├── createWorld.ts    monte et démonte la carte (chargé à la demande)
├── mountGame.ts      monte une scène Phaser (canevas net en haute densité, redimensionnement)
├── islandLayout.ts   plan de l'île vue de près : ponton, sentier, places des habitants (sans Phaser)
├── IslandScene.ts    l'île vue de près : avatar, habitants, rencontres
├── createIsland.ts   monte l'île (chargée à la demande)
├── RaceScene.ts      la course en mer d'une étape : bouées, bateau, poursuivant, caméra
└── createRace.ts     monte la course et lui transmet chaque nouvel état
frontend/src/views/components/SeaRace.tsx   la course dans l'écran de mission
frontend/src/services/sfx.ts                 les sons du jeu (Web Audio), coupés ou non
frontend/src/views/screens/JoinScreen.tsx    ouvert par le QR code ou le lien d'un profil
frontend/src/viewmodels/useIslandVM.ts      habitants de l'île (une étape chacun), rencontre en cours
frontend/src/views/screens/IslandScreen.tsx l'île vue de près et la bulle de dialogue
frontend/src/viewmodels/useWorldVM.ts   îles, étoiles, île où l'on est amarré, messages
frontend/src/views/screens/WorldScreen.tsx   carte et interface par-dessus (bandeau, liste, panneau de l'île)
```
