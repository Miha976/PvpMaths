# Outil d'édition des questions sur Mayotte

Un site privé, séparé du jeu, pour écrire, vérifier et envoyer en relecture les questions.
La relecture, la publication vers le jeu et la connexion en ligne (Neon Auth) restent à faire.

- `outil/` : API Flask et base PostgreSQL (schéma `contenu`, aucune table du jeu).
- `web/` : interface React. L'aperçu utilise les composants du jeu (`frontend/src`).
- Le format et les règles des questions sont dans `backend/contenu`, partagés avec le jeu.

## Essayer sur son ordinateur

Il faut Python 3.11+, Node 20+ et un PostgreSQL local. Avec Docker :

    docker run -d --name editeur-pg -p 127.0.0.1:5433:5432 -e POSTGRES_PASSWORD=local -e POSTGRES_DB=editeur postgres:16

Premier terminal, depuis `editeur/` :

    pip install -r requirements.txt
    export EDITEUR_DATABASE_URL=postgresql://postgres:local@127.0.0.1:5433/editeur EDITEUR_DEV=1
    python -m outil.commandes schema
    python -m outil.commandes reprise
    python -m outil.commandes admin moi@exemple.fr Moi
    flask --app app run -p 5010

Sous Windows (PowerShell), remplacer `export A=x B=y` par `$env:A="x"; $env:B="y"`.

Second terminal, depuis `editeur/web/` : `npm install`, puis `npm run dev`, et ouvrir http://localhost:5180.

`EDITEUR_DEV=1` permet d'entrer sans mot de passe : l'outil le refuse si la base n'est pas sur cette machine.

## Tests

    pip install -r requirements-dev.txt
    EDITEUR_TEST_PG=postgresql://…/editeur_test python -m pytest tests    # base vidée à chaque test
