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

    ack = ca.emit("room:create", {"profileId": a["id"], "settings": {"rounds": 5, "roundTime": 10, "level": 1}},
                  callback=True)
    assert ack["ok"]
    code = ack["code"]
    assert cb.emit("room:start", {}, callback=True)["ok"] is False  # pas dans la salle
    assert ca.emit("room:start", {}, callback=True)["error"].startswith("Il faut au moins 2")
    assert cb.emit("room:join", {"code": code.lower(), "profileId": b["id"]}, callback=True)["ok"]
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
    over = _events(ca, "game:over")
    assert over and over[0]["ranking"][0]["pseudo"] == "Fatima" and over[0]["ranking"][0]["winner"]
    qs = _events(cb, "round:question")
    assert all("answer" not in q["question"] for q in qs) and len(qs) == 5

    pa = client.get(f"/api/profiles/{a['id']}").json
    pb = client.get(f"/api/profiles/{b['id']}").json
    assert pa["duels_won"] == 1 and pb["duels_played"] == 1 and pb["duels_won"] == 0
    assert pb["open_mistakes"] == 4

    assert ca.emit("room:rematch", {}, callback=True)["ok"]
    assert room.status == "lobby" and all(p.score == 0 for p in room.players.values())


def test_host_transfer_and_room_cleanup(app, make_profile):
    sio = app.extensions["pvpmaths"]["socketio"]
    rooms = app.extensions["pvpmaths"]["rooms"]
    a, b = make_profile("Jade"), make_profile("Yanis")
    ca, cb = sio.test_client(app), sio.test_client(app)
    code = ca.emit("room:create", {"profileId": a["id"]}, callback=True)["code"]
    cb.emit("room:join", {"code": code, "profileId": b["id"]}, callback=True)
    ca.disconnect()
    assert rooms.rooms[code].host_id == b["id"]
    cb.disconnect()
    assert code not in rooms.rooms


def test_join_errors(app, make_profile):
    sio = app.extensions["pvpmaths"]["socketio"]
    a = make_profile("Maya")
    c1, c2 = sio.test_client(app), sio.test_client(app)
    assert c1.emit("room:join", {"code": "ZZZZ", "profileId": a["id"]}, callback=True)["error"] == "Aucune partie avec ce code."
    code = c1.emit("room:create", {"profileId": a["id"]}, callback=True)["code"]
    r = c2.emit("room:join", {"code": code, "profileId": a["id"]}, callback=True)
    assert not r["ok"] and "autre appareil" in r["error"]
