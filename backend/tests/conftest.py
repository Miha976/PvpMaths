"""Les tests d'API et de duel tournent dans plusieurs configurations :
- sqlite-maison  : serveur à la maison (v1) ;
- sqlite-public  : serveur en ligne, profils protégés par jeton ;
- postgres-public: comme en production (Render + Neon), si PVPMATHS_TEST_PG est défini,
  ex. PVPMATHS_TEST_PG=postgresql://postgres@localhost:5433/pvptest
"""
import os

import pytest

from app import create_app
from app.pedagogy.campaigns import METIERS

FAST = {"countdown": 0.05, "reveal": 0.05, "tick": 0.02}
PG_URL = os.environ.get("PVPMATHS_TEST_PG")

CONFIGS = [pytest.param(("sqlite", False), id="sqlite-maison"), pytest.param(("sqlite", True), id="sqlite-public")]
if PG_URL:
    CONFIGS.append(pytest.param(("postgres", True), id="postgres-public"))


def _reset_postgres(url):
    import psycopg

    with psycopg.connect(url, autocommit=True) as conn:
        # toutes les tables : une table ajoutée plus tard ne doit pas garder ses lignes d'un test à l'autre
        tables = [r[0] for r in conn.execute("SELECT tablename FROM pg_tables WHERE schemaname = 'public'")]
        if tables:
            conn.execute("DROP TABLE IF EXISTS " + ", ".join(f'"{t}"' for t in tables) + " CASCADE")


@pytest.fixture(params=CONFIGS)
def app(request, tmp_path):
    engine, public = request.param
    if engine == "postgres":
        _reset_postgres(PG_URL)
        database = PG_URL
    else:
        database = str(tmp_path / "test.db")
    application = create_app({"DATABASE": database, "PUBLIC": public, "TESTING": True,
                              "FRONTEND_DIST": str(tmp_path / "nodist")}, timings=FAST)
    yield application
    db = application.extensions["pvpmaths"]["db"]
    if hasattr(db, "close"):
        db.close()


@pytest.fixture
def public(app):
    return app.config["PUBLIC"]


@pytest.fixture
def client(app):
    return app.test_client()


def auth(profile):
    return {"X-Profile-Token": profile["token"]}


# l'ordre des îles est tiré au sort pour chaque profil : les tests le fixent (l'ordre des anciens seuils d'étoiles)
CLASSIC_ORDER = sorted(METIERS, key=lambda k: METIERS[k].ile.etoiles)


def set_order(app, pid, order):
    app.extensions["pvpmaths"]["db"].execute("UPDATE profiles SET island_order = ? WHERE id = ?", (",".join(order), pid))


@pytest.fixture
def make_profile(client, app):
    def _make(pseudo, order=None):
        r = client.post("/api/profiles", json={"pseudo": pseudo, "avatar": "🐼"})
        assert r.status_code == 201, r.json
        set_order(app, r.json["id"], order or CLASSIC_ORDER)
        return r.json
    return _make
