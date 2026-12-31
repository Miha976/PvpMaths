"""AnliQuiz sur Mayotte seulement : défi du jour sans maths, calculs sur Mayotte dans « Sciences et découvertes »."""
import random
from collections import deque
from datetime import date

from app.pedagogy import bank, culture
from app.pedagogy.generators import check_answer
from app.pedagogy.spaced import twin
from app.realtime.rooms import DEFAULT_SETTINGS, round_question

from .conftest import auth

CALCS = [s for s in bank.BANK if s.mayotte]


def test_the_mayotte_calcs_are_tagged():
    assert len(CALCS) == 18 and all(s.theme == "histoire_sciences" for s in CALCS)


def test_a_mayotte_calc_counts_in_sciences_et_decouvertes():
    rng = random.Random(4)
    for level in range(1, 6):
        for _ in range(30):
            q = culture.mayotte_calc(level, rng)
            assert q is not None and q.skill == "decouvertes" and q.schema is None
            assert q.time_s and q.time_s >= 10
            assert check_answer(q, q.answer if q.choices is None else 0) or q.choices is not None


def test_the_level_moves_the_calc_up_its_own_levels():
    sit = next(s for s in CALCS if len(s.levels) == 3)
    hits = {lv: set() for lv in (1, 5)}
    for lv in hits:
        rng = random.Random(lv)
        for _ in range(400):
            q = culture.mayotte_calc(lv, rng, [s.id for s in CALCS if s.id != sit.id])
            hits[lv].add(q.level)
    assert hits[1] == {min(sit.levels)} and hits[5] == {max(sit.levels)}


def test_about_one_question_in_four_is_a_calc_in_decouvertes():
    rng = random.Random(9)
    calcs = sum(culture.pick("decouvertes", rng).template in {s.id for s in CALCS} for _ in range(800))
    assert 140 < calcs < 260
    assert not any(culture.pick("histoire", rng).template.startswith("hs-") for _ in range(200))


def test_a_calc_seen_comes_back_as_a_twin_in_its_theme():
    q = culture.mayotte_calc(3, random.Random(1))
    again = twin(q, 1, random.Random(2))
    assert again.template == q.template and again.skill == "decouvertes"


def test_games_start_on_mayotte():
    assert DEFAULT_SETTINGS["skill"] == culture.MIXED
    q = round_question(dict(DEFAULT_SETTINGS), random.Random(3), deque())
    assert q.skill in culture.SUBJECTS


def test_the_daily_challenge_is_only_about_mayotte(app, client):
    p = client.post("/api/profiles", json={"pseudo": "Anli", "avatar": "🦊"}).get_json()
    sid = client.post("/api/sessions", json={"profileId": p["id"], "mode": "daily", "day": date.today().isoformat()},
                      headers=auth(p)).get_json()["sessionId"]
    for _ in range(5):
        q = client.post(f"/api/sessions/{sid}/next", headers=auth(p)).get_json()["question"]
        assert q["skill"] in culture.SUBJECTS
        client.post(f"/api/sessions/{sid}/answer", json={"questionId": q["id"], "answer": "-1"}, headers=auth(p))
