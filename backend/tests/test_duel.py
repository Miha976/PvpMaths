from tests.conftest import auth
import time


def _events(sc, name):
    return [e["args"][0] for e in sc.get_received() if e["name"] == name]


def _wait(predicate, timeout=5.0):
    end = time.time() + timeout
    while time.time() < end:
        if predicate():
            return True
        time.sleep(0.02)
    return False


def test_full_duel_between_two_siblings(app, client, make_profile):
    sio = app.extensions["pvpmaths"]["socketio"]
    rooms = app.extensions["pvpmaths"]["rooms"]
    a, b = make_profile("Fatima"), make_profile("Ibrahim")
    ca, cb = sio.test_client(app), sio.test_client(app)

    ack = ca.emit("room:create", {"profileId": a["id"], "token": a["token"], "settings": {"rounds": 5, "roundTime": 10, "level": 1}},
                  callback=True)
    assert ack["ok"]
    code = ack["code"]
    assert cb.emit("room:start", {}, callback=True)["ok"] is False  # pas dans la salle
    assert ca.emit("room:start", {}, callback=True)["error"].startswith("Il faut au moins 2")
    assert cb.emit("room:join", {"code": code.lower(), "profileId": b["id"], "token": b["token"]}, callback=True)["ok"]
    assert cb.emit("room:settings", {"settings": {"rounds": 10}}, callback=True)["ok"] is False  # pas hôte
    state = _events(ca, "room:state")[-1]
    assert len(state["players"]) == 2 and state["settings"]["rounds"] == 5

    assert ca.emit("room:start", {}, callback=True)["ok"]
    room = rooms.rooms[code]
    for rnd in range(5):
        assert _wait(lambda: room.status == "question" and room.round_index == rnd + 1)
        good = room.question.answer
        assert ca.emit("round:answer", {"answer": str(good)}, callback=True)["ok"]
        assert ca.emit("round:answer", {"answer": "0"}, callback=True)["ok"] is False  # double réponse
        cb.emit("round:answer", {"answer": str(good) if rnd == 0 else "-1"}, callback=True)
        assert _wait(lambda: room.status in ("reveal", "finished") or room.round_index > rnd + 1)

    assert _wait(lambda: room.status == "finished")
    received = []
    # les résultats sont enregistrés en base avant l'annonce du classement
    assert _wait(lambda: received.extend(_events(ca, "game:over")) or bool(received))
    over = received
    assert over and over[0]["ranking"][0]["pseudo"] == "Fatima" and over[0]["ranking"][0]["winner"]
    qs = _events(cb, "round:question")
    assert all("answer" not in q["question"] for q in qs) and len(qs) == 5

    pa = client.get(f"/api/profiles/{a['id']}", headers=auth(a)).json
    pb = client.get(f"/api/profiles/{b['id']}", headers=auth(b)).json
    assert pa["duels_won"] == 1 and pb["duels_played"] == 1 and pb["duels_won"] == 0
    assert pb["open_mistakes"] == 4

    assert ca.emit("room:rematch", {}, callback=True)["ok"]
    assert room.status == "lobby" and all(p.score == 0 for p in room.players.values())


def test_host_transfer_and_room_cleanup(app, make_profile):
    sio = app.extensions["pvpmaths"]["socketio"]
    rooms = app.extensions["pvpmaths"]["rooms"]
    a, b = make_profile("Jade"), make_profile("Yanis")
    ca, cb = sio.test_client(app), sio.test_client(app)
    code = ca.emit("room:create", {"profileId": a["id"], "token": a["token"]}, callback=True)["code"]
    cb.emit("room:join", {"code": code, "profileId": b["id"], "token": b["token"]}, callback=True)
    ca.disconnect()
    assert rooms.rooms[code].host_id == b["id"]
    cb.disconnect()
    assert code not in rooms.rooms


def test_join_errors(app, make_profile):
    sio = app.extensions["pvpmaths"]["socketio"]
    a = make_profile("Maya")
    c1, c2 = sio.test_client(app), sio.test_client(app)
    assert c1.emit("room:join", {"code": "ZZZZ", "profileId": a["id"], "token": a["token"]}, callback=True)["error"] == "Aucune partie avec ce code."
    code = c1.emit("room:create", {"profileId": a["id"], "token": a["token"]}, callback=True)["code"]
    r = c2.emit("room:join", {"code": code, "profileId": a["id"], "token": a["token"]}, callback=True)
    assert not r["ok"] and "autre appareil" in r["error"]


def test_cannot_join_with_someone_elses_profile(app, make_profile, public):
    sio = app.extensions["pvpmaths"]["socketio"]
    a = make_profile("Zaïna")
    c = sio.test_client(app)
    r = c.emit("room:create", {"profileId": a["id"], "token": "MAUVAISCODE1"}, callback=True)
    assert r["ok"] is (not public)


