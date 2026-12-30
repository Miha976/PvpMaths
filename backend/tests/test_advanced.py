"""Niveaux 6 à 9 (5e, 4e, 3e, expert) des notions existantes, et difficulté des duels."""
import math
import random

import pytest

from app.pedagogy.advanced import ADVANCED, FIRST_LEVEL
from app.pedagogy.generators import MAX_LEVEL, SKILLS, can_generate, check_answer, generate_classic, level_bounds
from app.pedagogy.questions import pick_question
from app.realtime.rooms import sanitize_settings


@pytest.mark.parametrize("skill", sorted(ADVANCED))
@pytest.mark.parametrize("level", range(FIRST_LEVEL, MAX_LEVEL + 1))
def test_advanced_questions_are_exact_and_varied(skill, level):
    rng = random.Random(f"{skill}-{level}")
    prompts = set()
    for _ in range(300):
        q = generate_classic(skill, level, rng)
        assert q is not None and q.skill == skill and q.level == level
        assert math.isfinite(q.answer) and q.answer > 0
        assert check_answer(q, q.expected_label()), (q.prompt, q.expected_label())
        assert q.explanation and q.hints
        assert "10^" not in q.prompt and "None" not in q.prompt
        prompts.add(q.prompt)
    assert len(prompts) >= 20, skill


def test_every_skill_reaches_expert():
    for key in SKILLS:
        assert level_bounds(key)[1] == MAX_LEVEL
        assert can_generate(key, MAX_LEVEL)
    assert not can_generate("mesures", 3)  # aux niveaux de l'école, les mesures restent dans la banque


def test_advanced_training_stays_at_level():
    rng = random.Random(4)
    for skill in SKILLS:
        for _ in range(30):
            assert pick_question(skill, 8, rng).level == 8


def test_duel_difficulty_follows_the_skill():
    assert sanitize_settings({"skill": "mental", "level": 9})["level"] == 9
    assert sanitize_settings({"skill": "mental", "level": 0})["level"] == 0
    assert sanitize_settings({"skill": "geographie", "level": 9})["level"] == 5
    assert sanitize_settings({"skill": "mayotte", "level": 0})["level"] == 1


def test_duel_levels_snap_to_difficulty_steps():
    from app.pedagogy.generators import difficulty_levels
    assert difficulty_levels(0, 9) == [0, 2, 5, 7, 9]
    assert difficulty_levels(1, 9) == [1, 3, 5, 7, 9]
    assert difficulty_levels(5, 9) == [5, 6, 7, 8, 9]
    assert difficulty_levels(7, 9) == [7, 8, 9]
    assert sanitize_settings({"skill": "fractions", "level": 4})["level"] == 3
    assert sanitize_settings({"skill": "sciences", "level": 2})["level"] == 5
    assert sanitize_settings({"skill": "equations", "level": 0})["level"] == 7
