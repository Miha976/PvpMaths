from app.pedagogy.generators import SCHOOL_SKILLS
from tests.conftest import CLASSIC_ORDER, auth


def test_profile_lifecycle(client, make_profile, public):
    p = make_profile("Anli")
    assert p["pseudo"] == "Anli" and len(p["skills"]) == len(SCHOOL_SKILLS) and p["level"] == 1  # le collège s'ouvre plus tard
    assert len(p["token"]) == 12 and "token_hash" not in p
    dup = client.post("/api/profiles", json={"pseudo": "anli"})
    # à la maison, pseudos uniques ; en ligne, des inconnus peuvent avoir le même pseudo
    assert dup.status_code == (201 if public else 400)
    assert client.post("/api/profiles", json={"pseudo": "x"}).status_code == 400
    listed = [x["pseudo"] for x in client.get("/api/profiles").json]
    assert listed == ([] if public else ["Anli"])
    h = auth(p)
    assert client.patch(f"/api/profiles/{p['id']}", json={"avatar": "🚀"}, headers=h).json["avatar"] == "🚀"
    assert client.delete(f"/api/profiles/{p['id']}", headers=h).status_code == 204
    assert client.get(f"/api/profiles/{p['id']}", headers=h).status_code == 404


def test_profile_privacy_in_public_mode(client, make_profile, public):
    p = make_profile("Inès")
    other = make_profile("Tom")
    url = f"/api/profiles/{p['id']}"
    if public:
        assert client.get(url).status_code == 403
        assert client.get(url, headers=auth(other)).status_code == 403
        assert client.delete(url, headers={"X-Profile-Token": "AAAAAAAAAAAA"}).status_code == 403
        assert client.post("/api/sessions", json={"profileId": p["id"], "mode": "training"}).status_code == 403
    else:
        assert client.get(url).status_code == 200
    # transfert vers un nouvel appareil : le code saisi (minuscules, tirets) est accepté
    code = "-".join(p["token"][i:i + 4] for i in range(0, 12, 4)).lower()
    r = client.get("/api/profiles/me", headers={"X-Profile-Id": str(p["id"]), "X-Profile-Token": code})
    assert r.status_code == 200 and r.json["pseudo"] == "Inès"


def _answer_from_server(app, sid):
    return app.extensions["pvpmaths"]["sessions"]._sessions[sid].question.answer


def test_training_session_adapts_and_records(app, client, make_profile):
    p = make_profile("Léa")
    s = client.post("/api/sessions", json={"profileId": p["id"], "mode": "training", "skill": "tables"}, headers=auth(p)).json
    sid = s["sessionId"]
    leveled = False
    for i in range(10):
        nxt = client.post(f"/api/sessions/{sid}/next").json
        assert not nxt["done"] and "answer" not in nxt["question"]
        q = nxt["question"]
        good = _answer_from_server(app, sid)
        given = good if i != 9 else good + 1  # dernière réponse fausse
        r = client.post(f"/api/sessions/{sid}/answer", json={"questionId": q["id"], "answer": str(given)}).json
        assert r["correct"] == (i != 9)
        assert r["explanation"]
        leveled = leveled or r["leveledUp"]
    assert leveled
    done = client.post(f"/api/sessions/{sid}/next").json
    assert done["done"] and done["summary"]["correct"] == 9

    prof = client.get(f"/api/profiles/{p['id']}", headers=auth(p)).json
    tables = next(s for s in prof["skills"] if s["key"] == "tables")
    assert tables["level"] >= 2 and tables["mastered"] >= 1
    assert prof["open_mistakes"] == 1 and prof["xp"] > 0 and prof["total_answered"] == 10


