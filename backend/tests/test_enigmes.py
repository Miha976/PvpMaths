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
    assert not gwen["lisible"] and data["fragments"] == {"trouves": 0, "total": 15, "pieces": []} and data["journal"] == []
    assert len(data["secrets"]) == 5 and not any(s["trouve"] for s in data["secrets"])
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
    assert m["fragments"] == {"trouves": 1, "total": 15, "pieces": [1]} and m["journal"][0]["titre"].startswith("Journal")
    assert client.get(url, headers=auth(p)).json["resolue"]


def test_one_bottle_per_crew_member_in_story_order():
    from app.pedagogy.crew import CREW
    from app.pedagogy.diagnosis import diagnose
    every = list(enigmes.ENIGMES.values())
    es = [e for e in every if not e.aide]
    assert sorted(e.metier for e in es) == sorted(CREW)
    assert [e.ordre for e in es] == list(range(1, 16))
    # chaque bouteille d'Odile rapporte une case différente de sa carte
    assert sorted(e.recompense["fragment"] for e in es) == list(range(1, enigmes.CARTE_COLS * enigmes.CARTE_ROWS + 1))
    # l'histoire suit l'ordre d'ouverture des îles : une bouteille ne raconte pas la fin avant le début
    stars = [METIERS[e.metier].ile.etoiles for e in es]
    assert stars == sorted(stars)
    # les bouteilles ne se marchent pas dessus
    es = every
    for i, a in enumerate(es):
        for b in es[i + 1:]:
            assert (a.lieu[0] - b.lieu[0]) ** 2 + (a.lieu[1] - b.lieu[1]) ** 2 > 200 ** 2, (a.id, b.id)
    # chaque erreur prévue reçoit bien son explication
    for e in es:
        for s in e.etapes:
            for trap, text in s.question.traps:
                raw = str(int(trap)) if s.question.choices else f"{trap:g}".replace(".", ",")
                assert diagnose(s.question, raw) == text, (e.id, s.id, raw)


def test_the_last_piece_shows_the_forgotten_island():
    from app.pedagogy.campaigns import MONDE
    last = max((e for e in enigmes.ENIGMES.values() if not e.aide), key=lambda e: e.ordre)
    n = last.recompense["fragment"] - 1
    w, h = MONDE[0] / enigmes.CARTE_COLS, MONDE[1] / enigmes.CARTE_ROWS
    x, y = enigmes.ILE_OUBLIEE
    assert (int(x // w), int(y // h)) == (n % enigmes.CARTE_COLS, n // enigmes.CARTE_COLS)


def test_two_cork_bottles_need_both_crew_members(app, client, make_profile):
    duos = [e for e in enigmes.ENIGMES.values() if e.aide]
    assert len(duos) == 5 and len({e.secret["nom"] for e in duos}) == 5
    # chaque membre explique au moins une étape
    for e in duos:
        assert {s.par for s in e.etapes} == {e.metier, e.aide}

    p = make_profile("Ines")
    url = f"/api/profiles/{p['id']}/enigmes"
    _finish_island(app, p["id"], "cuisinier")
    r = client.get(f"{url}/bouteille-soupe", headers=auth(p))
    assert r.status_code == 400 and "Inès" in r.json["error"] and "Pedro" not in r.json["error"]
    soupe = next(b for b in client.get(url, headers=auth(p)).json["bouteilles"] if b["id"] == "bouteille-soupe")
    assert not soupe["lisible"] and soupe["aide"]["metier"] == "agriculteur"

    _finish_island(app, p["id"], "agriculteur")
    d = client.get(f"{url}/bouteille-soupe", headers=auth(p)).json
    assert d["aide"]["metier"] == "agriculteur" and [s["par"] for s in d["etapes"]] == ["cuisinier", "agriculteur", "cuisinier"]
    for i, rep in enumerate(["1800", "1500", "0"]):
        r = client.post(f"{url}/bouteille-soupe", json={"etape": i, "reponse": rep}, headers=auth(p)).json
        assert r["correct"], (i, r)
    assert r["recompense"]["secret"]["icone"] == "🍲" and r["recompense"]["fragment"] is None
    m = client.get(url, headers=auth(p)).json
    # un secret n'est pas un morceau de carte
    assert m["fragments"]["trouves"] == 0
    assert [s["id"] for s in m["secrets"] if s["trouve"]] == ["bouteille-soupe"]
    assert m["journal"][0]["secret"] and m["carte"]["ile"] == {"x": enigmes.ILE_OUBLIEE[0], "y": enigmes.ILE_OUBLIEE[1]}
