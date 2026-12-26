"""Les tests ont besoin d'une base PostgreSQL vide : EDITEUR_TEST_PG=postgresql://…/une_base_de_test"""
import os
import sys
from pathlib import Path

import psycopg
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from outil import creer_app, depot  # noqa: E402
from outil.base import connexion, creer_schema  # noqa: E402
from outil.config import Config  # noqa: E402

URL = os.environ.get("EDITEUR_TEST_PG")


@pytest.fixture
def base():
    if not URL:
        pytest.skip("EDITEUR_TEST_PG n'est pas défini")
    if "test" not in psycopg.conninfo.conninfo_to_dict(URL).get("dbname", ""):
        pytest.exit("EDITEUR_TEST_PG doit viser une base dont le nom contient « test » : elle est vidée à chaque test")
    with connexion(URL) as c:
        c.execute("DROP SCHEMA IF EXISTS contenu CASCADE")
        creer_schema(c)
        creer_schema(c)   # relançable
        for nom, role in (("ada", "admin"), ("rel", "relecteur"), ("bob", "auteur"), ("eve", "auteur")):
            depot.enregistrer_membre(c, {"email": f"{nom}@test.fr", "nom": nom, "role": role})
        depot.enregistrer_source(c, {"titre": "Une source", "url": "https://a.fr", "verifie": "2026-01-01", "lecture": "entiere"})
    return URL


@pytest.fixture
def api(base):
    client = creer_app(Config(base, dev=True)).test_client()

    def appel(qui, methode, chemin, data=None):
        r = client.open(f"/api{chemin}", method=methode, json=data, headers={"Authorization": f"Bearer dev:{qui}@test.fr"} if qui else {})
        return r.status_code, r.get_json()
    return appel
