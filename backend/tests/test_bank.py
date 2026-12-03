"""Banque de situations : chaque situation doit produire des questions justes à tous ses niveaux."""
import random
import re

import pytest

from app.pedagogy import bank, campaigns
from app.pedagogy.bank import BankError, evaluate, load_bank, render
from app.pedagogy.generators import SKILLS, check_answer, fmt
from app.pedagogy.questions import REAL_LIFE, pick_question
from fractions import Fraction

# la banque « vraie vie » et les situations des métiers passent les mêmes contrôles
SITUATIONS = load_bank() + [s for m in campaigns.METIERS.values() for s in m.situations.values()]


@pytest.mark.parametrize("sit", SITUATIONS, ids=[s.id for s in SITUATIONS])
def test_situation_is_valid_at_every_level(sit):
    rng = random.Random(sit.id)
    for level in sit.levels:
        prompts = set()
        for _ in range(150):
            q = bank.instantiate(sit, level, rng)
            text = " ".join([q.prompt, *q.explanation, *q.hints, *(q.choices or []), q.unit or ""])
            assert "{" not in text and "}" not in text, text
            assert not re.search(r"(?<!,)\b1 (?!000)[a-zé]+s\b(?! (?:de|d'))", text.replace("1 h", "")), text  # « 1 places »
            assert q.explanation, sit.id
            good = str(int(q.answer)) if q.choices else fmt(q.answer)
            assert check_answer(q, good)
            if q.choices:
                assert len(set(q.choices)) == len(q.choices) >= 2
                assert not check_answer(q, str((int(q.answer) + 1) % len(q.choices)))
            prompts.add(q.prompt)
        assert len(prompts) > 1 or sit.vars == {}, f"{sit.id} ne varie pas au niveau {level}"


def test_every_skill_and_level_is_reachable():
    """Chaque notion propose une question à chaque niveau (calcul « nu » ou situation)."""
    for skill, s in SKILLS.items():
        for level in range(1, 6):
            assert s.generator or bank.situations_for(skill, level), (skill, level)


def test_safe_evaluator_rejects_code():
    for expr in ["__import__('os')", "open('x')", "(1).__class__", "[x for x in y]", "2 ** 100"]:
        with pytest.raises(BankError):
            evaluate(expr, {"y": []})
    assert evaluate("7 // 2", {}) == 3 and isinstance(evaluate("7 // 2", {}), Fraction)
    assert evaluate("arrondi(2.345, 2)", {}) == Fraction("2.34") or evaluate("arrondi(2.345, 2)", {}) == Fraction("2.35")


def test_formats():
    env = {"p": Fraction("3.5"), "h": Fraction(845), "d": Fraction(125), "y": Fraction(2014)}
    assert render("{p:€}", env) == "3,50 €"
    assert render("{h:h}", env) == "14 h 05"
    assert render("{d:d}", env) == "2 h 05 min"
    assert render("{y:n} / {y}", env) == "2014 / 2 014"


def test_no_repetition_within_recent_window():
    rng = random.Random(1)
    recent = []
    for _ in range(30):
        q = pick_question("proportion", 4, rng, recent, mode="bank")
        assert q.template not in recent or len(bank.situations_for("proportion", 4)) <= len(recent)
        recent.append(q.template)


def test_theme_and_real_life_modes():
    rng = random.Random(2)
    for _ in range(40):
        q = pick_question(REAL_LIFE, 3, rng, theme="sport", mode="bank")
        assert q.theme == "sport"
    q = pick_question(REAL_LIFE, 2, rng, mode="bank")
    assert q.template is not None


def test_real_life_spreads_themes():
    """Au niveau 1, aucun thème ne doit dominer et jamais deux fois le même thème d'affilée."""
    from collections import Counter
    rng = random.Random(5)
    recent, themes = [], []
    for _ in range(12):
        q = pick_question(REAL_LIFE, 1, rng, recent, mode="bank", level_of=lambda _s: 1)
        recent.append(q.template)
        themes.append(q.theme)
    assert all(a != b for a, b in zip(themes, themes[1:]))
    assert Counter(themes).most_common(1)[0][1] <= 3
