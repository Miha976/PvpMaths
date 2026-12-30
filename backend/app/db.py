"""Persistance : SQLite (serveur à la maison) ou PostgreSQL (hébergement en ligne, ex. Neon).

Choix d'architecture pour le temps réel :
- L'état d'une partie en cours (joueurs, question courante, chrono, scores) vit en MÉMOIRE
  dans le processus serveur (voir realtime/rooms.py) : zéro aller-retour base pendant une manche.
- La base ne stocke que ce qui doit survivre : profils, progression, cahier d'erreurs, historique.

Le SQL des dépôts est écrit une seule fois, de façon portable :
- paramètres « ? » (traduits en « %s » pour PostgreSQL) ;
- dates en texte ISO 8601 UTC fournies par Python (pas de fonction de date propre à un moteur) ;
- INSERT … RETURNING id (SQLite ≥ 3.35 et PostgreSQL).
"""
from __future__ import annotations

import sqlite3
import threading
from abc import ABC, abstractmethod
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

SQLITE_SCHEMA = """
CREATE TABLE IF NOT EXISTS profiles (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    pseudo        TEXT NOT NULL,
    avatar        TEXT NOT NULL DEFAULT '🦊',
    token_hash    TEXT,
    xp            INTEGER NOT NULL DEFAULT 0,
    chrono_best   INTEGER NOT NULL DEFAULT 0,
    duels_played  INTEGER NOT NULL DEFAULT 0,
    duels_won     INTEGER NOT NULL DEFAULT 0,
    best_streak   INTEGER NOT NULL DEFAULT 0,
    recent_templates TEXT,
    gold          INTEGER NOT NULL DEFAULT 0,
    boat          TEXT,
    owned         TEXT NOT NULL DEFAULT '',
    parent_pin    TEXT,
    parent_fails  INTEGER NOT NULL DEFAULT 0,
    parent_locked TEXT,
    parent_reset  TEXT,
    island_order  TEXT,
    placed_at     TEXT,
    created_at    TEXT NOT NULL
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
    created_at    TEXT NOT NULL,
    resolved_at   TEXT,
    wreck_x       INTEGER,
    wreck_y       INTEGER,
    box           INTEGER NOT NULL DEFAULT 0,
    due_at        TEXT
);
CREATE INDEX IF NOT EXISTS idx_mistakes_open ON mistakes(profile_id, resolved_at);
CREATE TABLE IF NOT EXISTS activity (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    profile_id  INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    mode        TEXT NOT NULL,
    skill       TEXT,
    answered    INTEGER NOT NULL DEFAULT 0,
    correct     INTEGER NOT NULL DEFAULT 0,
    score       INTEGER NOT NULL DEFAULT 0,
    seconds     INTEGER NOT NULL DEFAULT 0,
    created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_activity_profile ON activity(profile_id, created_at);
CREATE TABLE IF NOT EXISTS mission_progress (
    profile_id    INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    etape         TEXT NOT NULL,
    stars         INTEGER NOT NULL DEFAULT 0,
    plays         INTEGER NOT NULL DEFAULT 0,
    completed_at  TEXT,
    PRIMARY KEY (profile_id, etape)
);
CREATE TABLE IF NOT EXISTS world_state (
    profile_id  INTEGER PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
    x           INTEGER NOT NULL,
    y           INTEGER NOT NULL,
    dock        TEXT,
    visited     TEXT NOT NULL DEFAULT '',
    explored    TEXT NOT NULL DEFAULT '',
    updated_at  TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS daily_challenge (
    profile_id  INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    day         TEXT NOT NULL,
    correct     INTEGER NOT NULL DEFAULT 0,
    total       INTEGER NOT NULL DEFAULT 0,
    created_at  TEXT NOT NULL,
    PRIMARY KEY (profile_id, day)
);
CREATE TABLE IF NOT EXISTS maintenance (
    key      TEXT PRIMARY KEY,
    done_at  TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS answer_log (
    profile_id  INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    skill       TEXT NOT NULL,
    correct     INTEGER NOT NULL,
    created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_answer_log ON answer_log(profile_id, created_at);
CREATE TABLE IF NOT EXISTS enigma_progress (
    profile_id  INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    enigme      TEXT NOT NULL,
    step        INTEGER NOT NULL DEFAULT 0,
    misses      INTEGER NOT NULL DEFAULT 0,
    solved_at   TEXT,
    rang        INTEGER,
    PRIMARY KEY (profile_id, enigme)
);
CREATE TABLE IF NOT EXISTS friend_codes (
    profile_id  INTEGER PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
    code        TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS friendships (
    requester_id  INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    target_id     INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    created_at    TEXT NOT NULL,
    accepted_at   TEXT,
    PRIMARY KEY (requester_id, target_id)
);
CREATE INDEX IF NOT EXISTS idx_friendships_target ON friendships(target_id);
CREATE TABLE IF NOT EXISTS challenges (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    from_id       INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    to_id         INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    settings      TEXT NOT NULL,
    questions     TEXT NOT NULL,
    from_run      TEXT NOT NULL DEFAULT '',
    to_run        TEXT NOT NULL DEFAULT '',
    from_done_at  TEXT,
    to_done_at    TEXT,
    from_seen     INTEGER NOT NULL DEFAULT 0,
    to_seen       INTEGER NOT NULL DEFAULT 0,
    created_at    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_challenges_from ON challenges(from_id);
CREATE INDEX IF NOT EXISTS idx_challenges_to ON challenges(to_id);
CREATE TABLE IF NOT EXISTS daily_puzzles (
    profile_id    INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    day           TEXT NOT NULL,
    kind          TEXT NOT NULL,
    seconds       INTEGER NOT NULL,
    checks        INTEGER NOT NULL DEFAULT 0,
    done_at       TEXT NOT NULL,
    PRIMARY KEY (profile_id, day, kind)
);
CREATE TABLE IF NOT EXISTS expeditions (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    host_id       INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    guest_id      INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    step          INTEGER NOT NULL DEFAULT 0,
    misses        INTEGER NOT NULL DEFAULT 0,
    last          TEXT NOT NULL DEFAULT '',
    created_at    TEXT NOT NULL,
    joined_at     TEXT,
    updated_at    TEXT NOT NULL,
    solved_at     TEXT,
    gains         TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_expeditions_host ON expeditions(host_id);
CREATE INDEX IF NOT EXISTS idx_expeditions_guest ON expeditions(guest_id);
"""

