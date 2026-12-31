"""Culture générale sur Mayotte : la banque, le tirage sans répétition, et le jeu seul ou à plusieurs."""
import random
from collections import deque
from datetime import date

import pytest

from app.pedagogy import culture
from app.pedagogy.generators import check_answer
from app.pedagogy.spaced import twin
from app.realtime.rooms import round_question, sanitize_settings

from .conftest import auth


def test_bank_is_large_and_sourced():
    assert len(culture.FACTS) >= 200
    for subject in culture.SUBJECTS:
        assert sum(f.subject == subject for f in culture.FACTS) >= 45
    assert {s for f in culture.FACTS for s in f.sources} == set(culture.SOURCES)


@pytest.mark.parametrize("fact", culture.FACTS, ids=lambda f: f.id)
def test_every_question_has_one_right_answer(fact):
    q = culture.to_question(fact, 2, random.Random(1))
    if fact.order:  # « remettre dans l'ordre » : voir test_ordre.py
        assert q.expected_label() == " → ".join(fact.order)
        return
    assert len(q.choices) == len(set(q.choices)) == culture.CHOICES
    assert q.expected_label() == fact.right
    assert [check_answer(q, i) for i in range(4)].count(True) == 1
    assert not any(line.startswith("Source") for line in q.explanation)  # la source n'est pas montrée au joueur


def test_right_answer_is_not_always_in_the_same_place():
    rng = random.Random(3)
    assert {culture.to_question(culture.FACTS[0], 1, rng).answer for _ in range(60)} == {0, 1, 2, 3}


