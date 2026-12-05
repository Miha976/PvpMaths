"""Autres formes de questions (forms.py)."""
import random

from app.pedagogy import bank, forms
from app.pedagogy.diagnosis import diagnose
from app.pedagogy.generators import Question, check_answer
from app.pedagogy.questions import instantiate_near
from app.pedagogy.schema import from_prompt


def _problem(prompt: str, answer: float, unit: str) -> Question:
    q = Question("problemes", 2, prompt, answer, ["Étape 1"], ["Indice"], unit=unit)
    q.schema = from_prompt(prompt, answer)
    return q


SOUP = _problem("Tom avait 60 mangues. Il en donne 33 à sa sœur. Combien lui en reste-t-il ?", 27, "mangues")
POOL = _problem("La piscine mesure 50 mètres. Ibrahim nage 16 longueurs. Combien de mètres a-t-il nagés ?", 800, "m")


def test_which_operation_offers_the_right_calculation():
    q = forms.which_operation(SOUP, random.Random(1))
    assert q is not None and q.ask and q.unit is None
    assert q.choices[int(q.answer)] == "60 − 33"
    assert "60 + 33" in q.choices
    wrong = next(i for i, c in enumerate(q.choices) if c == "60 + 33")
    assert "93" in diagnose(q, wrong)
    assert q.id != SOUP.id


def test_estimation_choices_are_orders_of_magnitude():
    for seed in range(20):
        q = forms.estimation(POOL, random.Random(seed))
        assert q is not None
        assert q.choices[int(q.answer)] == "environ 800 m"
        assert len(q.choices) == 3
    assert forms.estimation(SOUP, random.Random(0)) is None  # trop petit pour estimer


def test_true_or_false_and_fix_mistake():
    answers = set()
    for seed in range(30):
        q = forms.true_or_false(SOUP, random.Random(seed))
        assert q.choices == ["Oui, c'est juste", "Non, c'est faux"]
        answers.add(int(q.answer))
        if q.answer == 1:
            assert "93" in q.ask  # 60 + 33 : l'erreur la plus courante pour une soustraction
        assert diagnose(q, 1 - int(q.answer))
    assert answers == {0, 1}
    q = forms.fix_mistake(SOUP, random.Random(0))
    assert q.answer == 27 and "60 + 33 = 93" in q.ask
    assert "trompé" in diagnose(q, 93)


def test_useless_data_adds_a_sentence_before_the_question():
    q = forms.useless_data(SOUP, random.Random(3))
    assert q.prompt.startswith("Tom avait 60 mangues. Il en donne 33 à sa sœur. ")
    assert q.prompt.endswith("Combien lui en reste-t-il ?")
    assert len(q.prompt) > len(SOUP.prompt)
    assert q.answer == 27 and "ne sert pas" in q.explanation[0]


def test_number_line_accepts_the_nearest_tick():
    for level in range(1, 6):
        for seed in range(10):
            for q in (forms.number_line_decimal(level, random.Random(seed)), forms.number_line_fraction(level, random.Random(seed))):
                v = q.visual
                assert v["min"] < q.answer < v["max"]
                assert check_answer(q, q.answer + v["step"] * 0.4)
                assert not check_answer(q, q.answer + v["step"])
                assert "trait" in diagnose(q, q.answer + v["step"]) or "unité" in diagnose(q, q.answer + v["step"])
    q = forms.number_line_fraction(2, random.Random(1))
    assert "/" in q.expected_label()


def test_vary_on_the_whole_bank_gives_answerable_questions():
    rng = random.Random(5)
    seen = set()
    for sit in bank.BANK:
        for _ in range(3):
            q = forms.vary(instantiate_near(sit, rng.randint(1, 5), rng), rng, share=1)
            seen.add(q.ask.split(" ")[0] if q.ask else None)
            assert check_answer(q, q.answer)
            if q.choices:
                assert 0 <= int(q.answer) < len(q.choices)
    assert len(seen) >= 5


def test_no_missing_elision_in_any_question():
    """« de Inès », « de élèves » : jamais, quelle que soit la situation, le prénom ou la forme."""
    import random
    import re
    from app.pedagogy import bank
    from app.pedagogy.bank import instantiate
    from app.pedagogy.forms import vary
    from app.pedagogy.generators import SKILLS, elide, generate_classic
    bad = re.compile(r"\b([Dd]e|[Qq]ue) (?!onze\b)[AEIOUÉÈÊÂÎÔÛaeiouéèêâîôû]")
    assert elide("Le thermomètre de Inès") == "Le thermomètre d'Inès" and elide("de Yanis") == "de Yanis"
    rng = random.Random(7)
    questions = []
    for sit in bank.BANK:
        for lv in (1, 3, 5):
            try:
                q = instantiate(sit, lv, rng)
            except Exception:
                continue
            questions += [q, vary(q, rng, share=1)]
    questions += [generate_classic(k, lv, rng) for k, s in SKILLS.items() if s.generator for lv in (1, 3, 5) for _ in range(20)]
    for q in questions:
        for text in [q.prompt, q.ask or "", *q.explanation, *q.hints, *(t[1] for t in q.traps), *(q.choices or [])]:
            assert not bad.search(text), text