POSTGRES_SCHEMA = """
CREATE TABLE IF NOT EXISTS profiles (
    id            INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    pseudo        TEXT NOT NULL,
    avatar        TEXT NOT NULL DEFAULT '🦊',
    token_hash    TEXT,
    xp            INTEGER NOT NULL DEFAULT 0,
    chrono_best   INTEGER NOT NULL DEFAULT 0,
    duels_played  INTEGER NOT NULL DEFAULT 0,
    duels_won     INTEGER NOT NULL DEFAULT 0,
    best_streak   INTEGER NOT NULL DEFAULT 0,
    recent_templates TEXT,
    gold          INTEGER NOT NULL DEFAULT 0,
    boat          TEXT,
    owned         TEXT NOT NULL DEFAULT '',
    parent_pin    TEXT,
    parent_fails  INTEGER NOT NULL DEFAULT 0,
    parent_locked TEXT,
    parent_reset  TEXT,
    island_order  TEXT,
    placed_at     TEXT,
    created_at    TEXT NOT NULL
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
    id            INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    profile_id    INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    skill         TEXT NOT NULL,
    level         INTEGER NOT NULL,
    question_json TEXT NOT NULL,
    given_answer  TEXT,
    created_at    TEXT NOT NULL,
    resolved_at   TEXT,
    wreck_x       INTEGER,
    wreck_y       INTEGER,
    box           INTEGER NOT NULL DEFAULT 0,
    due_at        TEXT
);
CREATE INDEX IF NOT EXISTS idx_mistakes_open ON mistakes(profile_id, resolved_at);
CREATE TABLE IF NOT EXISTS activity (
    id          INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    profile_id  INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    mode        TEXT NOT NULL,
    skill       TEXT,
    answered    INTEGER NOT NULL DEFAULT 0,
    correct     INTEGER NOT NULL DEFAULT 0,
    score       INTEGER NOT NULL DEFAULT 0,
    seconds     INTEGER NOT NULL DEFAULT 0,
    created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_activity_profile ON activity(profile_id, created_at);
CREATE TABLE IF NOT EXISTS mission_progress (
    profile_id    INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    etape         TEXT NOT NULL,
    stars         INTEGER NOT NULL DEFAULT 0,
    plays         INTEGER NOT NULL DEFAULT 0,
    completed_at  TEXT,
    PRIMARY KEY (profile_id, etape)
);
CREATE TABLE IF NOT EXISTS world_state (
    profile_id  INTEGER PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
    x           INTEGER NOT NULL,
    y           INTEGER NOT NULL,
    dock        TEXT,
    visited     TEXT NOT NULL DEFAULT '',
    explored    TEXT NOT NULL DEFAULT '',
    updated_at  TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS daily_challenge (
    profile_id  INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    day         TEXT NOT NULL,
    correct     INTEGER NOT NULL DEFAULT 0,
    total       INTEGER NOT NULL DEFAULT 0,
    created_at  TEXT NOT NULL,
    PRIMARY KEY (profile_id, day)
);
CREATE TABLE IF NOT EXISTS maintenance (
    key      TEXT PRIMARY KEY,
    done_at  TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS answer_log (
    profile_id  INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    skill       TEXT NOT NULL,
    correct     INTEGER NOT NULL,
    created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_answer_log ON answer_log(profile_id, created_at);
CREATE TABLE IF NOT EXISTS enigma_progress (
    profile_id  INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    enigme      TEXT NOT NULL,
    step        INTEGER NOT NULL DEFAULT 0,
    misses      INTEGER NOT NULL DEFAULT 0,
    solved_at   TEXT,
    rang        INTEGER,
    PRIMARY KEY (profile_id, enigme)
);
CREATE TABLE IF NOT EXISTS friend_codes (
    profile_id  INTEGER PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
    code        TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS friendships (
    requester_id  INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    target_id     INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    created_at    TEXT NOT NULL,
    accepted_at   TEXT,
    PRIMARY KEY (requester_id, target_id)
);
CREATE INDEX IF NOT EXISTS idx_friendships_target ON friendships(target_id);
CREATE TABLE IF NOT EXISTS challenges (
    id            INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    from_id       INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    to_id         INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    settings      TEXT NOT NULL,
    questions     TEXT NOT NULL,
    from_run      TEXT NOT NULL DEFAULT '',
    to_run        TEXT NOT NULL DEFAULT '',
    from_done_at  TEXT,
    to_done_at    TEXT,
    from_seen     INTEGER NOT NULL DEFAULT 0,
    to_seen       INTEGER NOT NULL DEFAULT 0,
    created_at    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_challenges_from ON challenges(from_id);
CREATE INDEX IF NOT EXISTS idx_challenges_to ON challenges(to_id);
CREATE TABLE IF NOT EXISTS daily_puzzles (
    profile_id    INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    day           TEXT NOT NULL,
    kind          TEXT NOT NULL,
    seconds       INTEGER NOT NULL,
    checks        INTEGER NOT NULL DEFAULT 0,
    done_at       TEXT NOT NULL,
    PRIMARY KEY (profile_id, day, kind)
);
CREATE TABLE IF NOT EXISTS expeditions (
    id            INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    host_id       INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    guest_id      INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    step          INTEGER NOT NULL DEFAULT 0,
    misses        INTEGER NOT NULL DEFAULT 0,
    last          TEXT NOT NULL DEFAULT '',
    created_at    TEXT NOT NULL,
    joined_at     TEXT,
    updated_at    TEXT NOT NULL,
    solved_at     TEXT,
    gains         TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_expeditions_host ON expeditions(host_id);
CREATE INDEX IF NOT EXISTS idx_expeditions_guest ON expeditions(guest_id);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS token_hash TEXT;
ALTER TABLE challenges ADD COLUMN IF NOT EXISTS to_seen INTEGER NOT NULL DEFAULT 0;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS recent_templates TEXT;
ALTER TABLE world_state ADD COLUMN IF NOT EXISTS explored TEXT NOT NULL DEFAULT '';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS gold INTEGER NOT NULL DEFAULT 0;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS boat TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS owned TEXT NOT NULL DEFAULT '';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS parent_pin TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS parent_fails INTEGER NOT NULL DEFAULT 0;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS parent_locked TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS parent_reset TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS island_order TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS placed_at TEXT;
ALTER TABLE enigma_progress ADD COLUMN IF NOT EXISTS rang INTEGER;
ALTER TABLE mistakes ADD COLUMN IF NOT EXISTS wreck_x INTEGER;
ALTER TABLE mistakes ADD COLUMN IF NOT EXISTS wreck_y INTEGER;
ALTER TABLE mistakes ADD COLUMN IF NOT EXISTS box INTEGER NOT NULL DEFAULT 0;
ALTER TABLE mistakes ADD COLUMN IF NOT EXISTS due_at TEXT;
ALTER TABLE activity ADD COLUMN IF NOT EXISTS seconds INTEGER NOT NULL DEFAULT 0;
"""


