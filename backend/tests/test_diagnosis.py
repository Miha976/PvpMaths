"""Le diagnostic des réponses fausses : il reconnaît les erreurs courantes et se tait sinon."""
import random

from app.pedagogy import campaigns
from app.pedagogy.bank import BANK, instantiate, parse_situations, THEMES
from app.pedagogy.diagnosis import diagnose, prompt_numbers
from app.pedagogy.generators import Question, fmt


def q(prompt, answer, unit=None, skill="problemes", traps=None, choices=None):
    return Question(skill=skill, level=3, prompt=prompt, answer=answer, explanation=[], unit=unit,
                    traps=traps or [], choices=choices)


GLACE = q("Tu charges 14 sacs de glace de 20 kg. Quelle masse de glace emportes-tu ?", 280, unit="kg")


def test_numbers_of_the_prompt_are_read_the_french_way():
    assert prompt_numbers("Il paie 1 250 € puis 2,5 € et encore 40 €, soit 40 au total.") == [1250, 2.5, 40]


def test_wrong_operation_says_which_one_was_needed():
    assert diagnose(GLACE, "34") == "On dirait que tu as additionné 14 et 20 (34). Ici, il fallait multiplier : 14 × 20."
    assert "soustrait 14 de 20" in diagnose(GLACE, "6")
    tables = q("7 × 8 = ?", 56, skill="tables")
    assert "additionné 7 et 8" in diagnose(tables, "15")


def test_fractions_of_a_quantity():
    enfants = q("84 visiteurs sont venus. Les 2/3 sont des enfants. Combien d'enfants ?", 56)
    assert diagnose(enfants, "28") == ("Tu as trouvé 1/3 de 84, c'est 28. Pour les 2/3, il faut encore multiplier par 2 : "
                                       "28 × 2 = 56.")
    reste = q("Le trajet fait 120 km. La famille a parcouru les 3/4 du trajet. Combien de km reste-t-il ?", 30)
    assert "ce qui reste : 120 − 90" in diagnose(reste, "90")
    adoptes = q("Le refuge accueillait 200 animaux. 75 % ont été adoptés. Combien d'animaux adoptés ?", 150)
    assert "Tu as calculé ce qui reste (50)" in diagnose(adoptes, "50")


def test_power_of_ten_virgule_or_conversion():
    assert "virgule et le nombre de zéros" in diagnose(GLACE, "2800")
    farine = q("Tu achètes 3 paquets de 500 g de farine. Combien de kg as-tu ?", 1.5, unit="kg")
    assert diagnose(farine, "1500") == f"Ta réponse est {fmt(1000)} fois trop grande. As-tu bien converti les g en kg ?"
    prix = q("Un cahier coûte 2,5 €. Combien coûtent 4 cahiers ?", 10, unit="€")
    assert "virgule" in diagnose(prix, "1")
    assert "100 fois trop petite" in diagnose(q("Combien de centimes dans 3 € ?", 300), "3")


def test_copied_number_minutes_and_almost():
    assert "nombre de l'énoncé" in diagnose(q("Léa a 12 billes et en gagne 8, puis en perd 5. Combien ?", 15), "12")
    assert "60 minutes" in diagnose(q("Le film dure de 14 h 20 à 15 h 50. Combien de minutes ?", 90, unit="min"), "130")
    assert "presque" in diagnose(q("Combien font 327 et 458 ?", 785), "784")
    assert "celui des dizaines : vérifie la retenue" in diagnose(q("Calcule 327 + 458.", 785, skill="posees"), "775")
    assert diagnose(q("Combien font 327 et 458 ?", 785), "12") is None
    assert diagnose(GLACE, "280") is None and diagnose(GLACE, "abc") is None


def test_author_traps_come_first_and_work_for_choices():
    sit = parse_situations([{
        "id": "t-oeufs", "skill": "proportion", "levels": [3], "vars": {"pers": [4], "cible": [8], "oeufs": [3]},
        "calc": {"total": "oeufs * cible / pers"}, "text": "{oeufs} œufs pour {pers} personnes. Pour {cible} ?",
        "answer": "total", "erreurs": [{"valeur": "oeufs * cible", "texte": "Les {oeufs} œufs sont pour {pers} personnes."}],
    }, {
        "id": "t-choix", "skill": "problemes", "levels": [3], "text": "Quelle opération ?",
        "choices": ["×", "+"], "correct": 0, "erreurs": [{"choix": 1, "texte": "On répète la même quantité."}],
    }], "cuisine", "test", THEMES)
    oeufs = instantiate(sit[0], 3, random.Random(1))
    assert diagnose(oeufs, "24") == "Les 3 œufs sont pour 4 personnes."
    choix = instantiate(sit[1], 3, random.Random(2))
    wrong = choix.choices.index("+")
    assert diagnose(choix, str(wrong)) == "On répète la même quantité."
    assert diagnose(choix, str(1 - wrong)) is None


