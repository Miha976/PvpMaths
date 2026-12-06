from app.pedagogy import enigmes, ile_oubliee
from tests.conftest import auth


def _solve_all_bottles(app, pid, skip=()):
    repo = app.extensions["pvpmaths"]["repo"]
    for e in enigmes.ENIGMES.values():
        if e.id not in skip:
            repo.save_enigma_progress(pid, e.id, len(e.etapes), 0, True)


def test_finale_is_consistent():
    f = ile_oubliee.FINALE
    assert f.arrivee and f.texte and f.journal["texte"] and f.nom
    for s in f.etapes:
        q = s.question
        assert enigmes.check_answer(q, str(q.answer).replace(".", ","))
        for trap, _ in q.traps:
            assert not enigmes.check_answer(q, str(trap))
    # chaque secret du brouillard sert pendant la traversée
    assert sorted(x for x in f.secrets if x) == sorted(e.secret["icone"] for e in enigmes.ENIGMES.values() if e.aide)


def test_island_stays_in_the_fog_until_map_and_secrets(app, client, make_profile):
    p = make_profile("Odette")
    url = f"/api/profiles/{p['id']}"
    c = client.get(f"{url}/enigmes", headers=auth(p)).json["ileOubliee"]
    assert not c["ouverte"] and c["carte"] == {"trouves": 0, "total": 15} and c["secrets"] == {"trouves": 0, "total": 5}
    assert c["nom"] is None
    r = client.get(f"{url}/ile-oubliee", headers=auth(p))
    assert r.status_code == 400 and "brouillard" in r.json["error"]
    # toute la carte, mais un secret manque encore
    _solve_all_bottles(app, p["id"], skip={"bouteille-signal"})
    c = client.get(f"{url}/enigmes", headers=auth(p)).json["ileOubliee"]
    assert not c["ouverte"] and c["carte"]["trouves"] == 15 and c["secrets"]["trouves"] == 4
    assert client.post(f"{url}/ile-oubliee", json={"etape": 0, "reponse": "12"}, headers=auth(p)).status_code == 400
    _solve_all_bottles(app, p["id"])
    assert client.get(f"{url}/enigmes", headers=auth(p)).json["ileOubliee"]["ouverte"]


def test_solving_the_finale(app, client, make_profile):
    p = make_profile("Odile")
    _solve_all_bottles(app, p["id"])
    url = f"/api/profiles/{p['id']}/ile-oubliee"
    d = client.get(url, headers=auth(p)).json
    assert d["etape"] == 0 and len(d["etapes"]) == 6 and "answer" not in d["etapes"][0]["question"]
    assert d["etapes"][0]["membre"]["metier"] == "cuisinier" and d["etapes"][0]["secret"] == "🍲"
    before = client.get(f"/api/profiles/{p['id']}", headers=auth(p)).json

    # l'heure comptée en base 100 : la piste, puis la correction
    client.post(url, json={"etape": 0, "reponse": "12"}, headers=auth(p))
    r = client.post(url, json={"etape": 1, "reponse": "168"}, headers=auth(p)).json
    assert not r["correct"] and not r["next"] and "60 minutes" in r["diagnostic"]
    r = client.post(url, json={"etape": 1, "reponse": "88"}, headers=auth(p)).json
    assert r["correct"] and r["next"]
    for i, rep in [(2, "300"), (3, "15"), (4, "30")]:
        assert client.post(url, json={"etape": i, "reponse": rep}, headers=auth(p)).json["correct"]
    r = client.post(url, json={"etape": 5, "reponse": "25"}, headers=auth(p)).json
    assert r["correct"] and r["recompense"]["nom"] == "l'Île des Retrouvailles"

    after = client.get(f"/api/profiles/{p['id']}", headers=auth(p)).json
    assert after["gold"] == before["gold"] + 50 and after["xp"] == before["xp"] + 50
    assert next(b for b in after["badges"] if b["key"] == "retrouvailles")["earned"]
    c = client.get(f"/api/profiles/{p['id']}/enigmes", headers=auth(p)).json["ileOubliee"]
    assert c["resolue"] and c["nom"] == "l'Île des Retrouvailles"
    d = client.get(url, headers=auth(p)).json
    assert d["resolue"] and d["recompense"]["journal"]["titre"]
    # une seule fois
    assert client.post(url, json={"etape": 5, "reponse": "25"}, headers=auth(p)).status_code == 400


ANSWERS = ["12", "88", "300", "15", "30", "25"]


def _friends(client, make_profile):
    a, b = make_profile("Ana"), make_profile("Bob")
    code = client.get(f"/api/profiles/{b['id']}/amis", headers=auth(b)).json["code"]
    client.post(f"/api/profiles/{a['id']}/amis", json={"code": code}, headers=auth(a))
    client.post(f"/api/profiles/{b['id']}/amis/{a['id']}/accepter", headers=auth(b))
    return a, b