def test_review_resolves_mistakes(app, client, make_profile):
    p = make_profile("Hugo")
    assert client.post("/api/sessions", json={"profileId": p["id"], "mode": "review"}, headers=auth(p)).status_code == 409
    sid = client.post("/api/sessions", json={"profileId": p["id"], "mode": "training", "skill": "addition"}, headers=auth(p)).json["sessionId"]
    q = client.post(f"/api/sessions/{sid}/next").json["question"]
    client.post(f"/api/sessions/{sid}/answer", json={"questionId": q["id"], "answer": "-1"})
    assert len(client.get(f"/api/profiles/{p['id']}/mistakes", headers=auth(p)).json) == 1

    rid = client.post("/api/sessions", json={"profileId": p["id"], "mode": "review"}, headers=auth(p)).json["sessionId"]
    rq = client.post(f"/api/sessions/{rid}/next").json["question"]
    assert rq["prompt"] == q["prompt"]
    good = _answer_from_server(app, rid)
    r = client.post(f"/api/sessions/{rid}/answer", json={"questionId": rq["id"], "answer": good}).json
    # révisions espacées : juste une fois, elle revient demain (elle n'est plus « à revoir » aujourd'hui)
    assert r["correct"] and r["review"] == {"box": 1, "mastered": False, "steps": 3, "inDays": 1}
    book = client.get(f"/api/profiles/{p['id']}/mistakes", headers=auth(p)).json
    assert len(book) == 1 and book[0]["due"] is False and book[0]["dueAt"]
    me = client.get(f"/api/profiles/{p['id']}", headers=auth(p)).json
    assert me["open_mistakes"] == 0 and me["waiting_mistakes"] == 1
    assert client.post("/api/sessions", json={"profileId": p["id"], "mode": "review"}, headers=auth(p)).status_code == 409


def test_chrono_records_best(app, client, make_profile):
    p = make_profile("Nour")
    sid = client.post("/api/sessions", json={"profileId": p["id"], "mode": "chrono"}, headers=auth(p)).json["sessionId"]
    for _ in range(5):
        q = client.post(f"/api/sessions/{sid}/next").json["question"]
        assert q["hints"] == []
        client.post(f"/api/sessions/{sid}/answer",
                    json={"questionId": q["id"], "answer": _answer_from_server(app, sid)})
    summary = client.post(f"/api/sessions/{sid}/finish").json
    assert summary["correct"] == 5 and summary["newRecord"]
    assert client.get(f"/api/profiles/{p['id']}", headers=auth(p)).json["chrono_best"] == 5


def test_stale_question_rejected(client, make_profile):
    p = make_profile("Sami")
    sid = client.post("/api/sessions", json={"profileId": p["id"], "mode": "training"}, headers=auth(p)).json["sessionId"]
    q = client.post(f"/api/sessions/{sid}/next").json["question"]
    client.post(f"/api/sessions/{sid}/answer", json={"questionId": q["id"], "answer": "1"})
    assert client.post(f"/api/sessions/{sid}/answer", json={"questionId": q["id"], "answer": "1"}).status_code == 409


def test_server_info_and_spa_fallback(client):
    info = client.get("/api/server-info").json
    assert info["port"] and isinstance(info["urls"], list) and "public" in info
    assert client.get("/api/skills").json[0]["key"] == "addition"


def test_real_life_training_does_not_repeat_situations(app, client, make_profile):
    p = make_profile("Fatima")
    sessions = app.extensions["pvpmaths"]["sessions"]
    seen = []
    for _ in range(2):  # deux séances de suite : aucune situation ne doit revenir
        sid = client.post("/api/sessions", json={"profileId": p["id"], "mode": "training", "skill": "vraie-vie"},
                          headers=auth(p)).json["sessionId"]
        for _ in range(10):
            q = client.post(f"/api/sessions/{sid}/next").json["question"]
            assert q["theme"]
            seen.append(sessions._sessions[sid].question.template)
            r = client.post(f"/api/sessions/{sid}/answer", headers=auth(p),
                            json={"questionId": q["id"], "answer": "0" if q["choices"] else "1"}).json
            assert r["expected"] and r["explanation"]
    assert len(set(seen)) == len(seen) == 20


def test_choice_question_correction_shows_label(app, client, make_profile):
    from app.pedagogy import bank
    p = make_profile("Tom")
    sid = client.post("/api/sessions", json={"profileId": p["id"], "mode": "training", "skill": "mesures"},
                      headers=auth(p)).json["sessionId"]
    s = app.extensions["pvpmaths"]["sessions"]._sessions[sid]
    client.post(f"/api/sessions/{sid}/next")
    sit = next(x for x in bank.BANK if x.id == "cuisine-cuisson-heure")
    q = s.question = bank.instantiate(sit, 2, __import__("random").Random(3))
    good = int(q.answer)
    r = client.post(f"/api/sessions/{sid}/answer", json={"questionId": q.id, "answer": str(good)}).json
    assert r["correct"] and r["expected"] == q.choices[good] and " h " in r["expected"] and r["unit"] is None