def now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S")


# Opérations faites une seule fois par base, au démarrage (la clé est retenue dans la table `maintenance`).
ONE_TIME: list[tuple[str, list[str]]] = [
    # repartir proprement avec les nouveautés (pièces d'or, chantier naval, suivi des parents) : tous les profils
    # sont supprimés ; leurs données (notions, erreurs, missions, carte…) partent avec eux (ON DELETE CASCADE)
    ("reset-profils-2026-12", ["DELETE FROM profiles"]),
    # défis joués avant qu'on puisse jouer en même temps : l'ami (qui finissait toujours en second) a déjà vu le résultat
    ("defis-vus-2026-12", ["UPDATE challenges SET to_seen = 1 WHERE to_done_at IS NOT NULL"]),
]


class Database(ABC):
    dialect: str

    def run_one_time(self) -> None:
        for key, statements in ONE_TIME:
            if self.one("SELECT key FROM maintenance WHERE key = ?", (key,)):
                continue
            for sql in statements:
                self.execute(sql)
            self.execute("INSERT INTO maintenance (key, done_at) VALUES (?, ?) ON CONFLICT (key) DO NOTHING", (key, now_iso()))

    @abstractmethod
    def query(self, sql: str, params: tuple = ()) -> list[dict[str, Any]]: ...

    def one(self, sql: str, params: tuple = ()) -> dict[str, Any] | None:
        rows = self.query(sql, params)
        return rows[0] if rows else None

    @abstractmethod
    def execute(self, sql: str, params: tuple = ()) -> None: ...

    @abstractmethod
    def insert(self, sql: str, params: tuple = ()) -> int:
        """INSERT … qui renvoie l'id créé (le SQL ne doit pas contenir RETURNING)."""


