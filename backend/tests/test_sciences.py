"""Sciences : phénomènes physiques, de la 6e à l'expert."""
import random

import pytest

from app.pedagogy.generators import SKILLS, check_answer, generate_classic, open_skills
from app.pedagogy.sciences import BY_LEVEL


@pytest.mark.parametrize("level", sorted(BY_LEVEL))
def test_every_formula_is_consistent(level):
    for fn in BY_LEVEL[level]:
        rng = random.Random(fn.__name__)
        for _ in range(200):
            q = fn(level, rng)
            assert q.skill == "sciences" and q.level == level and q.unit and q.answer > 0
            assert check_answer(q, q.expected_label()), q.prompt
            assert check_answer(q, f"{q.expected_label()} {q.unit}")  # avec l'unité
            assert q.explanation and q.hints and "{" not in q.prompt


def test_known_values():
    rng = random.Random(1)
    for _ in range(200):
        q = generate_classic("sciences", 5, rng)
        if "tonnerre 3 secondes" in q.prompt:
            assert q.answer == 1020
        q = generate_classic("sciences", 9, rng)
        if "au bout de 2 s" in q.prompt:
            assert q.answer == pytest.approx(19.6)


def test_sciences_open_from_sixth_grade():
    assert SKILLS["sciences"].min_level == 5
    assert "sciences" not in open_skills(lambda k: 3) and "sciences" in open_skills(lambda k: 4)
