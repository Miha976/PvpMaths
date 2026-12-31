# AnliQuiz : note de conception

*Décision du 31 décembre 2026.*

## Pourquoi cette note

AnliQuiz est parti d'un outil de maths pour le CM2 avec suivi de la progression, puis il est devenu un quiz de
culture générale de Mayotte. Le résultat était un hybride entre outil pédagogique et jeu, où chaque nouvelle idée
devait servir les deux. L'appli s'alourdissait sans gagner en clarté.

**Décision : AnliQuiz est un jeu de quiz tout public.** L'outil pédagogique reviendra plus tard, une fois que les
tests auront donné assez d'informations. Le concevoir est d'abord un travail d'enseignant.

## La promesse

Un quiz sur Mayotte et les maths, auquel on joue à plusieurs, en famille ou entre amis, sur un téléphone ou sur un
grand écran, avec un rendez-vous chaque jour.

Pour juger une nouvelle idée, une seule question : **est-ce qu'elle rend une partie plus amusante, ou plus facile à
lancer à plusieurs ?** Si ce n'est pas le cas, elle attend.

## Ce qui est au cœur du jeu

- **À plusieurs** : parties par code de partie ou QR code, partie sur grand écran (`/#/ecran`), défis entre amis en
  même temps ou chacun à son heure.
- **Rendez-vous quotidiens** : le défi du jour et sa série, le casse-tête du jour.
- **Thèmes** :
  - culture de Mayotte : géographie, lieux, histoire, sciences et découvertes ;
  - maths en thèmes de quiz : calcul, logique, casse-têtes, défi chrono, avec 5 crans de difficulté.
- **Profil et social** : XP, badges, amis.
- **Accessibilité** : la lecture à voix haute reste.

## Ce qui est simplifié

- **Niveau adaptatif** : il règle toujours la difficulté des maths, mais n'affiche plus rien (pas de message de
  niveau ni d'étoile par notion).
- **Correction** : la bonne réponse et les trois dernières lignes de l'explication au plus. Plus de diagnostic de
  l'erreur. La remarque sur une réponse juste écrite autrement (« 1 h 30, c'est 90 min ») reste.
- **« Entraînement du jour »** devient **« Maths du jour »** : 10 questions variées à sa mesure.

## Ce qui est masqué (code et données conservés)

Tout est réglé par des interrupteurs dans `frontend/src/features.ts`. Repasser une valeur à `true` remet la
fonction en place.

| Interrupteur | Ce qu'il masque |
|---|---|
| `AVENTURE` | Carte de l'archipel, îles, missions métiers, équipage, bouteilles et journal d'Odile, Île Oubliée |
| `BATEAUX` | Course en mer derrière les questions, régate en duel, mode coopératif « Équipage », chantier naval et pièces d'or |
| `PEDAGOGIE` | Test de placement, indices, correction pas à pas, schéma en barres, « On le fait ensemble ? », diagnostic de l'erreur, messages de niveau par notion |
| `MENUS.progression`, `MENUS.parents`, `MENUS.erreurs` | Progression par notion, espace parents, cahier d'erreurs |
| `SHOW_REAL_LIFE` (`TrainingScreen.tsx`) | Mode « Maths de la vraie vie » |

Le serveur n'a pas changé : il enregistre toujours chaque réponse (notion, niveau, juste ou faux, temps). Ce sont
les données dont la future version pédagogique aura besoin.

## Navigation

Quatre onglets : **Accueil**, **S'entraîner**, **À plusieurs**, **Moi**.

## Pistes compatibles avec cette direction

Inspirées de ce qui fait marcher Kahoot :
- mise en scène des parties : musique de compte à rebours, classement entre les questions (« à X points de… »),
  podium final ;
- en partie sur grand écran, le téléphone sert seulement à répondre et l'énoncé reste au tableau ;
- plus tard : des quiz créés par les joueurs (éditeur, partage, modération).
