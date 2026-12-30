import random

import pytest

from app.pedagogy.adaptive import LEVEL_UP_STREAK, SkillState, apply_answer, player_level
from app.pedagogy.generators import (GRADES, MAX_LEVEL, MIN_LEVEL, SKILLS, check_answer, fmt, generate_classic,
                                     level_bounds, parse_answer)


@pytest.mark.parametrize("skill", [k for k, s in SKILLS.items() if s.generator and s.min_level <= 1])  # école : réponses positives
@pytest.mark.parametrize("level", range(1, 6))
def test_generators_are_self_consistent(skill, level):
    rng = random.Random(skill + str(level))
    for _ in range(500):
        q = generate_classic(skill, level, rng)
        assert q.prompt and q.explanation
        assert q.answer >= 0
        assert check_answer(q, fmt(q.answer)), (q.prompt, q.answer)
        pub = q.public()
        assert "answer" not in pub and "explanation" not in pub


def test_parse_answer_french_formats():
    assert parse_answer("3,5") == 3.5
    assert parse_answer("1 250") == 1250
    assert parse_answer("1 250,75") == 1250.75
    assert parse_answer("") is None
    assert parse_answer("abc") is None


def test_fmt():
    assert fmt(12345) == "12 345"
    assert fmt(0.25) == "0,25"
    assert fmt(4.0) == "4"


def test_level_up_after_streak_and_star():
    st = SkillState()
    for _ in range(3):
        assert not apply_answer(st, True).leveled_up
    t = apply_answer(st, True)
    assert t.leveled_up and t.star_gained and st.level == 2 and st.mastered == 1


def test_level_down_after_two_errors_in_three():
    st = SkillState(level=3)
    apply_answer(st, False)
    t = apply_answer(st, False)
    assert t.leveled_down and st.level == 2


def test_level_stays_within_the_skill_bounds():
    """Chaque notion reste dans ses niveaux ; la culture garde ses 5 niveaux."""
    for skill in ("addition", "geographie"):
        lo, hi = level_bounds(skill)
        st = SkillState(level=lo)
        for _ in range(5):
            apply_answer(st, False, skill)
        assert st.level == lo
        st = SkillState(level=hi, mastered=hi - 1)
        for _ in range(LEVEL_UP_STREAK):
            apply_answer(st, True, skill)
        assert st.level == hi and st.mastered == hi
    assert level_bounds("geographie") == (1, 5)


def test_grade_scale_goes_from_cp_to_expert():
    assert GRADES[MIN_LEVEL] == "CP" and GRADES[MAX_LEVEL] == "Expert" and len(GRADES) == 10
    for key, skill in SKILLS.items():
        assert MIN_LEVEL <= skill.min_level <= skill.max_level <= MAX_LEVEL, key
        if skill.generator:
            q = generate_classic(key, MAX_LEVEL + 3)
            assert q is not None and q.level == skill.max_level, key


def test_player_level_curve():
    assert player_level(0)["level"] == 1
    assert player_level(100)["level"] == 2
    assert player_level(250)["level"] == 3
