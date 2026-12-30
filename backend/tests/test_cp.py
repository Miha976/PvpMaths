"""Niveau 0 (CP) : nombres jusqu'à 20, dizaines et unités, doubles et moitiés, petits problèmes."""
import random
import re

import pytest

from app.pedagogy.forms import vary
from app.pedagogy.generators import CP_GENERATORS, SKILLS, check_answer, generate_classic, level_bounds
from app.pedagogy.questions import pick_question


@pytest.mark.parametrize("skill", sorted(CP_GENERATORS))
def test_cp_questions_are_small_and_consistent(skill):
    rng = random.Random(skill)
    prompts = set()
    for _ in range(500):
        q = generate_classic(skill, 0, rng)
        assert q.level == 0 and q.skill == skill
        assert q.answer == int(q.answer) and 0 <= q.answer <= 99
        assert check_answer(q, q.expected_label())
        assert q.explanation and q.hints
        numbers = [int(x) for x in re.findall(r"\d+", q.prompt)]
        limit = 99 if skill == "mult10" else 20
        assert all(n <= limit for n in numbers), q.prompt
        assert not re.search(r"\b1 [a-zé]+s\b", q.prompt), q.prompt  # pas de « 1 billes »
        prompts.add(q.prompt)
    assert len(prompts) >= 20  # doubles et moitiés : 20 questions possibles


def test_only_four_skills_open_the_cp():
    assert {k for k, s in SKILLS.items() if s.min_level == 0} == set(CP_GENERATORS)
    assert level_bounds("addition") == (0, 5) and level_bounds("fractions") == (1, 5)


def test_cp_forms_only_use_plus_and_minus():
    rng = random.Random(7)
    for _ in range(300):
        q = vary(generate_classic("problemes", 0, rng), rng, share=1.0)
        for c in q.choices or []:
            assert "×" not in c and "÷" not in c and "environ" not in c, c


def test_cp_training_stays_on_cp_questions():
    """Au CP, l'entraînement ne tire pas de situations de la banque (pensées à partir du CE1)."""
    rng = random.Random(3)
    for skill in CP_GENERATORS:
        for _ in range(50):
            assert pick_question(skill, 0, rng).level == 0