class SQLiteDatabase(Database):
    dialect = "sqlite"

    def __init__(self, path: str | Path):
        self.path = str(path)
        self._local = threading.local()
        self._write_lock = threading.Lock()
        if self.path != ":memory:":
            Path(self.path).parent.mkdir(parents=True, exist_ok=True)
        conn = self._conn()
        self._migrate_legacy(conn)
        conn.executescript(SQLITE_SCHEMA)
        self.run_one_time()

    def _conn(self) -> sqlite3.Connection:
        conn = getattr(self._local, "conn", None)
        if conn is None:
            conn = sqlite3.connect(self.path, check_same_thread=False, timeout=10)
            conn.row_factory = sqlite3.Row
            conn.execute("PRAGMA foreign_keys = ON")
            conn.execute("PRAGMA journal_mode = WAL")
            conn.execute("PRAGMA synchronous = NORMAL")
            self._local.conn = conn
        return conn

    @staticmethod
    def _migrate_legacy(conn: sqlite3.Connection) -> None:
        """Bases créées par une version précédente : ajoute les colonnes manquantes."""
        cols = {r[1] for r in conn.execute("PRAGMA table_info(profiles)")}
        for col in ("token_hash", "recent_templates"):
            if cols and col not in cols:
                conn.execute(f"ALTER TABLE profiles ADD COLUMN {col} TEXT")
        if cols and "gold" not in cols:
            conn.execute("ALTER TABLE profiles ADD COLUMN gold INTEGER NOT NULL DEFAULT 0")
        if cols and "boat" not in cols:
            conn.execute("ALTER TABLE profiles ADD COLUMN boat TEXT")
        if cols and "owned" not in cols:
            conn.execute("ALTER TABLE profiles ADD COLUMN owned TEXT NOT NULL DEFAULT ''")
        for col, kind in (("parent_pin", "TEXT"), ("parent_fails", "INTEGER NOT NULL DEFAULT 0"),
                          ("parent_locked", "TEXT"), ("parent_reset", "TEXT"), ("island_order", "TEXT"),
                          ("placed_at", "TEXT")):
            if cols and col not in cols:
                conn.execute(f"ALTER TABLE profiles ADD COLUMN {col} {kind}")
        mistakes = {r[1] for r in conn.execute("PRAGMA table_info(mistakes)")}
        for col, kind in (("wreck_x", "INTEGER"), ("wreck_y", "INTEGER"), ("box", "INTEGER NOT NULL DEFAULT 0"), ("due_at", "TEXT")):
            if mistakes and col not in mistakes:
                conn.execute(f"ALTER TABLE mistakes ADD COLUMN {col} {kind}")
        activity = {r[1] for r in conn.execute("PRAGMA table_info(activity)")}
        if activity and "seconds" not in activity:
            conn.execute("ALTER TABLE activity ADD COLUMN seconds INTEGER NOT NULL DEFAULT 0")
        challenges = {r[1] for r in conn.execute("PRAGMA table_info(challenges)")}
        if challenges and "to_seen" not in challenges:
            conn.execute("ALTER TABLE challenges ADD COLUMN to_seen INTEGER NOT NULL DEFAULT 0")
        world = {r[1] for r in conn.execute("PRAGMA table_info(world_state)")}
        if world and "explored" not in world:
            conn.execute("ALTER TABLE world_state ADD COLUMN explored TEXT NOT NULL DEFAULT ''")
        riddles = {r[1] for r in conn.execute("PRAGMA table_info(enigma_progress)")}
        if riddles and "rang" not in riddles:
            conn.execute("ALTER TABLE enigma_progress ADD COLUMN rang INTEGER")
        conn.commit()

    def query(self, sql, params=()):
        return [dict(r) for r in self._conn().execute(sql, params).fetchall()]

    def execute(self, sql, params=()):
        with self._write_lock:
            conn = self._conn()
            conn.execute(sql, params)
            conn.commit()

    def insert(self, sql, params=()):
        with self._write_lock:
            conn = self._conn()
            row = conn.execute(sql + " RETURNING id", params).fetchone()
            conn.commit()
            return int(row[0])


