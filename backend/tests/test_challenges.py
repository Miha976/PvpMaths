import json

import pytest

from app import challenges as ch
from tests.conftest import auth


class Clock:
    def __init__(self):
        self.t = 1_000_000.0

    def __call__(self):
        return self.t


@pytest.fixture
def clock(monkeypatch):
    c = Clock()
    monkeypatch.setattr(ch, "now", c)
    return c


def _friends(client, make_profile):
    a, b = make_profile("Ana"), make_profile("Bob")
    code = client.get(f"/api/profiles/{b['id']}/amis", headers=auth(b)).json["code"]
    client.post(f"/api/profiles/{a['id']}/amis", json={"code": code}, headers=auth(a))
    client.post(f"/api/profiles/{b['id']}/amis/{a['id']}/accepter", headers=auth(b))
    return a, b


def _answers(app, cid):
    """Les bonnes réponses du défi (lues en base : le client ne les reçoit jamais)."""
    db = app.extensions["pvpmaths"]["db"]
    qs = json.loads(db.one("SELECT questions FROM challenges WHERE id = ?", (cid,))["questions"])
    return [str(int(q["answer"])) if q["choices"] else str(q["answer"]).replace(".", ",") for q in qs]


def _play(client, p, cid, plan, clock, answers):
    """Joue une course : plan = [(juste?, secondes)…]."""
    url = f"/api/profiles/{p['id']}/defis/{cid}"
    last = None
    for i, (good, secs) in enumerate(plan):
        q = client.post(f"{url}/question", headers=auth(p)).json
        assert q["index"] == i and "answer" not in q["question"]
        clock.t += secs
        last = client.post(f"{url}/reponse", json={"index": i, "reponse": answers[i] if good else "-999"}, headers=auth(p)).json
        assert last["correct"] == (good and secs <= 20), (i, last)
    return last


def test_ghost_regatta(app, client, make_profile, clock):
    a, b = _friends(client, make_profile)
    r = client.post(f"/api/profiles/{a['id']}/defis", json={"ami": b["id"], "reglages": {"skill": "tables", "level": 2, "rounds": 5, "roundTime": 20}}, headers=auth(a))
    assert r.status_code == 201, r.json
    cid = r.json["id"]
    assert r.json["statut"] == "a_terminer" and r.json["total"] == 5
    # tant qu'Ana n'a pas fini sa course, Bob ne voit rien
    assert client.get(f"/api/profiles/{b['id']}/defis", headers=auth(b)).json["a_relever"] == []
    assert client.get(f"/api/profiles/{b['id']}/defis/{cid}", headers=auth(b)).status_code == 400

    answers = _answers(app, cid)
    before = client.get(f"/api/profiles/{a['id']}", headers=auth(a)).json["xp"]
    end = _play(client, a, cid, [(True, 3), (True, 4), (False, 5), (True, 2), (True, 6)], clock, answers)
    assert end["fin"] and end["statut"] == "en_attente" and end["classement"] is None
    assert client.get(f"/api/profiles/{a['id']}", headers=auth(a)).json["xp"] == before + 4 * ch.XP_PER_CORRECT
    # la question ratée part dans le cahier d'erreurs
    assert len(client.get(f"/api/profiles/{a['id']}/mistakes", headers=auth(a)).json) == 1

    lst = client.get(f"/api/profiles/{b['id']}/defis", headers=auth(b)).json
    assert [d["id"] for d in lst["a_relever"]] == [cid] and lst["a_relever"][0]["ami"]["pseudo"] == "Ana"
    d = client.get(f"/api/profiles/{b['id']}/defis/{cid}", headers=auth(b)).json
    # le fantôme d'Ana : juste ou pas, et quand
    assert [g["correct"] for g in d["fantome"]] == [True, True, False, True, True]
    assert d["fantome"][0]["ms"] == 3000

    # Bob : 5 justes, il gagne
    end = _play(client, b, cid, [(True, 8)] * 5, clock, answers)
    assert end["statut"] == "termine"
    top = end["classement"][0]
    assert top["pseudo"] == "Bob" and top["winner"] and top["correct"] == 5 and not end["classement"][1]["winner"]
    prof_b = client.get(f"/api/profiles/{b['id']}", headers=auth(b)).json
    assert prof_b["duels_won"] == 1 and prof_b["xp"] == 5 * ch.XP_PER_CORRECT + ch.XP_WIN
    assert client.get(f"/api/profiles/{a['id']}", headers=auth(a)).json["duels_played"] == 1

    # Ana voit un résultat « nouveau », puis plus après l'avoir regardé
    res = client.get(f"/api/profiles/{a['id']}/defis", headers=auth(a)).json["resultats"]
    assert res[0]["nouveau"] and not res[0]["gagne"]
    client.get(f"/api/profiles/{a['id']}/defis/{cid}", headers=auth(a))
    assert not client.get(f"/api/profiles/{a['id']}/defis", headers=auth(a)).json["resultats"][0]["nouveau"]


