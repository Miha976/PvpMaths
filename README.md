# PvpMaths

Application de maths pour enfants de CM2 : entraînement en autonomie et duels en famille sur le réseau local.
Web (ordinateur, tablette, téléphone) et Android. Pas d'iOS pour l'instant.

## Pourquoi pas un simple quiz ?

Un quiz à choix multiples à difficulté fixe ne répond pas au problème : en calcul mental, l'enfant doit
**produire** le résultat (un QCM se devine), et un niveau fixe est soit trop facile, soit décourageant.
PvpMaths garde le côté ludique du quiz, avec quatre différences :

| Mécanisme | Ce que ça change pour l'enfant |
|---|---|
| **Réponse saisie** sur un grand pavé numérique (virgule comprise) | Il calcule vraiment, il ne devine pas. |
| **Difficulté adaptative** par notion (5 niveaux) : 4 réussites d'affilée → niveau suivant + une étoile ; 2 erreurs sur 3 → on redescend | Il reste dans la zone où il réussit environ 3 fois sur 4. |
| **Correction pas à pas** après chaque erreur (retenues colonne par colonne, décomposition, étapes du problème) et **indices progressifs** à la demande | L'erreur devient une leçon, comme quand un parent explique au tableau. |
| **Cahier d'erreurs** : chaque question ratée (entraînement, chrono ou duel) est reposée plus tard jusqu'à être réussie | Les points faibles reviennent jusqu'à être acquis. |

### Notions (programme de CM2)

Calcul mental + / − · Tables de multiplication · × et ÷ par 10, 100, 1000 · Opérations posées
(addition, soustraction par compensation, multiplication à 1 et 2 chiffres, division euclidienne) ·
Nombres décimaux (calcul, comparaison, arrondi) · Fractions (d'une quantité, écriture décimale) ·
Résolution de problèmes (1 et 2 étapes, monnaie, durées, division avec reste).

### Modes de jeu

- **Entraînement du jour** : 10 questions tirées en priorité dans les notions les moins maîtrisées.
- **Entraînement par notion** : 10 questions sur une seule notion.
- **Défi chrono** : un maximum de calculs mentaux en 60 secondes, avec un record personnel.
- **Cahier d'erreurs** : révision des questions ratées.
- **Duel en famille** (réseau local, de 2 à 6 joueurs) : l'hôte choisit la notion, la difficulté, le nombre de questions
  et le temps de réponse. Tout le monde reçoit la même question en même temps. Une bonne réponse rapporte 100 points,
  plus un bonus de vitesse et un bonus de série. Revanche en un clic.
- **Profil** : un pseudo et un avatar. Le profil garde le niveau et l'XP, les étoiles par notion, les badges,
  l'activité des 14 derniers jours et les statistiques de duel.

## Architecture

```
pvpmaths/
├── backend/                     Python, Flask + Flask-SocketIO
│   ├── run.py                   lance le serveur (0.0.0.0:5000) et affiche l'adresse LAN
│   ├── app/
│   │   ├── __init__.py          fabrique de l'app (REST + Socket.IO + service du build web)
│   │   ├── db.py                SQLite (mode WAL)
│   │   ├── repositories.py      profils, progression, erreurs, historique, badges
│   │   ├── sessions.py          sessions solo (entraînement, chrono, révision)
│   │   ├── pedagogy/
│   │   │   ├── generators.py    7 notions × 5 niveaux, indices et corrections
│   │   │   └── adaptive.py      règles de montée et de descente de niveau, XP
│   │   ├── realtime/
│   │   │   ├── rooms.py         état des duels en mémoire (salles, scores, chrono)
│   │   │   └── events.py        événements Socket.IO + boucle de jeu
│   │   └── routes/api.py        API REST
│   └── tests/                   pytest (générateurs, moteur adaptatif, API, duel complet)
└── frontend/                    React + TypeScript (MVVM), Tailwind compilé avec SCSS, Capacitor
    ├── src/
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

### Temps réel et base de données

- **Transport** : Socket.IO (WebSocket) via Flask-SocketIO en mode `threading` avec `simple-websocket`.
  On a de vrais WebSockets sans eventlet ni gevent.
- **État des parties en cours : en mémoire**, dans le processus serveur (`realtime/rooms.py`).
  C'est la solution la plus rapide pour un duel local : aucun aller-retour disque pendant une manche.
  Le serveur est le seul arbitre : il génère la question, chronomètre et corrige. La réponse n'est jamais envoyée
  aux clients avant la correction.
- **Persistance : SQLite en mode WAL.** Elle stocke ce qui doit survivre : profils, progression, cahier d'erreurs et
  historique. C'est un seul fichier, il n'y a rien à installer, et les lectures restent possibles pendant les écritures.
  Les résultats d'un duel sont écrits une seule fois, à la fin de la partie.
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

## Installation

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
cd backend && python -m pytest -q      # 53 tests
cd frontend && npm run typecheck
```

Les tests backend couvrent :

- la cohérence de chaque générateur (7 notions × 5 niveaux × 500 tirages) ;
- les règles adaptatives ;
- le cycle complet des sessions solo ;
- un duel complet à deux joueurs via Socket.IO : création, droits de l'hôte, double réponse refusée, classement,
  enregistrement en base, revanche ;
- le transfert d'hôte et le nettoyage des salles.

## Pistes pour la suite

- **iOS** : `npx cap add ios`, rien à changer dans le code.
- **Handicap parent/enfant en duel**, par exemple plus de temps ou des questions plus difficiles pour l'adulte.
- **Espace parent** : export de la progression, réglage des notions travaillées en classe cette semaine.
