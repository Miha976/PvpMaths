-- Les données de l'outil d'édition, dans leur propre schéma : aucune table du jeu n'est touchée.
CREATE SCHEMA IF NOT EXISTS contenu;

CREATE TABLE IF NOT EXISTS contenu.membre (
    id     INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email  TEXT NOT NULL UNIQUE CHECK (email = lower(email)),
    nom    TEXT NOT NULL,
    role   TEXT NOT NULL CHECK (role IN ('auteur', 'relecteur', 'admin')),
    actif  BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS contenu.source (
    cle       TEXT PRIMARY KEY,
    titre     TEXT NOT NULL,
    url       TEXT NOT NULL,
    verifie   DATE NOT NULL,
    -- comment la page a été lue ; « inconnue » pour les sources reprises du jeu, à revérifier
    lecture   TEXT NOT NULL DEFAULT 'inconnue' CHECK (lecture IN ('inconnue', 'extrait', 'entiere')),
    revision  INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS contenu.question (
    id          TEXT PRIMARY KEY,          -- ne change jamais : le jeu s'en sert pour l'historique des joueurs
    matiere     TEXT NOT NULL,
    ordre       INTEGER GENERATED ALWAYS AS IDENTITY,
    retiree_le  TIMESTAMPTZ
);

-- L'état porte sur la version : corriger une question en jeu ouvre une nouvelle version, l'ancienne reste en jeu.
CREATE TABLE IF NOT EXISTS contenu.version (
    id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    question_id  TEXT NOT NULL REFERENCES contenu.question(id) ON DELETE CASCADE,
    numero       INTEGER NOT NULL,
    niveau       INTEGER NOT NULL,
    enonce       TEXT NOT NULL,
    choix        TEXT[] NOT NULL,          -- le premier est le bon
    explication  TEXT NOT NULL,
    source       TEXT REFERENCES contenu.source(cle),
    jusqu_au     DATE,
    etat         TEXT NOT NULL CHECK (etat IN ('brouillon', 'a_relire', 'relue', 'publiee', 'remplacee')),
    reprise      BOOLEAN NOT NULL DEFAULT FALSE,   -- déjà en jeu avant l'outil, jamais relue
    revision     INTEGER NOT NULL DEFAULT 1,       -- pour refuser d'écraser le travail de quelqu'un d'autre
    maj_le       TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (question_id, numero)
);
CREATE UNIQUE INDEX IF NOT EXISTS version_en_jeu ON contenu.version (question_id) WHERE etat = 'publiee';
CREATE UNIQUE INDEX IF NOT EXISTS version_en_cours ON contenu.version (question_id) WHERE etat IN ('brouillon', 'a_relire', 'relue');

-- Tous ceux qui ont écrit dans une version : aucun d'eux ne pourra la valider.
CREATE TABLE IF NOT EXISTS contenu.version_auteur (
    version_id  INTEGER NOT NULL REFERENCES contenu.version(id) ON DELETE CASCADE,
    membre_id   INTEGER NOT NULL REFERENCES contenu.membre(id),
    PRIMARY KEY (version_id, membre_id)
);
