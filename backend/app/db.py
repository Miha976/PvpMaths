"""Persistance SQLite.

Choix d'architecture pour le temps réel :
- L'état d'une partie en cours (joueurs, question courante, chrono, scores) vit en MÉMOIRE
  dans le processus serveur (voir realtime/rooms.py). C'est la solution la plus rapide
  (zéro aller-retour disque) et la plus simple pour un réseau familial.
- SQLite (mode WAL) ne stocke que ce qui doit survivre : profils, progression,
  cahier d'erreurs, historique. Zéro installation, un seul fichier, lectures
  concurrentes pendant les écritures.
Redis n'apporterait rien ici (un seul processus, quelques joueurs) et ajouterait un
service à installer chez soi.
"""
from __future__ import annotations

import sqlite3
import threading
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS profiles (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    pseudo        TEXT NOT NULL UNIQUE COLLATE NOCASE,
    avatar        TEXT NOT NULL DEFAULT '🦊',
    xp            INTEGER NOT NULL DEFAULT 0,
    chrono_best   INTEGER NOT NULL DEFAULT 0,
    duels_played  INTEGER NOT NULL DEFAULT 0,
    duels_won     INTEGER NOT NULL DEFAULT 0,
    best_streak   INTEGER NOT NULL DEFAULT 0,
    created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS skill_progress (
    profile_id  INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    skill       TEXT NOT NULL,
    level       INTEGER NOT NULL DEFAULT 1,
    streak      INTEGER NOT NULL DEFAULT 0,
    recent      TEXT NOT NULL DEFAULT '',
    answered    INTEGER NOT NULL DEFAULT 0,
    correct     INTEGER NOT NULL DEFAULT 0,
    mastered    INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (profile_id, skill)
);

CREATE TABLE IF NOT EXISTS mistakes (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    profile_id    INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    skill         TEXT NOT NULL,
    level         INTEGER NOT NULL,
    question_json TEXT NOT NULL,
    given_answer  TEXT,
    created_at    TEXT NOT NULL DEFAULT (datetime('now')),
    resolved_at   TEXT
);
CREATE INDEX IF NOT EXISTS idx_mistakes_open ON mistakes(profile_id, resolved_at);

CREATE TABLE IF NOT EXISTS activity (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    profile_id  INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    mode        TEXT NOT NULL,          -- training | chrono | review | duel
    skill       TEXT,
    answered    INTEGER NOT NULL DEFAULT 0,
    correct     INTEGER NOT NULL DEFAULT 0,
    score       INTEGER NOT NULL DEFAULT 0,
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_activity_profile ON activity(profile_id, created_at);
"""


class Database:
    def __init__(self, path: str | Path):
        self.path = str(path)
        self._local = threading.local()
        self._write_lock = threading.Lock()
        if self.path != ":memory:":
            Path(self.path).parent.mkdir(parents=True, exist_ok=True)
        with self.connect() as conn:
            conn.executescript(SCHEMA)

    def connect(self) -> sqlite3.Connection:
        conn = getattr(self._local, "conn", None)
        if conn is None:
            conn = sqlite3.connect(self.path, check_same_thread=False, timeout=10)
            conn.row_factory = sqlite3.Row
            conn.execute("PRAGMA foreign_keys = ON")
            conn.execute("PRAGMA journal_mode = WAL")
            conn.execute("PRAGMA synchronous = NORMAL")
            self._local.conn = conn
        return conn

    def query(self, sql: str, params: tuple = ()) -> list[sqlite3.Row]:
        return self.connect().execute(sql, params).fetchall()

    def one(self, sql: str, params: tuple = ()) -> sqlite3.Row | None:
        return self.connect().execute(sql, params).fetchone()

    def execute(self, sql: str, params: tuple = ()) -> int:
        with self._write_lock:
            conn = self.connect()
            cur = conn.execute(sql, params)
            conn.commit()
            return cur.lastrowid