def test_no_repeat_until_everything_was_seen(monkeypatch):
    monkeypatch.setattr(culture, "CALC_SHARE", 0)  # les calculs sur Mayotte sont testés à part
    rng, seen = random.Random(5), []
    active = [f for f in culture.FACTS if f.active(date.today())]
    for _ in active:
        seen.append(culture.pick(culture.MIXED, rng, seen).template)
    assert len(set(seen)) == len(active)
    again = culture.pick("histoire", rng, seen)  # tout a été vu : on reprend par les plus anciennes
    mine = [t for t in seen if culture._BY_ID[t].subject == "histoire"]
    assert again.template in mine[:len(mine) // 2]


def test_level_goes_first_to_matching_questions():
    q = culture.pick("geographie", random.Random(2), (), lambda _s: 1)
    assert culture._BY_ID[q.template].level == 1


def test_expired_fact_is_not_asked(monkeypatch):
    fact = next(f for f in culture.FACTS if f.until)
    monkeypatch.setattr(culture, "FACTS", [fact, next(f for f in culture.FACTS if f.subject == fact.subject and not f.until)])
    late = date(fact.until.year + 1, 1, 1)
    assert all(culture.pick(fact.subject, random.Random(i), (), today=late).template != fact.id for i in range(20))


def test_review_uses_the_current_version():
    fact = culture.FACTS[0]
    old = culture.to_question(fact, 1, random.Random(1))
    old.explanation = ["ancienne explication"]
    assert twin(old, 0, random.Random(2)).explanation[0] == fact.explanation
    old.template = culture.PREFIX + "question-retiree"
    assert culture.retired(old)


@pytest.mark.parametrize("bad", [
    'id="a"\nniveau=1\nquestion="Q ?"\nchoix=["a","b","c","d"]\nexplication="e"\nsource="inconnue"',
    'id="a"\nniveau=4\nquestion="Q ?"\nchoix=["a","b","c","d"]\nexplication="e"\nsource="s"',
    'id="a"\nniveau=1\nquestion="Q ?"\nchoix=["a","A","c","d"]\nexplication="e"\nsource="s"',
    'id="a"\nniveau=1\nquestion="Q ?"\nchoix=["a","b"]\nexplication="e"\nsource="s"',
    'id="a"\nniveau=1\nquestion="Q ?"\nchoix=["a","b","c","d"]\nexplication="e"',
])
def test_bad_question_is_refused(tmp_path, bad):
    (tmp_path / "sources.toml").write_text('[s]\ntitre="S"\nurl="https://a.fr"\nverifie=2026-01-01\n', encoding="utf-8")
    for s in culture.SUBJECTS:
        (tmp_path / f"{s}.toml").write_text(f"[[q]]\n{bad}\n" if s == "lieux" else "", encoding="utf-8")
    with pytest.raises(culture.CultureError):
        culture.load(tmp_path)


def test_multiplayer_round():
    s = sanitize_settings({"skill": "mayotte", "theme": "cuisine"})
    assert s["skill"] == "mayotte"
    recent = deque(maxlen=120)
    qs = [round_question(s, random.Random(i), recent) for i in range(20)]
    assert {q.skill for q in qs} <= set(culture.SUBJECTS) and len({q.template for q in qs}) == 20


def test_training_session(app, client):
    pid = client.post("/api/profiles", json={"pseudo": "Anli", "avatar": "🦊"}).get_json()
    pid, headers = pid["id"], auth(pid)
    for skill in ("mayotte", "histoire"):
        sid = client.post("/api/sessions", json={"profileId": pid, "mode": "training", "skill": skill}, headers=headers)
        assert sid.status_code < 300, sid.get_json()
    repo = app.extensions["pvpmaths"]["repo"]
    for i in range(300):
        repo.remember_template(pid, f"{culture.PREFIX}{i}")
        repo.remember_template(pid, f"maths-{i}")
    recent = repo.recent_templates(pid)
    assert sum(t.startswith(culture.PREFIX) for t in recent) >= 300
    assert sum(t.startswith("maths-") for t in recent) == repo.RECENT_MAX
    profile = client.get(f"/api/profiles/{pid}", headers=headers).get_json()
    assert [s["key"] for s in profile["mayotte"]] == list(culture.SUBJECTS)


def test_daily_challenge_mixes_mayotte_and_maths(app, client, monkeypatch):
    monkeypatch.setattr("app.features.MATHS", True)
    p = client.post("/api/profiles", json={"pseudo": "Anli", "avatar": "🦊"}).get_json()
    start = client.post("/api/sessions", json={"profileId": p["id"], "mode": "daily", "day": date.today().isoformat()},
                        headers=auth(p)).get_json()
    session = app.extensions["pvpmaths"]["sessions"]._get(start["sessionId"])
    asked = []
    for _ in range(5):
        q = client.post(f"/api/sessions/{start['sessionId']}/next", headers=auth(p)).get_json()["question"]
        asked.append(q["skill"])
        # toujours juste : rien n'entre dans le cahier d'erreurs, la 5e question est donc une situation de maths
        done = client.post(f"/api/sessions/{start['sessionId']}/answer",
                           json={"questionId": q["id"], "answer": str(session.question.answer)}, headers=auth(p)).get_json()
        assert done["correct"]
    assert [s in culture.SUBJECTS for s in asked] == [True, False, True, False, False]


def test_daily_challenge_does_not_ask_again_what_was_just_missed(app, client, monkeypatch):
    monkeypatch.setattr("app.features.MATHS", True)
    p = client.post("/api/profiles", json={"pseudo": "Anli", "avatar": "🦊"}).get_json()
    sid = client.post("/api/sessions", json={"profileId": p["id"], "mode": "daily", "day": date.today().isoformat()},
                      headers=auth(p)).get_json()["sessionId"]
    prompts = []
    for _ in range(5):
        q = client.post(f"/api/sessions/{sid}/next", headers=auth(p)).get_json()["question"]
        prompts.append(q["prompt"])
        client.post(f"/api/sessions/{sid}/answer", json={"questionId": q["id"], "answer": "-1"}, headers=auth(p))
    assert len(set(prompts)) == 5 and q["skill"] not in culture.SUBJECTS


def test_old_saved_questions_lose_their_source_line():
    from app.pedagogy.generators import Question
    q = Question.from_dict({"skill": "histoire", "level": 2, "prompt": "?", "answer": 0, "choices": ["a", "b"],
                            "explanation": ["Parce que.", "Source : Wikipédia."]})
    assert q.explanation == ["Parce que."]
