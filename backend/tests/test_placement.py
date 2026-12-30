"""Test de placement : 8 questions, un niveau de départ du CP à l'expert."""
import pytest

from app.pedagogy.placement import LENGTH, Placement
from tests.conftest import auth


def run(skill_of_answer):
    p = Placement()
    while not p.done:
        p.answer(skill_of_answer(p.level))
    return p.result()


@pytest.mark.parametrize("true_level", range(0, 10))
def test_search_finds_the_level(true_level):
    """Un joueur qui réussit tout jusqu'à son niveau et rate tout au-dessus est placé à ±1 de son niveau."""
    found = run(lambda lv: lv <= true_level)
    assert abs(found - true_level) <= 1


def test_all_wrong_gives_cp_and_all_right_gives_expert():
    assert run(lambda lv: False) == 0
    assert run(lambda lv: True) == 9


def test_placement_session_sets_the_levels(app, client, make_profile):
    p = make_profile(pseudo="Ana")
    assert client.get(f"/api/profiles/{p['id']}", headers=auth(p)).json["placed"] is False
    s = client.post("/api/sessions", json={"profileId": p["id"], "mode": "placement"}, headers=auth(p))
    assert s.status_code == 201 and s.json["total"] == LENGTH
    sid = s.json["sessionId"]
    sessions = app.extensions["pvpmaths"]["sessions"]
    for _ in range(LENGTH):
        nxt = client.post(f"/api/sessions/{sid}/next").json
        q = sessions._sessions[sid].question
        client.post(f"/api/sessions/{sid}/answer", json={"questionId": nxt["question"]["id"], "answer": q.answer})
    done = client.post(f"/api/sessions/{sid}/next").json
    assert done["done"] and done["summary"]["placement"] == {"level": 9, "grade": "Expert"}
    prof = client.get(f"/api/profiles/{p['id']}", headers=auth(p)).json
    assert prof["placed"] is True
    levels = {s["key"]: s["level"] for s in prof["skills"]}
    assert levels["addition"] == 9 and levels["equations"] == 9 and levels["sciences"] == 9
    assert prof["open_mistakes"] == 0


def test_solid_depends_on_the_first_level_of_the_skill():
    from app.pedagogy.report import skill_status
    assert skill_status(4, 10, 5, 0, 0) == "solide"                  # école : solide au CM2
    assert skill_status(6, 10, 5, 0, 0, first_level=6) != "solide"   # collège : une 5e ne suffit pas
    assert skill_status(9, 10, 5, 0, 0, first_level=6) == "solide"
