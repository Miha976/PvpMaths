from app.pedagogy import enigmes
from app.pedagogy.campaigns import METIERS
from tests.conftest import auth


def _finish_island(app, pid, metier):
    repo = app.extensions["pvpmaths"]["repo"]
    for _, e in METIERS[metier].etapes():
        repo.save_etape_result(pid, e.key, 2)


def test_every_enigma_is_consistent():
    assert enigmes.ENIGMES, "au moins une bouteille"
    for e in enigmes.ENIGMES.values():
        assert e.journal["texte"] and e.recompense["texte"] and e.decouverte and e.message
        for s in e.etapes:
            q = s.question
            # la bonne réponse est acceptée, et chaque erreur prévue est bien refusée
            assert enigmes.check_answer(q, str(int(q.answer)) if q.choices else str(q.answer).replace(".", ","))
            for trap, _ in q.traps:
                assert not enigmes.check_answer(q, str(trap))


def test_bottle_needs_its_crew_member(app, client, make_profile):
    p = make_profile("Gaspard")
    url = f"/api/profiles/{p['id']}/enigmes"
    data = client.get(url, headers=auth(p)).json
    gwen = next(b for b in data["bouteilles"] if b["id"] == "bouteille-marees")
    assert not gwen["lisible"] and data["fragments"] == {"trouves": 0, "total": 15} and data["journal"] == []
    r = client.get(f"{url}/bouteille-marees", headers=auth(p))
    assert r.status_code == 400 and "Gwen" in r.json["error"]

    _finish_island(app, p["id"], "pecheur")
    assert next(b for b in client.get(url, headers=auth(p)).json["bouteilles"] if b["id"] == "bouteille-marees")["lisible"]
    d = client.get(f"{url}/bouteille-marees", headers=auth(p)).json
    assert d["etape"] == 0 and len(d["etapes"]) == 3 and "answer" not in d["etapes"][0]["question"]
    assert d["etapes"][2]["tableau"]["lignes"][0][0] == "50 cm"


def test_solving_the_tide_riddle(app, client, make_profile):
    p = make_profile("Lou")
    _finish_island(app, p["id"], "pecheur")
    url = f"/api/profiles/{p['id']}/enigmes/bouteille-marees"
    before = client.get(f"/api/profiles/{p['id']}", headers=auth(p)).json

    # étape 1 : juste du premier coup
    r = client.post(url, json={"etape": 0, "reponse": "0"}, headers=auth(p)).json
    assert r["correct"] and r["next"] and r["expected"] == "15 h 40"
    # pas de retour en arrière
    assert client.post(url, json={"etape": 0, "reponse": "0"}, headers=auth(p)).status_code == 400
    # étape 2 : une erreur prévue → la piste, on réessaie ; deuxième erreur → la correction, on passe
    r = client.post(url, json={"etape": 1, "reponse": "0,5"}, headers=auth(p)).json
    assert not r["correct"] and not r["next"] and "centimètres" in r["diagnostic"] and r["hint"]
    assert client.get(url, headers=auth(p)).json["essais"] == 1
    r = client.post(url, json={"etape": 1, "reponse": "72"}, headers=auth(p)).json
    assert not r["correct"] and r["next"] and r["expected"] == "50" and "divise" in r["diagnostic"]
    # étape 3 : juste → trésor
    r = client.post(url, json={"etape": 2, "reponse": "0"}, headers=auth(p)).json
    assert r["correct"] and r["recompense"]["or"] == 15 and "Gérard" in r["recompense"]["journal"]["texte"]

    after = client.get(f"/api/profiles/{p['id']}", headers=auth(p)).json
    assert after["xp"] == before["xp"] + enigmes.XP
    assert client.post(url, json={"etape": 3, "reponse": "0"}, headers=auth(p)).status_code == 400
    m = client.get(f"/api/profiles/{p['id']}/enigmes", headers=auth(p)).json
    assert m["fragments"]["trouves"] == 1 and m["journal"][0]["titre"].startswith("Journal")
    assert client.get(url, headers=auth(p)).json["resolue"]
