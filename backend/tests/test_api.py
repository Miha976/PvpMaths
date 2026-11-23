def test_profile_lifecycle(client, make_profile):
    p = make_profile("Anli")
    assert p["pseudo"] == "Anli" and len(p["skills"]) == 7 and p["level"] == 1
    assert client.post("/api/profiles", json={"pseudo": "anli"}).status_code == 400  # unicité insensible à la casse
    assert client.post("/api/profiles", json={"pseudo": "x"}).status_code == 400
    assert [x["pseudo"] for x in client.get("/api/profiles").json] == ["Anli"]
    assert client.patch(f"/api/profiles/{p['id']}", json={"avatar": "🚀"}).json["avatar"] == "🚀"
    assert client.delete(f"/api/profiles/{p['id']}").status_code == 204
    assert client.get(f"/api/profiles/{p['id']}").status_code == 404


def _answer_from_server(app, sid):
    return app.extensions["pvpmaths"]["sessions"]._sessions[sid].question.answer


def test_training_session_adapts_and_records(app, client, make_profile):
    p = make_profile("Léa")
    s = client.post("/api/sessions", json={"profileId": p["id"], "mode": "training", "skill": "tables"}).json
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

    prof = client.get(f"/api/profiles/{p['id']}").json
    tables = next(s for s in prof["skills"] if s["key"] == "tables")
    assert tables["level"] >= 2 and tables["mastered"] >= 1
    assert prof["open_mistakes"] == 1 and prof["xp"] > 0 and prof["total_answered"] == 10


def test_review_resolves_mistakes(app, client, make_profile):
    p = make_profile("Hugo")
    assert client.post("/api/sessions", json={"profileId": p["id"], "mode": "review"}).status_code == 409
    sid = client.post("/api/sessions", json={"profileId": p["id"], "mode": "training", "skill": "addition"}).json["sessionId"]
    q = client.post(f"/api/sessions/{sid}/next").json["question"]
    client.post(f"/api/sessions/{sid}/answer", json={"questionId": q["id"], "answer": "-1"})
    assert len(client.get(f"/api/profiles/{p['id']}/mistakes").json) == 1

    rid = client.post("/api/sessions", json={"profileId": p["id"], "mode": "review"}).json["sessionId"]
    rq = client.post(f"/api/sessions/{rid}/next").json["question"]
    assert rq["prompt"] == q["prompt"]
    good = _answer_from_server(app, rid)
    assert client.post(f"/api/sessions/{rid}/answer", json={"questionId": rq["id"], "answer": good}).json["correct"]
    assert client.get(f"/api/profiles/{p['id']}/mistakes").json == []


def test_chrono_records_best(app, client, make_profile):
    p = make_profile("Nour")
    sid = client.post("/api/sessions", json={"profileId": p["id"], "mode": "chrono"}).json["sessionId"]
    for _ in range(5):
        q = client.post(f"/api/sessions/{sid}/next").json["question"]
        assert q["hints"] == []
        client.post(f"/api/sessions/{sid}/answer",
                    json={"questionId": q["id"], "answer": _answer_from_server(app, sid)})
    summary = client.post(f"/api/sessions/{sid}/finish").json
    assert summary["correct"] == 5 and summary["newRecord"]
    assert client.get(f"/api/profiles/{p['id']}").json["chrono_best"] == 5


def test_stale_question_rejected(client, make_profile):
    p = make_profile("Sami")
    sid = client.post("/api/sessions", json={"profileId": p["id"], "mode": "training"}).json["sessionId"]
    q = client.post(f"/api/sessions/{sid}/next").json["question"]
    client.post(f"/api/sessions/{sid}/answer", json={"questionId": q["id"], "answer": "1"})
    assert client.post(f"/api/sessions/{sid}/answer", json={"questionId": q["id"], "answer": "1"}).status_code == 409


def test_server_info_and_spa_fallback(client):
    info = client.get("/api/server-info").json
    assert info["port"] and isinstance(info["urls"], list)
    assert client.get("/api/skills").json[0]["key"] == "addition"