def test_themed_duel_uses_only_that_theme(app, make_profile):
    sio = app.extensions["pvpmaths"]["socketio"]
    rooms = app.extensions["pvpmaths"]["rooms"]
    a, b = make_profile("Jade"), make_profile("Hugo")
    ca, cb = sio.test_client(app), sio.test_client(app)
    code = ca.emit("room:create", {"profileId": a["id"], "token": a["token"],
                                   "settings": {"rounds": 5, "roundTime": 10, "theme": "espace", "skill": "vraie-vie"}},
                   callback=True)["code"]
    cb.emit("room:join", {"code": code, "profileId": b["id"], "token": b["token"]}, callback=True)
    room = rooms.rooms[code]
    assert room.settings["theme"] == "espace" and room.settings["skill"] == "vraie-vie"
    assert ca.emit("room:start", {}, callback=True)["ok"]
    themes = set()
    for rnd in range(5):
        assert _wait(lambda: room.status == "question" and room.round_index == rnd + 1)
        themes.add(room.question.theme)
        ca.emit("round:answer", {"answer": "0"}, callback=True)
        cb.emit("round:answer", {"answer": "0"}, callback=True)
        assert _wait(lambda: room.status in ("reveal", "finished") or room.round_index > rnd + 1)
    assert _wait(lambda: room.status == "finished")
    assert _wait(lambda: any(e["name"] == "game:over" for e in ca.get_received()))
    assert themes == {"espace"} and len(set(room.recent)) == 5
    assert ca.emit("room:settings", {"settings": {"theme": "inconnu"}}, callback=True)["ok"] is False  # partie finie/en cours


def test_crew_sails_together(app, client, make_profile):
    """Équipage : un seul écart pour tout le monde, un poursuivant de l'île choisie, pas de vainqueur."""
    sio = app.extensions["pvpmaths"]["socketio"]
    rooms = app.extensions["pvpmaths"]["rooms"]
    a, b = make_profile("Nour"), make_profile("Jules")
    ca, cb = sio.test_client(app), sio.test_client(app)
    ack = ca.emit("room:create", {"profileId": a["id"], "token": a["token"],
                                  "settings": {"rounds": 5, "roundTime": 10, "level": 1, "mode": "coop", "island": "pecheur"}},
                  callback=True)
    code = ack["code"]
    assert cb.emit("room:join", {"code": code, "profileId": b["id"], "token": b["token"]}, callback=True)["ok"]
    room = rooms.rooms[code]
    assert room.settings["mode"] == "coop" and room.settings["island"] == "pecheur"
    assert ca.emit("room:start", {}, callback=True)["ok"]
    state = _events(ca, "room:state")[-1]
    assert state["crew"]["island"] == "pecheur" and state["crew"]["rival"]["nom"]

    # manche 1 : les deux trouvent (+1) ; manche 2 : un sur deux (+1) ; manches 3 à 5 : personne (-1 chaque fois)
    plan = [(True, True), (True, False), (False, False), (False, False), (False, False)]
    for rnd, (oka, okb) in enumerate(plan):
        assert _wait(lambda: room.status == "question" and room.round_index == rnd + 1)
        good = str(room.question.answer)
        ca.emit("round:answer", {"answer": good if oka else "-1"}, callback=True)
        cb.emit("round:answer", {"answer": good if okb else "-1"}, callback=True)
        assert _wait(lambda: room.status in ("reveal", "finished"))
    reveals = _events(cb, "round:reveal")
    assert [r["crew"]["move"] for r in reveals] == [1, 1, -1, -1, -1]
    assert [r["crew"]["gap"] for r in reveals] == [3, 3, 2, 1, 0]

    over = []
    assert _wait(lambda: over.extend(_events(ca, "game:over")) or bool(over))
    assert over[0]["crew"]["caught"] == 1 and not any(r["winner"] for r in over[0]["ranking"])
    pa = client.get(f"/api/profiles/{a['id']}", headers=auth(a)).json
    assert pa["duels_played"] == 0 and pa["xp"] == 5 * 2 + 10

    # encouragements : un emoji connu, pas plus d'un par seconde
    assert cb.emit("room:cheer", {"emoji": "👏"}, callback=True)["ok"]
    assert cb.emit("room:cheer", {"emoji": "bonjour"}, callback=True)["ok"] is False
    cb.emit("room:cheer", {"emoji": "🔥"}, callback=True)
    assert [c["emoji"] for c in _events(ca, "room:cheer")] == ["👏"]


def test_regatta_ranking_follows_the_boats():
    """Le classement suit les bateaux (bonnes réponses) ; les points ne départagent que les ex aequo."""
    from app.realtime.rooms import Player, Room
    room = Room("ABCD", 1)
    for pid, name, correct, score in [(1, "perlinpin", 9, 1509), (2, "Papa", 8, 1520), (3, "Caribou", 9, 1467), (4, "Rakibitch", 9, 1427)]:
        p = Player(pid, name, "🦊", f"s{pid}")
        p.correct_count, p.score = correct, score
        room.players[pid] = p
    ranking = room.finish()
    assert [r["pseudo"] for r in ranking] == ["perlinpin", "Caribou", "Rakibitch", "Papa"]
    assert [r["rank"] for r in ranking] == [1, 2, 3, 4] and [r["winner"] for r in ranking] == [True, False, False, False]
    assert [p["pseudo"] for p in room.public()["players"]] == ["perlinpin", "Caribou", "Rakibitch", "Papa"]
