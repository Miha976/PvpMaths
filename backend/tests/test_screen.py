"""Partie diffusée sur grand écran : l'écran est l'hôte, les joueurs répondent sur leur téléphone."""
from tests.conftest import auth
from tests.test_duel import _events, _wait


def _setup(app, make_profile, names=("Fatima", "Ibrahim")):
    sio = app.extensions["pvpmaths"]["socketio"]
    screen = sio.test_client(app)
    ack = screen.emit("screen:open", {"settings": {"rounds": 5, "roundTime": 10, "level": 1, "mode": "coop"}}, callback=True)
    assert ack["ok"] and ack["key"]
    phones = []
    for n in names:
        p = make_profile(n)
        c = sio.test_client(app)
        assert c.emit("room:join", {"code": ack["code"], "profileId": p["id"], "token": p["token"]}, callback=True)["ok"]
        phones.append((c, p))
    return sio, screen, ack, phones, app.extensions["pvpmaths"]["rooms"].rooms


def test_screen_hosts_a_full_game(app, client, make_profile):
    _, screen, ack, [(ca, a), (cb, b)], rooms = _setup(app, make_profile)
    room = rooms[ack["code"]]
    state = _events(screen, "room:state")[-1]
    assert state["screen"] == {"connected": True} and state["settings"]["mode"] == "duel"
    assert [p["pseudo"] for p in state["players"]] == ["Fatima", "Ibrahim"] and not any(p["isHost"] for p in state["players"])
    assert "key" not in str(state)
    assert ca.emit("room:start", {}, callback=True)["ok"] is False  # seul l'écran lance
    assert screen.emit("room:start", {}, callback=True)["ok"]
    for rnd in range(5):
        assert _wait(lambda: room.status == "question" and room.round_index == rnd + 1)
        good = str(room.question.answer)
        assert screen.emit("round:answer", {"answer": good}, callback=True)["ok"] is False  # l'écran ne joue pas
        ca.emit("round:answer", {"answer": good}, callback=True)
        cb.emit("round:answer", {"answer": "-1"}, callback=True)
        assert _wait(lambda: room.status in ("reveal", "finished") or room.round_index > rnd + 1)
    seen, over = [], []
    def done():
        for e in screen.get_received():
            (over if e["name"] == "game:over" else seen).append(e)
        return bool(over)
    assert _wait(done)
    assert over[0]["args"][0]["ranking"][0]["pseudo"] == "Fatima"
    assert all("answer" not in e["args"][0]["question"] for e in seen if e["name"] == "round:question")
    assert client.get(f"/api/profiles/{a['id']}", headers=auth(a)).json["duels_won"] == 1
    assert screen.emit("room:rematch", {}, callback=True)["ok"] and room.status == "lobby"


def test_screen_can_come_back_only_with_its_key(app, make_profile):
    sio, screen, ack, [(ca, _), _], rooms = _setup(app, make_profile)
    code = ack["code"]
    screen.disconnect()
    assert rooms[code].screen_sid is None and rooms[code].host_id == 0
    assert _events(ca, "room:state")[-1]["screen"] == {"connected": False}
    other = sio.test_client(app)
    assert other.emit("screen:attach", {"code": code, "key": "faux"}, callback=True)["ok"] is False
    back = sio.test_client(app)
    assert back.emit("screen:attach", {"code": code, "key": ack["key"]}, callback=True)["ok"]
    assert back.emit("room:start", {}, callback=True)["ok"]
    assert _wait(lambda: rooms[code].status == "question")
    late = sio.test_client(app)
    late.emit("screen:attach", {"code": code, "key": ack["key"]}, callback=True)
    q = _events(late, "round:question")[-1]
    assert 0 < q["remainingMs"] <= q["durationMs"]


def test_room_lives_and_dies_with_the_screen(app, make_profile):
    _, screen, ack, phones, rooms = _setup(app, make_profile)
    for c, _p in phones:
        c.disconnect()
    assert ack["code"] in rooms  # l'écran attend d'autres joueurs
    screen.disconnect()
    assert ack["code"] not in rooms


def test_closing_the_screen_ends_the_game_for_everyone(app, make_profile):
    _, screen, ack, [(ca, _), _], rooms = _setup(app, make_profile)
    screen.emit("room:leave", {}, callback=True)
    assert ack["code"] not in rooms
    assert _events(ca, "room:closed")


def test_twelve_players_on_screen_six_without(app, make_profile):
    sio, _, ack, phones, rooms = _setup(app, make_profile, names=[f"J{i}" for i in range(12)])
    assert len(rooms[ack["code"]].players) == 12
    p = make_profile("Trop")
    err = sio.test_client(app).emit("room:join", {"code": ack["code"], "profileId": p["id"], "token": p["token"]}, callback=True)
    assert err["ok"] is False and "12" in err["error"]