def test_themes_catalog(client):
    themes = client.get("/api/themes").json
    assert {t["key"] for t in themes} >= {"cuisine", "sport", "espace"} and all(t["count"] > 0 for t in themes)


def test_world_state_follows_the_profile(client, make_profile, public):
    """Le bateau est retenu sur le serveur : un autre appareil avec le code du profil le retrouve."""
    p = make_profile("Nora")
    url, h = f"/api/profiles/{p['id']}/monde", auth(p)
    assert client.get(url, headers=h).json is None
    saved = client.put(url, json={"x": 1234.6, "y": 900, "dock": None, "visited": ["pecheur"]}, headers=h).json
    assert (saved["x"], saved["y"], saved["dock"], saved["visited"]) == (1235, 900, None, ["pecheur"])
    # amarré à une île ouverte : elle compte comme visitée ; hors carte, la position est ramenée au bord
    start = CLASSIC_ORDER[0]  # l'île de départ du profil
    saved = client.put(url, json={"x": 99999, "y": -5, "dock": start, "visited": ["pecheur", "inconnu", 3]},
                       headers=h).json
    assert (saved["x"], saved["y"], saved["dock"], saved["visited"]) == (4400, 0, start, ["pecheur", start])
    # une île encore fermée ne peut pas servir de ponton
    assert client.put(url, json={"x": 10, "y": 10, "dock": CLASSIC_ORDER[1]}, headers=h).json["dock"] is None
    assert client.put(url, json={"y": 10}, headers=h).status_code == 400
    assert client.get(url, headers=h).json["x"] == 10
    # la carte explorée s'additionne d'un appareil à l'autre ; les îles visitées aussi
    client.put(url, json={"x": 10, "y": 10, "explored": "f0", "visited": []}, headers=h)
    w = client.put(url, json={"x": 10, "y": 10, "explored": "0f01"}, headers=h).json
    assert w["explored"] == "ff01" and w["visited"] == ["pecheur", start]
    assert client.put(url, json={"x": 1, "y": 1, "explored": "zz"}, headers=h).status_code == 400
    assert client.put(url, json={"x": 1, "y": 1, "explored": "f" * 500}, headers=h).status_code == 400
    if public:
        other = make_profile("Sam")
        assert client.get(url).status_code == 403
        assert client.put(url, json={"x": 1, "y": 1}, headers=auth(other)).status_code == 403
    # supprimer le profil efface aussi son bateau
    assert client.delete(f"/api/profiles/{p['id']}", headers=h).status_code == 204
    assert client.get(url, headers=h).status_code == 404


def test_daily_challenge_once_a_day_with_streak(app, client, make_profile, monkeypatch):
    monkeypatch.setattr("app.features.MATHS", True)  # le défi d'avant : Mayotte et maths
    from datetime import datetime, timedelta, timezone
    p = make_profile("Nour")
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    yesterday = (datetime.now(timezone.utc) - timedelta(days=1)).strftime("%Y-%m-%d")
    st = client.get(f"/api/profiles/{p['id']}/defi?day={today}", headers=auth(p)).json
    assert st["done"] is False and st["streak"] == 0 and len(st["week"]) == 7

    # une erreur au cahier : elle revient dans le défi
    sid = client.post("/api/sessions", json={"profileId": p["id"], "mode": "training", "skill": "addition"}, headers=auth(p)).json["sessionId"]
    q = client.post(f"/api/sessions/{sid}/next").json["question"]
    client.post(f"/api/sessions/{sid}/answer", json={"questionId": q["id"], "answer": "-1"})

    app.extensions["pvpmaths"]["repo"].save_daily(p["id"], yesterday, 4, 5)  # hier : déjà fait
    start = client.post("/api/sessions", json={"profileId": p["id"], "mode": "daily", "day": today}, headers=auth(p))
    assert start.status_code == 201 and start.json["total"] == 5
    sid = start.json["sessionId"]
    prompts = []
    for _ in range(5):
        nq = client.post(f"/api/sessions/{sid}/next").json["question"]
        prompts.append(nq["prompt"])
        good = _answer_from_server(app, sid)
        assert client.post(f"/api/sessions/{sid}/answer", json={"questionId": nq["id"], "answer": good}).json["correct"]
    assert q["prompt"] in prompts
    end = client.post(f"/api/sessions/{sid}/next").json
    assert end["done"] and end["summary"]["daily"]["streak"] == 2 and end["summary"]["daily"]["bonus"] == 20
    assert end["summary"]["daily"]["gold"] == 7
    assert [m["due"] for m in client.get(f"/api/profiles/{p['id']}/mistakes", headers=auth(p)).json] == [False]  # revue : à demain

    st = client.get(f"/api/profiles/{p['id']}/defi?day={today}", headers=auth(p)).json
    assert st["done"] and st["score"] == 5 and st["streak"] == 2 and st["week"][-2:] == [
        {"day": yesterday, "done": True}, {"day": today, "done": True}]
    again = client.post("/api/sessions", json={"profileId": p["id"], "mode": "daily", "day": today}, headers=auth(p))
    assert again.status_code == 409


