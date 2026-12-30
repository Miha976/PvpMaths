"""Notions du collège : relatifs, calcul littéral, puissances, équations."""
import random

import pytest

from app.pedagogy.generators import (MAX_LEVEL, SCHOOL_SKILLS, SKILLS, check_answer, generate_classic, open_skills,
                                     skills_at)
from app.realtime.rooms import round_question

COLLEGE = ["relatifs", "litteral", "puissances", "equations"]


@pytest.mark.parametrize("skill", COLLEGE)
def test_college_questions_are_consistent(skill):
    lo = SKILLS[skill].min_level
    for level in range(lo, MAX_LEVEL + 1):
        rng = random.Random(f"{skill}{level}")
        prompts = set()
        for _ in range(300):
            q = generate_classic(skill, level, rng)
            assert q.level == level and q.answer == int(q.answer)
            assert check_answer(q, q.expected_label()), q.prompt
            assert check_answer(q, str(int(q.answer)))  # « -8 » tapé avec la touche ±
            assert q.explanation and q.hints and "None" not in q.prompt and "+ −" not in q.prompt
            prompts.add(q.prompt)
        assert len(prompts) >= 20, (skill, level)


def test_negative_answers_exist():
    rng = random.Random(1)
    assert any(generate_classic("equations", 9, rng).answer < 0 for _ in range(100))
    assert any(generate_classic("relatifs", 6, rng).answer < 0 for _ in range(100))


def test_college_skills_open_near_their_level():
    assert set(COLLEGE).isdisjoint(SCHOOL_SKILLS)
    child = open_skills(lambda k: 3)  # CM1 partout
    assert not set(COLLEGE) & set(child) and set(SCHOOL_SKILLS) <= set(child)
    teen = open_skills(lambda k: 6 if k == "addition" else 2)  # 5e en calcul mental : relatifs et littéral (5e), puissances et équations (4e)
    assert set(COLLEGE) <= set(teen)
    almost = open_skills(lambda k: 5 if k == "addition" else 2)  # 6e : seulement les notions de 5e
    assert {"relatifs", "litteral"} <= set(almost) and "equations" not in almost


def test_duel_all_skills_matches_level():
    assert "equations" not in skills_at(3) and "equations" in skills_at(8)
    rng = random.Random(2)
    from collections import deque
    for _ in range(200):
        q = round_question({"skill": "all", "level": 2, "theme": None}, rng, deque(maxlen=20))
        assert q.skill not in COLLEGE