def test_expedition_needs_the_open_island_and_a_friend(app, client, make_profile):
    a, b = _friends(client, make_profile)
    c = make_profile("Chloe")
    r = client.post(f"/api/profiles/{a['id']}/expeditions", json={"ami": b["id"]}, headers=auth(a))
    assert r.status_code == 400 and "brouillard" in r.json["error"]
    _solve_all_bottles(app, a["id"])
    r = client.post(f"/api/profiles/{a['id']}/expeditions", json={"ami": c["id"]}, headers=auth(a))
    assert r.status_code == 400
    assert client.post(f"/api/profiles/{a['id']}/expeditions", json={"ami": b["id"]}, headers=auth(a)).status_code == 201


def test_expedition_in_turns(app, client, make_profile):
    a, b = _friends(client, make_profile)
    _solve_all_bottles(app, a["id"])  # seule Ana a la carte complète
    x = client.post(f"/api/profiles/{a['id']}/expeditions", json={"ami": b["id"]}, headers=auth(a)).json
    assert x["role"] == "capitaine" and not x["aBord"] and x["tour"] == "capitaine" and len(x["finale"]["etapes"]) == 6
    url_a = f"/api/profiles/{a['id']}/expeditions/{x['id']}"
    url_b = f"/api/profiles/{b['id']}/expeditions/{x['id']}"
    # on attend le matelot
    r = client.post(url_a, json={"etape": 0, "reponse": "12"}, headers=auth(a))
    assert r.status_code == 400 and "bord" in r.json["error"]
    inv = client.get(f"/api/profiles/{b['id']}/expeditions", headers=auth(b)).json
    assert inv[0]["role"] == "matelot" and inv[0]["ami"]["pseudo"] == "Ana" and not inv[0]["aBord"]
    assert client.get(url_b, headers=auth(b)).json["aBord"]

    before = {p["id"]: client.get(f"/api/profiles/{p['id']}", headers=auth(p)).json for p in (a, b)}
    # chacun son tour : Bob ne peut pas répondre à l'étape 1
    r = client.post(url_b, json={"etape": 0, "reponse": "12"}, headers=auth(b))
    assert r.status_code == 400 and "tour" in r.json["error"]
    for i, rep in enumerate(ANSWERS):
        who, url = (a, url_a) if i % 2 == 0 else (b, url_b)
        r = client.post(url, json={"etape": i, "reponse": rep}, headers=auth(who)).json
        assert r["correct"], (i, r)
        # l'autre voit la correction de cette étape
        other, ourl = (b, url_b) if who is a else (a, url_a)
        seen = client.get(ourl, headers=auth(other)).json
        assert seen["dernier"]["etape"] == i and seen["dernier"]["par"] == ("capitaine" if who is a else "matelot")
    assert r["recompense"]["nom"]
    done = client.get(url_b, headers=auth(b)).json
    assert done["resolue"] and done["tour"] is None
    assert done["gain"] == {"xp": 50, "or": 0, "trouvee": False, "dejaTrouvee": False}
    assert client.get(url_a, headers=auth(a)).json["gain"]["trouvee"]

    after_a = client.get(f"/api/profiles/{a['id']}", headers=auth(a)).json
    after_b = client.get(f"/api/profiles/{b['id']}", headers=auth(b)).json
    # Ana trouve l'île (or + badge) ; Bob gagne l'XP, mais sa propre carte reste à finir
    assert after_a["gold"] == before[a["id"]]["gold"] + 50 and after_a["xp"] == before[a["id"]]["xp"] + 50
    assert after_b["gold"] == before[b["id"]]["gold"] and after_b["xp"] == before[b["id"]]["xp"] + 50
    assert not next(x for x in after_b["badges"] if x["key"] == "retrouvailles")["earned"]
    assert client.get(f"/api/profiles/{a['id']}/enigmes", headers=auth(a)).json["ileOubliee"]["resolue"]
    assert client.get(f"/api/profiles/{a['id']}/expeditions", headers=auth(a)).json == []


def test_cancel_expedition(app, client, make_profile):
    a, b = _friends(client, make_profile)
    _solve_all_bottles(app, a["id"])
    x = client.post(f"/api/profiles/{a['id']}/expeditions", json={"ami": b["id"]}, headers=auth(a)).json
    assert client.delete(f"/api/profiles/{b['id']}/expeditions/{x['id']}", headers=auth(b)).json == []
    assert client.get(f"/api/profiles/{a['id']}/expeditions/{x['id']}", headers=auth(a)).status_code == 400
