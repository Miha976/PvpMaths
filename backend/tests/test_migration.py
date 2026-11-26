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