def test_best_streak_and_local_day():
    from app.repositories import best_streak, local_day
    assert best_streak([]) == 0
    assert best_streak(["2026-01-01", "2026-01-02", "2026-01-04", "2026-01-05", "2026-01-06"]) == 3
    assert local_day("pas une date") == local_day(None)
    assert local_day("1999-01-01") == local_day(None)  # trop loin : la date du serveur


def test_wrecks_are_mistakes_placed_at_sea_and_raised(app, client, make_profile):
    import math
    from app.pedagogy.campaigns import METIERS
    from app.pedagogy.wrecks import CLEAR_OF_ISLANDS, WRECK_GOLD
    p = make_profile("Malik")
    for _ in range(3):  # trois erreurs
        sid = client.post("/api/sessions", json={"profileId": p["id"], "mode": "training", "skill": "addition"}, headers=auth(p)).json["sessionId"]
        q = client.post(f"/api/sessions/{sid}/next").json["question"]
        client.post(f"/api/sessions/{sid}/answer", json={"questionId": q["id"], "answer": "-1"})
    wrecks = client.get(f"/api/profiles/{p['id']}/epaves", headers=auth(p)).json
    assert len(wrecks) == 3
    for w in wrecks:
        assert all(math.hypot(w["x"] - m.ile.x, w["y"] - m.ile.y) >= CLEAR_OF_ISLANDS for m in METIERS.values())
    assert client.get(f"/api/profiles/{p['id']}/epaves", headers=auth(p)).json == wrecks  # places fixes

    wid = wrecks[0]["id"]
    # une épave ratée reste
    sid = client.post("/api/sessions", json={"profileId": p["id"], "mode": "epave", "skill": str(wid)}, headers=auth(p)).json["sessionId"]
    q = client.post(f"/api/sessions/{sid}/next").json["question"]
    client.post(f"/api/sessions/{sid}/answer", json={"questionId": q["id"], "answer": "-1"})
    end = client.post(f"/api/sessions/{sid}/next").json
    assert end["done"] and end["summary"]["epave"]["raised"] is False and end["summary"]["epave"]["gold"] == 0
    assert end["summary"]["epave"]["review"]["box"] == 0  # ratée : toujours à revoir
    assert len(client.get(f"/api/profiles/{p['id']}/epaves", headers=auth(p)).json) == 3
    assert len(client.get(f"/api/profiles/{p['id']}/mistakes", headers=auth(p)).json) == 3  # pas de doublon

    sid = client.post("/api/sessions", json={"profileId": p["id"], "mode": "epave", "skill": str(wid)}, headers=auth(p)).json["sessionId"]
    q = client.post(f"/api/sessions/{sid}/next").json["question"]
    r = client.post(f"/api/sessions/{sid}/answer", json={"questionId": q["id"], "answer": _answer_from_server(app, sid)}).json
    assert r["correct"]
    end = client.post(f"/api/sessions/{sid}/next").json
    assert end["summary"]["epave"]["raised"] and end["summary"]["epave"]["gold"] == WRECK_GOLD
    assert end["summary"]["epave"]["review"] == {"box": 1, "mastered": False, "steps": 3, "inDays": 1}
    assert [w["id"] for w in client.get(f"/api/profiles/{p['id']}/epaves", headers=auth(p)).json] == [w["id"] for w in wrecks[1:]]
    assert client.get(f"/api/profiles/{p['id']}", headers=auth(p)).json["gold"] == WRECK_GOLD
    again = client.post("/api/sessions", json={"profileId": p["id"], "mode": "epave", "skill": str(wid)}, headers=auth(p))
    assert again.status_code == 404