def test_the_server_keeps_time(app, client, make_profile, clock):
    a, b = _friends(client, make_profile)
    cid = client.post(f"/api/profiles/{a['id']}/defis", json={"ami": b["id"], "reglages": {"skill": "tables", "rounds": 5, "roundTime": 10}}, headers=auth(a)).json["id"]
    answers = _answers(app, cid)
    url = f"/api/profiles/{a['id']}/defis/{cid}"
    q = client.post(f"{url}/question", headers=auth(a)).json
    assert q["remainingMs"] == 10_000
    # recharger ne relance pas le chrono
    clock.t += 4
    assert client.post(f"{url}/question", headers=auth(a)).json["remainingMs"] == 6000
    # trop tard : la bonne réponse ne compte pas
    clock.t += 8
    r = client.post(f"{url}/reponse", json={"index": 0, "reponse": answers[0]}, headers=auth(a)).json
    assert r["late"] and not r["correct"]
    # une question abandonnée (pas de réponse, temps écoulé) compte comme ratée, et on passe à la suivante
    client.post(f"{url}/question", headers=auth(a))
    clock.t += 30
    q = client.post(f"{url}/question", headers=auth(a)).json
    assert q["index"] == 2
    # pas de retour en arrière
    assert client.post(f"{url}/reponse", json={"index": 1, "reponse": answers[1]}, headers=auth(a)).status_code == 400
    # rapide et juste : plus de points que lent et juste
    r_fast = client.post(f"{url}/reponse", json={"index": 2, "reponse": answers[2]}, headers=auth(a)).json
    client.post(f"{url}/question", headers=auth(a))
    clock.t += 9
    r_slow = client.post(f"{url}/reponse", json={"index": 3, "reponse": answers[3]}, headers=auth(a)).json
    assert r_fast["gained"] > r_slow["gained"] > 0


def test_only_friends_and_limits(app, client, make_profile, clock):
    a, b = _friends(client, make_profile)
    c = make_profile("Cléo")
    assert client.post(f"/api/profiles/{a['id']}/defis", json={"ami": c["id"]}, headers=auth(a)).status_code == 400
    for _ in range(ch.MAX_PER_FRIEND):
        assert client.post(f"/api/profiles/{a['id']}/defis", json={"ami": b["id"]}, headers=auth(a)).status_code == 201
    r = client.post(f"/api/profiles/{a['id']}/defis", json={"ami": b["id"]}, headers=auth(a))
    assert r.status_code == 400 and "3 défis" in r.json["error"]
    # Cléo ne voit pas les défis des autres
    cid = client.get(f"/api/profiles/{a['id']}/defis", headers=auth(a)).json["a_terminer"][0]["id"]
    assert client.get(f"/api/profiles/{c['id']}/defis/{cid}", headers=auth(c)).status_code == 400


def test_tie_and_rematch_settings(app, client, make_profile, clock):
    a, b = _friends(client, make_profile)
    cid = client.post(f"/api/profiles/{a['id']}/defis", json={"ami": b["id"], "reglages": {"skill": "fractions", "level": 4, "rounds": 5, "roundTime": 30}}, headers=auth(a)).json["id"]
    answers = _answers(app, cid)
    _play(client, a, cid, [(True, 5)] * 5, clock, answers)
    end = _play(client, b, cid, [(True, 5)] * 5, clock, answers)
    assert not any(r["winner"] for r in end["classement"])
    d = client.get(f"/api/profiles/{b['id']}/defis/{cid}", headers=auth(b)).json
    assert d["egalite"] and d["reglages"]["skill"] == "fractions" and d["reglages"]["level"] == 4 and d["reglages"]["mode"] == "duel"
