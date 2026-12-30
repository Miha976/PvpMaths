"""Énigmes et logique : suites, raisonnement et dénombrement, du CM2 à l'expert."""
import random

import pytest

from app.pedagogy.generators import SKILLS, check_answer, generate_classic, open_skills


@pytest.mark.parametrize("level", range(4, 10))
def test_riddles_are_consistent_and_varied(level):
    rng = random.Random(level)
    prompts = set()
    for _ in range(400):
        q = generate_classic("logique", level, rng)
        assert q.level == level and q.answer == int(q.answer) and q.answer >= 0
        assert check_answer(q, q.expected_label()) and q.explanation and q.hints
        assert "il ou elle" not in q.prompt
        prompts.add((q.prompt, str(q.visual)))  # un carré magique a le même énoncé, pas la même grille
    assert len(prompts) >= 40


def test_known_answers():
    from app.pedagogy.logique import _riddle
    rng = random.Random(0)
    for _ in range(300):
        q = _riddle(9, rng)
        if "carrés de toutes tailles" in q.prompt and "4 × 4" in q.prompt:
            assert q.answer == 30
        if "horloge à 3 h 30" in q.prompt:
            assert q.answer == 75
        if "diviseurs" in q.prompt and q.prompt.startswith("Combien 360 "):
            assert q.answer == 24


def test_logic_opens_from_cm2():
    assert SKILLS["logique"].min_level == 4
    assert "logique" not in open_skills(lambda k: 2)
    assert "logique" in open_skills(lambda k: 3)
