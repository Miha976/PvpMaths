import sqlite3

from app import create_app

V1_SCHEMA = """
CREATE TABLE profiles (
    id INTEGER PRIMARY KEY AUTOINCREMENT, pseudo TEXT NOT NULL UNIQUE COLLATE NOCASE,
    avatar TEXT NOT NULL DEFAULT '🦊', xp INTEGER NOT NULL DEFAULT 0, chrono_best INTEGER NOT NULL DEFAULT 0,
    duels_played INTEGER NOT NULL DEFAULT 0, duels_won INTEGER NOT NULL DEFAULT 0,
    best_streak INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE activity (
    id INTEGER PRIMARY KEY AUTOINCREMENT, profile_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    mode TEXT NOT NULL, skill TEXT, answered INTEGER NOT NULL DEFAULT 0, correct INTEGER NOT NULL DEFAULT 0,
    score INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')));
INSERT INTO profiles (pseudo) VALUES ('Anli');
INSERT INTO activity (profile_id, mode, answered, correct) VALUES (1, 'training', 10, 8);
-- le grand ménage des profils (une seule fois) est testé à part : ici, il est déjà fait
CREATE TABLE maintenance (key TEXT PRIMARY KEY, done_at TEXT NOT NULL);
INSERT INTO maintenance VALUES ('reset-profils-2026-12', '2026-12-05');
"""


def test_v1_sqlite_database_is_migrated(tmp_path):
    path = tmp_path / "v1.db"
    with sqlite3.connect(path) as conn:
        conn.executescript(V1_SCHEMA)
    client = create_app({"DATABASE": str(path), "PUBLIC": False, "FRONTEND_DIST": str(tmp_path)}).test_client()
    assert [p["pseudo"] for p in client.get("/api/profiles").json] == ["Anli"]
    p = client.get("/api/profiles/1").json
    assert p["total_answered"] == 10 and p["history"][0]["correct"] == 8
    assert client.post("/api/profiles", json={"pseudo": "Hugo"}).status_code == 201


def test_world_state_without_explored_column_is_migrated(tmp_path):
    """Base créée avec la première version de `world_state` (sans la carte explorée)."""
    path = tmp_path / "monde.db"
    create_app({"DATABASE": str(path), "PUBLIC": False, "FRONTEND_DIST": str(tmp_path)})
    with sqlite3.connect(path) as conn:
        conn.executescript("""
            DROP TABLE world_state;
            CREATE TABLE world_state (profile_id INTEGER PRIMARY KEY, x INTEGER NOT NULL, y INTEGER NOT NULL,
                dock TEXT, visited TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL);
            INSERT INTO profiles (pseudo, avatar, created_at) VALUES ('Lou', '🦊', '2026-01-01');
            INSERT INTO world_state VALUES (1, 500, 600, NULL, 'pecheur', '2026-01-01');
        """)
    client = create_app({"DATABASE": str(path), "PUBLIC": False, "FRONTEND_DIST": str(tmp_path)}).test_client()
    assert client.get("/api/profiles/1/monde").json["explored"] == ""
    assert client.put("/api/profiles/1/monde", json={"x": 1, "y": 2, "explored": "8"}).json["explored"] == "8"