def test_wreck_placement_prefers_explored_water():
    import random
    from app.pedagogy.wrecks import COLS, place
    # seule la case (5, 20) est explorée
    bits = ["0"] * (COLS * 26)
    bits[20 * COLS + 5] = "1"
    bits += ["0"] * (-len(bits) % 4)
    hexmap = "".join(f"{int(''.join(bits[i:i + 4]), 2):x}" for i in range(0, len(bits), 4))
    x, y = place(hexmap, [], random.Random(1))
    assert 500 - 40 <= x <= 600 + 40 and 2000 - 40 <= y <= 2100 + 40
    x2, y2 = place("", [], random.Random(2))  # rien d'exploré : autour d'une île de départ
    assert 0 < x2 < 4400 and 0 < y2 < 2600


def test_shipyard_buy_and_dress_the_boat(app, client, make_profile, public):
    p = make_profile("Yanis")
    me = client.get(f"/api/profiles/{p['id']}", headers=auth(p)).json
    assert me["gold"] == 0 and me["owned"] == []
    assert me["boat"] == {"bateau": "barque", "coque": "bois", "voile": "blanche", "pavillon": "rouge"}
    assert me["boat_paint"]["bateau"] == {"modele": "barque"}
    shop = client.get("/api/chantier").json
    assert {i["category"] for i in shop["items"]} == {"bateau", "coque", "voile", "pavillon"}

    buy = lambda item: client.post(f"/api/profiles/{p['id']}/chantier/achat", json={"item": item}, headers=auth(p))
    assert buy("voile:rayee").status_code == 400  # pas assez d'or
    put = client.put(f"/api/profiles/{p['id']}/bateau", json={"voile": "rayee"}, headers=auth(p))
    assert put.status_code == 400  # pas encore achetée
    assert buy("voile:licorne").status_code == 400

    app.extensions["pvpmaths"]["repo"].add_gold(p["id"], 30)
    r = buy("voile:rayee").json
    assert r["gold"] == 10 and r["owned"] == ["voile:rayee"]
    assert buy("voile:rayee").json["gold"] == 10  # déjà achetée : rien n'est repayé
    r = client.put(f"/api/profiles/{p['id']}/bateau", json={"coque": "bois", "voile": "rayee", "pavillon": "rouge"}, headers=auth(p)).json
    assert r["look"]["voile"] == "rayee"
    assert client.get(f"/api/profiles/{p['id']}", headers=auth(p)).json["boat"]["voile"] == "rayee"
    other = make_profile("Lou")
    if public:
        assert client.put(f"/api/profiles/{p['id']}/bateau", json={}, headers=auth(other)).status_code in (401, 403)


def test_bigger_boats_need_islands_and_gold(app, client, make_profile):
    """De la barque au bateau pirate : chaque bateau coûte de l'or et demande des îles terminées."""
    from app.pedagogy import shipyard
    from tests.conftest import CLASSIC_ORDER
    boats = [i for i in client.get("/api/chantier").json["items"] if i["category"] == "bateau"]
    assert [b["key"] for b in boats] == ["barque", "voilier", "catamaran", "goelette", "yacht", "pirate"]
    assert [b["price"] for b in boats] == sorted(b["price"] for b in boats) and boats[0]["price"] == 0
    assert [b["iles"] for b in boats] == sorted(b["iles"] for b in boats) and boats[-1]["iles"] <= 15
    p = make_profile("Mousse")
    base = f"/api/profiles/{p['id']}"
    repo = app.extensions["pvpmaths"]["repo"]
    buy = lambda item: client.post(f"{base}/chantier/achat", json={"item": item}, headers=auth(p))
    repo.add_gold(p["id"], 1000)
    r = buy("bateau:catamaran")
    assert r.status_code == 400 and "3 îles" in r.json["error"]
    # trois îles terminées : le catamaran est à vendre, pas encore la goélette
    for key in CLASSIC_ORDER[:3]:
        for _, e in __import__("app.pedagogy.campaigns", fromlist=["METIERS"]).METIERS[key].etapes():
            repo.save_etape_result(p["id"], e.key, 1)
    r = buy("bateau:catamaran").json
    assert r["iles"] == 3 and "bateau:catamaran" in r["owned"] and r["gold"] < 1000
    assert buy("bateau:goelette").status_code == 400
    # poser le bateau garde les décorations ; une catégorie absente garde ce qui est posé
    r = client.put(f"{base}/bateau", json={"bateau": "catamaran"}, headers=auth(p)).json
    assert r["look"] == {**shipyard.DEFAULT_LOOK, "bateau": "catamaran"} and r["paint"]["bateau"]["modele"] == "catamaran"
    r = client.put(f"{base}/bateau", json={"voile": "blanche"}, headers=auth(p)).json
    assert r["look"]["bateau"] == "catamaran"
    assert client.put(f"{base}/bateau", json={"bateau": "pirate"}, headers=auth(p)).status_code == 400


