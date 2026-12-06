from app.friends import CODE_ALPHABET, clean_code
from tests.conftest import auth


def _amis(client, p):
    r = client.get(f"/api/profiles/{p['id']}/amis", headers=auth(p))
    assert r.status_code == 200, r.json
    return r.json


def _add(client, p, code):
    return client.post(f"/api/profiles/{p['id']}/amis", json={"code": code}, headers=auth(p))


def test_friend_code_is_stable_and_readable(client, make_profile):
    p = make_profile("Lina")
    code = _amis(client, p)["code"]
    assert code == _amis(client, p)["code"]
    assert len(code) == 7 and code[3] == "-" and all(c in CODE_ALPHABET for c in code.replace("-", ""))
    assert clean_code(" k7p 2qx ") == "K7P2QX"


def test_request_accept_and_see_stats(app, client, make_profile):
    lina, tom = make_profile("Lina"), make_profile("Tom")
    code_tom = _amis(client, tom)["code"]

    # pas encore amis : pas de stats
    assert client.get(f"/api/profiles/{lina['id']}/amis/{tom['id']}", headers=auth(lina)).status_code == 400

    # Lina tape le code de Tom (en minuscules, sans tiret : ça marche quand même)
    r = _add(client, lina, code_tom.replace("-", "").lower())
    assert r.status_code == 200 and r.json["statut"] == "envoyee" and r.json["envoyees"][0]["pseudo"] == "Tom"
    assert _add(client, lina, code_tom).status_code == 400  # déjà envoyée
    assert _amis(client, tom)["recues"][0]["pseudo"] == "Lina"
    # une demande ne suffit pas
    assert client.get(f"/api/profiles/{lina['id']}/amis/{tom['id']}", headers=auth(lina)).status_code == 400
    # seul Tom peut accepter
    assert client.post(f"/api/profiles/{lina['id']}/amis/{tom['id']}/accepter", headers=auth(lina)).status_code == 400

    r = client.post(f"/api/profiles/{tom['id']}/amis/{lina['id']}/accepter", headers=auth(tom))
    assert r.status_code == 200 and r.json["amis"][0]["pseudo"] == "Lina" and r.json["recues"] == []
    assert _amis(client, lina)["amis"][0]["pseudo"] == "Tom"

    app.extensions["pvpmaths"]["repo"].add_xp(tom["id"], 500)
    s = client.get(f"/api/profiles/{lina['id']}/amis/{tom['id']}", headers=auth(lina)).json
    assert s["ami"]["pseudo"] == "Tom" and s["ami"]["xp"] == 500 and s["moi"]["pseudo"] == "Lina"
    assert s["ami"]["carte"] == {"trouves": 0, "total": 15} and s["ami"]["equipageTotal"] == 15
    # que des choses dont on peut être fier : ni erreurs, ni taux de réussite
    assert not {"mistakes", "open_mistakes", "skills", "accuracy", "token", "gold"} & set(s["ami"])

    # retirer un ami : des deux côtés
    r = client.delete(f"/api/profiles/{tom['id']}/amis/{lina['id']}", headers=auth(tom))
    assert r.status_code == 200 and r.json["amis"] == []
    assert _amis(client, lina)["amis"] == []


def test_crossed_requests_make_friends(client, make_profile):
    a, b = make_profile("Ana"), make_profile("Bob")
    assert _add(client, a, _amis(client, b)["code"]).json["statut"] == "envoyee"
    # Bob ajoute Ana sans voir sa demande : ils deviennent amis tout de suite
    r = _add(client, b, _amis(client, a)["code"])
    assert r.json["statut"] == "amis" and r.json["amis"][0]["pseudo"] == "Ana"
    assert _add(client, b, _amis(client, a)["code"]).status_code == 400  # déjà amis


def test_bad_codes(client, make_profile):
    p = make_profile("Zoé")
    assert "6 caractères" in _add(client, p, "ABC").json["error"]
    assert "Personne" in _add(client, p, "AAAAAA").json["error"]
    assert "propre code" in _add(client, p, _amis(client, p)["code"]).json["error"]


def test_friends_are_private(client, make_profile, public):
    a, b = make_profile("Ana"), make_profile("Bob")
    if public:
        # sans le jeton d'Ana, on ne voit ni son code ni ses amis
        assert client.get(f"/api/profiles/{a['id']}/amis", headers=auth(b)).status_code == 403
        assert client.get(f"/api/profiles/{a['id']}/amis/{b['id']}", headers=auth(b)).status_code == 403


def test_refuse_and_delete_profile(app, client, make_profile):
    a, b = make_profile("Ana"), make_profile("Bob")
    _add(client, a, _amis(client, b)["code"])
    r = client.delete(f"/api/profiles/{b['id']}/amis/{a['id']}", headers=auth(b))
    assert r.json["recues"] == [] and _amis(client, a)["envoyees"] == []
    # un profil supprimé disparaît des listes de ses amis
    _add(client, a, _amis(client, b)["code"])
    client.post(f"/api/profiles/{b['id']}/amis/{a['id']}/accepter", headers=auth(b))
    client.delete(f"/api/profiles/{b['id']}", headers=auth(b))
    assert _amis(client, a)["amis"] == []