class PostgresDatabase(Database):
    """PostgreSQL via un pool de connexions.

    Neon met la base en pause après quelques minutes d'inactivité et coupe les connexions :
    le pool vérifie chaque connexion avant de la prêter et en rouvre une si besoin.
    """

    dialect = "postgres"

    def __init__(self, url: str, max_size: int = 5):
        from psycopg.rows import dict_row
        from psycopg_pool import ConnectionPool

        self.pool = ConnectionPool(
            url, min_size=0, max_size=max_size, open=True,
            check=ConnectionPool.check_connection,
            kwargs={"row_factory": dict_row, "autocommit": True},
        )
        with self.pool.connection() as conn:
            conn.execute(POSTGRES_SCHEMA)
        self.run_one_time()

    @staticmethod
    def _sql(sql: str) -> str:
        return sql.replace("?", "%s")

    def query(self, sql, params=()):
        with self.pool.connection() as conn:
            return list(conn.execute(self._sql(sql), params).fetchall())

    def execute(self, sql, params=()):
        with self.pool.connection() as conn:
            conn.execute(self._sql(sql), params)

    def insert(self, sql, params=()):
        with self.pool.connection() as conn:
            row = conn.execute(self._sql(sql) + " RETURNING id", params).fetchone()
            return int(row["id"])

    def close(self) -> None:
        self.pool.close()


def open_database(url_or_path: str) -> Database:
    if url_or_path.startswith(("postgres://", "postgresql://")):
        return PostgresDatabase(url_or_path)
    return SQLiteDatabase(url_or_path)