def test_sailors_from_before_keep_their_sailboat(app, client, make_profile):
    from tests.conftest import CLASSIC_ORDER
    from app.pedagogy.campaigns import METIERS
    p = make_profile("Ancien")
    repo = app.extensions["pvpmaths"]["repo"]
    for _, e in METIERS[CLASSIC_ORDER[0]].etapes():
        repo.save_etape_result(p["id"], e.key, 1)
    app.extensions["pvpmaths"]["db"].execute(
        "UPDATE profiles SET boat = ? WHERE id = ?", ('{"coque": "bois", "voile": "blanche", "pavillon": "rouge"}', p["id"]))
    me = client.get(f"/api/profiles/{p['id']}", headers=auth(p)).json
    assert me["boat"]["bateau"] == "voilier" and "bateau:voilier" in me["owned"]
    # une seule fois : il peut ensuite reprendre sa barque
    client.put(f"/api/profiles/{p['id']}/bateau", json={"bateau": "barque"}, headers=auth(p))
    me = client.get(f"/api/profiles/{p['id']}", headers=auth(p)).json
    assert me["boat"]["bateau"] == "barque" and "bateau:voilier" in me["owned"]



def test_logbook_after_a_long_crossing(app, client, make_profile):
    import random
    from app.pedagogy.campaigns import METIERS
    from app.pedagogy.logbook import LOGBOOK_GOLD, LOGBOOKS_PER_DAY, crossing, logbook
    from app.pedagogy.generators import check_answer
    keys = list(METIERS)
    a, b = next((x, y) for x in keys for y in keys if crossing(x, y))
    assert crossing(a, a) is None and crossing(a, "nulle-part") is None
    # chaque carnet se tient, sur toutes les traversées : la bonne réponse passe, les pièges sont faux
    templates = set()
    pairs = [(x, y) for x in keys for y in keys if crossing(x, y)]
    for seed in range(60):
        for x, y in pairs:
            qs, km = logbook(x, y, random.Random(seed), seed % 5)
            assert len(qs) == 3 and km > 0 and str(km) in qs[0].explanation[-1]
            assert len({q.template for q in qs}) == 3 or qs[1].template in ("carnet-eau", "carnet-biscuits")
            for q in qs:
                templates.add(q.template)
                given = str(int(q.answer)) if q.choices else q.expected_label()
                assert check_answer(q, given) and q.answer >= 0 and q.prompt and q.explanation
                assert all(t[0] != q.answer for t in q.traps)
                if q.choices:
                    assert len(q.choices) == len(set(q.choices)) >= 3
                    assert all(0 <= t[0] < len(q.choices) for t in q.traps)
    assert templates == {"carnet-echelle", "carnet-duree", "carnet-arrivee", "carnet-essence",
                         "carnet-eau", "carnet-biscuits", "carnet-plein"}

    p = make_profile("Lina")
    gold = lambda: client.get(f"/api/profiles/{p['id']}", headers=auth(p)).json["gold"]
    assert client.post("/api/sessions", json={"profileId": p["id"], "mode": "carnet", "skill": f"{a}:{a}"}, headers=auth(p)).status_code == 404
    for n in range(LOGBOOKS_PER_DAY + 1):
        start = client.post("/api/sessions", json={"profileId": p["id"], "mode": "carnet", "skill": f"{a}:{b}"}, headers=auth(p))
        assert start.status_code == 201 and start.json["total"] == 3
        sid = start.json["sessionId"]
        for i in range(3):
            q = client.post(f"/api/sessions/{sid}/next").json["question"]
            given = _answer_from_server(app, sid) if i < 2 else "-1"
            client.post(f"/api/sessions/{sid}/answer", json={"questionId": q["id"], "answer": given})
        end = client.post(f"/api/sessions/{sid}/next").json["summary"]["carnet"]
        paid = n < LOGBOOKS_PER_DAY
        assert end["paid"] == paid and end["gold"] == (2 * LOGBOOK_GOLD if paid else 0) and end["km"] > 0
    assert gold() == LOGBOOKS_PER_DAY * 2 * LOGBOOK_GOLD