def test_every_question_of_the_bank_and_missions_is_safe():
    """Sur toutes les questions : jamais de diagnostic pour la bonne réponse, jamais de plantage."""
    rng = random.Random(7)
    situations = BANK + [s for m in campaigns.METIERS.values() for s in m.situations.values()]
    found = 0
    for sit in situations:
        for level in sit.levels:
            question = instantiate(sit, level, rng)
            assert diagnose(question, str(question.answer)) is None, sit.id
            if not question.choices:
                for wrong in (question.answer * 10, question.answer + 1, 0):
                    if wrong != question.answer:
                        found += diagnose(question, str(wrong)) is not None
    assert found > 0


# --- écritures acceptées (read_answer) ---
from app.pedagogy.generators import check_answer, read_answer  # noqa: E402


def _q(prompt, answer, unit=None, skill="problemes"):
    return Question(skill, 2, prompt, answer, ["…"], unit=unit)


def test_fraction_answer_is_accepted_unless_it_copies_the_prompt():
    q = _q("Une pizza est coupée en 4 parts. Tom en mange 3. Quelle part de la pizza a-t-il mangée ?", 0.75)
    assert check_answer(q, "3/4") and check_answer(q, "6/8") and check_answer(q, "0,75")
    assert not check_answer(q, "3/0")
    echo = _q("Écris 3/4 en nombre décimal.", 0.75, skill="fractions")
    assert not check_answer(echo, "3/4")
    assert "énoncé" in diagnose(echo, "3/4")
    assert check_answer(echo, "0,75")


def test_duration_in_hours_for_an_answer_in_minutes():
    q = _q("La barge part à 8 h 15 et arrive à 9 h 45. Combien de minutes dure la traversée ?", 90, "min")
    for raw in ("1h30", "1 h 30", "1h30min", "1 H 30"):
        assert check_answer(q, raw), raw
    assert read_answer(q, "1h30").note == "1 h 30, c'est bien 90 min."
    assert not check_answer(q, "1h90")
    echo = _q("Le film dure 1 h 35 min. Combien de minutes dure-t-il ?", 95, "min")
    assert not check_answer(echo, "1h35")
    assert "minutes" in diagnose(echo, "1h35")
    assert check_answer(_q("Le film dure 2 h. Combien de minutes ?", 120, "min"), "120")


def test_unit_typed_with_the_answer():
    q = _q("Combien pèse le sac ?", 28, "kg")
    assert check_answer(q, "28 kg") and check_answer(q, "28kg") and check_answer(q, "28 KG")
    assert not check_answer(q, "28000 g")
    assert diagnose(q, "28000 g") == "Ta réponse est en g, mais on la demande en kg."
    assert check_answer(_q("Combien de billes ?", 12, "billes"), "12 billes")
    assert check_answer(_q("Combien de billes ?", 12, "billes"), "12 bille")
    assert check_answer(_q("Prix ?", 0.5, "€"), "0,50 €") and check_answer(_q("Prix ?", 0.5, "€"), "0.50")
    assert check_answer(_q("Combien ?", 12000), "12 000")


# --- « On le fait ensemble ? » (guide.py) ---
from app.pedagogy.guide import guide_steps  # noqa: E402


def test_guide_turns_calculation_lines_into_small_questions():
    q = Question("problemes", 3, "Tom achète 5 cahiers à 6 € l'un et un stylo à 3 €. Combien paie-t-il ?", 33,
                 ["Étape 1 – prix des cahiers : 5 × 6 = 30 €", "Étape 2 – on ajoute le stylo : 30 + 3 = 33 €",
                  "Tom paie 33 €."], unit="€")
    steps = guide_steps(q)
    assert steps[0] == {"text": "Étape 1 – prix des cahiers : 5 × 6 = ?", "answer": 30, "unit": "€",
                        "line": "Étape 1 – prix des cahiers : 5 × 6 = 30 €"}
    assert steps[1]["answer"] == 33 and steps[2] == {"text": "Tom paie 33 €."}
    assert guide_steps(Question("problemes", 1, "…", 8, ["5 + 3 = 8"])) is None  # un seul calcul
    assert guide_steps(Question("tables", 1, "7 × 8", 56, ["7 × 8 = 56", "56 = 50 + 6"])) is None
    big = guide_steps(Question("problemes", 4, "…", 12500, ["2 500 × 5 = 12 500", "12 500 − 0 = 12 500 g"]))
    assert big[0]["answer"] == 12500 and big[1]["unit"] == "g"
