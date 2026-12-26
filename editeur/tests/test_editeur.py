import time

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

from contenu import lire_toml
from outil import auth, creer_app, depot
from outil.base import connexion
from outil.commandes import JEU
from outil.config import Config

Q = {"matiere": "lieux", "niveau": 1, "question": "Où est-ce ?", "choix": ["a", "b", "c", "d"], "explication": "Là.",
     "source": "une-source", "jusqu_au": None}


def test_reprise_is_exact_and_can_run_again(base):
    banque = lire_toml(JEU)
    with connexion(base) as c:
        assert depot.reprendre(c, banque) == len(banque.questions) == 212
        assert depot.reprendre(c, banque) == 0
        out = depot.banque_en_jeu(c)
    assert out.questions == banque.questions and out.sources == banque.sources


def test_write_then_submit(api):
    code, f = api("bob", "POST", "/questions", Q | {"choix": ["a"]})
    assert code == 201 and f["id"] == "lie-ou-est-ce" and f["en_jeu"] is None
    code, e = api("bob", "POST", f"/questions/{f['id']}/soumettre", {"revision": 1})
    assert code == 400 and e["problemes"] == ["il faut au moins 4 choix"]
    code, f = api("bob", "PUT", f"/questions/{f['id']}/brouillon", Q | {"revision": 1})
    assert code == 200 and f["en_cours"]["revision"] == 2
    code, f = api("bob", "POST", f"/questions/{f['id']}/soumettre", {"revision": 2})
    assert code == 200 and f["en_cours"]["etat"] == "a_relire"
    # une modification annule l'envoi, et celui qui modifie devient aussi auteur
    code, f = api("rel", "PUT", f"/questions/{f['id']}/brouillon", Q | {"revision": 3})
    assert f["en_cours"]["etat"] == "brouillon" and [a["nom"] for a in f["en_cours"]["auteurs"]] == ["bob", "rel"]


def test_nobody_overwrites_someone_else(api):
    qid = api("bob", "POST", "/questions", Q)[1]["id"]
    assert api("eve", "PUT", f"/questions/{qid}/brouillon", Q | {"revision": 1})[0] == 403
    assert api("eve", "POST", f"/questions/{qid}/abandonner", {"revision": 1})[0] == 403
    assert api("rel", "PUT", f"/questions/{qid}/brouillon", Q | {"revision": 1})[0] == 200
    assert api("bob", "PUT", f"/questions/{qid}/brouillon", Q | {"revision": 1})[0] == 409


def test_correcting_a_question_keeps_it_in_the_game(api, base):
    with connexion(base) as c:
        depot.reprendre(c, lire_toml(JEU))
    qid = "vil-handréma"
    f = api("bob", "GET", f"/questions/{qid}")[1]
    code, f = api("bob", "PUT", f"/questions/{qid}/brouillon", f["en_jeu"] | {"explication": "Mieux.", "revision": 1})
    assert code == 200 and f["en_cours"]["numero"] == 2 and f["en_jeu"]["explication"] != "Mieux."
    with connexion(base) as c:
        assert depot.banque_en_jeu(c).questions == lire_toml(JEU).questions
    assert api("bob", "POST", f"/questions/{qid}/abandonner", {"revision": 1})[1] == {"reste": True}
    assert api("bob", "GET", f"/questions/{qid}")[1]["en_cours"] is None


def test_new_draft_can_be_dropped_and_ids_do_not_clash(api):
    a = api("bob", "POST", "/questions", Q)[1]["id"]
    b = api("bob", "POST", "/questions", Q)[1]["id"]
    assert b == f"{a}-2"
    assert "cette question existe déjà" in api("bob", "POST", "/controle", Q | {"id": a})[1]["problemes"]
    assert api("bob", "POST", f"/questions/{b}/abandonner", {"revision": 1})[1] == {"reste": False}
    assert api("bob", "GET", f"/questions/{b}")[0] == 404
    assert api("bob", "POST", "/controle", Q | {"id": a})[1]["problemes"] == []


@pytest.mark.parametrize("data", [{"choix": "abcd"}, {"choix": [1]}, {"niveau": "1"}, {"niveau": True}, {"question": ["x"]},
                                  {"question": ""}, {"jusqu_au": "bientôt"}, {"source": "x"}, {"matiere": "maths"}, {"explication": "\0"}])
def test_bad_input_is_refused(api, data):
    assert api("bob", "POST", "/questions", Q | data)[0] == 400
    assert api("bob", "GET", "/questions")[1] == []


def test_roles(api):
    s = {"titre": "Autre", "url": "https://b.fr", "verifie": "2026-01-01", "lecture": "extrait"}
    assert api(None, "GET", "/questions")[0] == 401
    assert api("inconnu", "GET", "/questions")[0] == 403
    assert api("bob", "POST", "/sources", s) == (201, {"cle": "autre"})
    assert api("bob", "POST", "/sources", s)[0] == 409
    assert api("bob", "PUT", "/sources/autre", s | {"revision": 1})[0] == 403
    assert api("rel", "PUT", "/sources/autre", s | {"revision": 1})[0] == 200
    assert api("rel", "PUT", "/sources/autre", s | {"revision": 1})[0] == 409
    assert api("rel", "PUT", "/sources/autre", s | {"url": "http://b.fr", "revision": 2})[0] == 400
    assert api("rel", "GET", "/membres")[0] == 403
    ada, bob = (next(m for m in api("ada", "GET", "/membres")[1] if m["nom"] == n) for n in ("ada", "bob"))
    assert api("ada", "PUT", f"/membres/{ada['id']}", ada | {"role": "auteur"})[0] == 409
    assert api("ada", "PUT", f"/membres/{bob['id']}", bob | {"actif": False})[0] == 200
    assert api("bob", "GET", "/questions")[0] == 403


def test_password_free_mode_is_local_only():
    for url in ("postgresql://u@ep-x.neon.tech/db", "postgresql://u@localhost,ep-x.neon.tech/db", "host=localhost hostaddr=1.2.3.4"):
        with pytest.raises(RuntimeError):
            Config(url, dev=True)
    with pytest.raises(RuntimeError):
        Config("postgresql://localhost/db")


def test_neon_tokens(base, monkeypatch):
    cle, autre = Ed25519PrivateKey.generate(), Ed25519PrivateKey.generate()
    monkeypatch.setattr(auth, "_cles", lambda _u: type("K", (), {
        "get_signing_key_from_jwt": lambda self, _j: type("C", (), {"key": cle.public_key()})})())
    client = creer_app(Config(base, "https://auth.test/base/auth")).test_client()
    bon = {"email": "Bob@test.fr", "emailVerified": True, "iss": "https://auth.test", "aud": "https://auth.test", "exp": time.time() + 60}

    def code(infos, signature=cle):
        jeton = jwt.encode(infos, signature, algorithm="EdDSA")
        return client.get("/api/moi", headers={"Authorization": f"Bearer {jeton}"}).status_code
    assert code(bon) == 200
    assert code(bon, autre) == 401
    assert code(bon | {"exp": time.time() - 60}) == 401
    assert code(bon | {"aud": "https://ailleurs.test"}) == 401
    assert code(bon | {"emailVerified": False}) == 401
    assert code(bon | {"email": "x@test.fr"}) == 403
    assert client.get("/api/moi", headers={"Authorization": "Bearer dev:ada@test.fr"}).status_code == 401
    assert "comptes" not in client.get("/api/connexion").get_json()