def test_parent_report(app, client, make_profile, public):
    from datetime import datetime, timezone
    from app.pedagogy.report import skill_status
    assert skill_status(0, 0, 0, 0, 0) == "pas_vu"
    assert skill_status(1, 10, 3, 0, 0) == "fragile"
    assert skill_status(1, 10, 3, 10, 9) == "solide"      # les 14 derniers jours comptent d'abord
    assert skill_status(4, 3, 1, 0, 0) == "solide"
    assert skill_status(2, 6, 4, 0, 0) == "en_cours"

    p = make_profile("Sacha")
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    base = f"/api/profiles/{p['id']}"
    assert client.post(f"{base}/suivi", json={"day": today}, headers=auth(p)).status_code == 428  # pas encore de code
    assert client.post(f"{base}/parents/code", json={"pin": "12a4"}, headers=auth(p)).status_code == 400
    assert client.post(f"{base}/parents/code", json={"pin": "2468"}, headers=auth(p)).json["hasPin"]
    empty = client.post(f"{base}/suivi", json={"day": today, "pin": "2468"}, headers=auth(p)).json
    assert empty["week"]["answered"] == 0 and empty["mistakes"] == [] and empty["advice"]
    assert {s["status"] for s in empty["skills"]} == {"pas_vu"} and len(empty["days"]) == 7

    for _ in range(2):  # 2 sessions d'addition : 10 questions, toutes fausses
        sid = client.post("/api/sessions", json={"profileId": p["id"], "mode": "training", "skill": "addition"}, headers=auth(p)).json["sessionId"]
        for _ in range(10):
            nq = client.post(f"/api/sessions/{sid}/next").json
            if nq["done"]:
                break
            client.post(f"/api/sessions/{sid}/answer", json={"questionId": nq["question"]["id"], "answer": "-1"})
        client.post(f"/api/sessions/{sid}/next")
    r = client.post(f"{base}/suivi", json={"day": today, "pin": "2468"}, headers=auth(p)).json
    assert r["pseudo"] == "Sacha" and r["to"] == today
    assert r["week"]["answered"] == 20 and r["week"]["accuracy"] == 0 and r["week"]["days_played"] == 1
    assert r["days"][-1]["answered"] == 20
    add = next(s for s in r["skills"] if s["key"] == "addition")
    assert add["status"] == "fragile" and add["recent_answered"] == 20
    assert r["mistakes"][0]["skill"] == "addition" and r["mistakes"][0]["count"] == 20 and r["mistakes"][0]["open"] == 20
    ex = r["mistakes"][0]["examples"][0]
    assert ex["prompt"] and ex["expected"] and ex["given"] is not None
    assert any("« Calcul mental" in a for a in r["advice"])
    if public:
        other = make_profile("Eva")
        assert client.post(f"{base}/suivi", json={"pin": "2468"}, headers=auth(other)).status_code in (401, 403)


def test_parent_pin_tries_lock_and_forgotten_code(app, client, make_profile):
    from datetime import datetime, timedelta, timezone
    p = make_profile("Milo")
    base = f"/api/profiles/{p['id']}"
    repo = app.extensions["pvpmaths"]["repo"]
    assert client.get(f"{base}/parents", headers=auth(p)).json == {"hasPin": False, "resetAt": None}
    client.post(f"{base}/parents/code", json={"pin": "1357"}, headers=auth(p))
    stored = repo.db.one("SELECT parent_pin FROM profiles WHERE id = ?", (p["id"],))["parent_pin"]
    # jamais en clair (on ne cherche pas « 1357 » dans l'empreinte : un hexadécimal peut le contenir par hasard)
    assert stored and stored != "1357" and len(stored) >= 32
    assert "parent_pin" not in client.get(base, headers=auth(p)).json
    # changer le code sans l'ancien : refusé (et ça compte comme un essai raté)
    assert client.post(f"{base}/parents/code", json={"pin": "0000"}, headers=auth(p)).status_code == 403

    open_ = lambda pin: client.post(f"{base}/suivi", json={"pin": pin}, headers=auth(p))
    for left in (3, 2, 1):
        r = open_("0000")
        assert r.status_code == 403 and f"{left} essai" in r.json["error"]
    assert open_("0000").status_code == 429
    assert open_("1357").status_code == 429  # bloqué, même avec le bon code
    repo.db.execute("UPDATE profiles SET parent_locked = ? WHERE id = ?",
                    ((datetime.now(timezone.utc) - timedelta(minutes=1)).strftime("%Y-%m-%dT%H:%M:%S"), p["id"]))
    assert open_("1357").status_code == 200

    # code oublié : effacé dans 24 h…
    st = client.post(f"{base}/parents/oubli", headers=auth(p)).json
    assert st["hasPin"] and st["resetAt"]
    # …sauf si le parent l'utilise entre-temps : la demande est annulée, et il le voit
    r = open_("1357").json
    assert r["cancelledReset"] is True and client.get(f"{base}/parents", headers=auth(p)).json["resetAt"] is None
    assert open_("1357").json["cancelledReset"] is False
    client.post(f"{base}/parents/oubli", headers=auth(p))
    repo.db.execute("UPDATE profiles SET parent_reset = ? WHERE id = ?",
                    ((datetime.now(timezone.utc) - timedelta(hours=25)).strftime("%Y-%m-%dT%H:%M:%S"), p["id"]))
    assert client.get(f"{base}/parents", headers=auth(p)).json == {"hasPin": False, "resetAt": None}
    assert client.post(f"{base}/parents/code", json={"pin": "9999"}, headers=auth(p)).status_code == 200
    assert client.post(f"{base}/parents/code", json={"pin": "1111", "current": "9999"}, headers=auth(p)).status_code == 200
    assert open_("1111").status_code == 200


def test_spaced_review_cycle(app, client, make_profile):
    """Juste, juste 1 jour plus tard, juste 4 jours après : l'erreur est maîtrisée. Une erreur fait tout recommencer."""
    import random
    from app.pedagogy.spaced import MASTERED_AT, after_review, twin
    from app.pedagogy.questions import pick_question
    p = make_profile("Ilan")
    repo = app.extensions["pvpmaths"]["repo"]
    base = f"/api/profiles/{p['id']}"
    sid = client.post("/api/sessions", json={"profileId": p["id"], "mode": "training", "skill": "tables"}, headers=auth(p)).json["sessionId"]
    q = client.post(f"/api/sessions/{sid}/next").json["question"]
    client.post(f"/api/sessions/{sid}/answer", json={"questionId": q["id"], "answer": "-1"})
    wreck = client.get(f"{base}/epaves", headers=auth(p)).json[0]

    def review(right: bool):
        rid = client.post("/api/sessions", json={"profileId": p["id"], "mode": "review"}, headers=auth(p)).json["sessionId"]
        rq = client.post(f"/api/sessions/{rid}/next").json["question"]
        given = _answer_from_server(app, rid) if right else "-1"
        r = client.post(f"/api/sessions/{rid}/answer", json={"questionId": rq["id"], "answer": given}).json
        return rq, r["review"]

    def time_passes():
        repo.db.execute("UPDATE mistakes SET due_at = '2000-01-01T00:00:00' WHERE profile_id = ? AND resolved_at IS NULL", (p["id"],))

    rq, rv = review(True)
    assert rq["prompt"] == q["prompt"] and rv["inDays"] == 1  # la 1re fois : la question exacte
    assert client.get(f"{base}/epaves", headers=auth(p)).json == []  # pas aujourd'hui : l'épave a disparu
    time_passes()
    assert client.get(f"{base}/epaves", headers=auth(p)).json == [wreck]  # elle remonte, à la même place
    _, rv = review(False)
    assert rv == {"box": 0, "mastered": False, "steps": 3, "inDays": 0}  # ratée : on recommence
    _, rv = review(True)
    time_passes()
    _, rv = review(True)
    assert rv["box"] == 2 and rv["inDays"] == 4
    time_passes()
    _, rv = review(True)
    assert rv["mastered"] and client.get(f"{base}/mistakes", headers=auth(p)).json == []
    assert client.get(base, headers=auth(p)).json["waiting_mistakes"] == 0

    # les révisions suivantes : même situation ou même notion, d'autres nombres
    rng = random.Random(3)
    for skill in ("tables", "fractions", "problemes", "proportion"):
        for _ in range(20):
            orig = pick_question(skill, 2, rng)
            assert twin(orig, 0, rng) is orig
            other = twin(orig, 1, rng)
            assert other.skill == orig.skill and other.template == orig.template
    assert after_review(MASTERED_AT - 1, True, __import__("datetime").datetime.now())[2] is True
