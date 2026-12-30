"""Casse-têtes de la notion Logique : chacun a une seule réponse, qui se déduit de ce qui est montré."""
import random

from app.pedagogy.casse_tetes import _lines, _pyramid_solvable, casse_tete
from app.pedagogy.generators import check_answer


def test_magic_squares_are_magic_and_hide_the_answer():
    rng = random.Random(1)
    for level in range(4, 10):
        for _ in range(200):
            q = casse_tete(level, rng, "carres")
            v = q.visual
            r, c = v["ask"]
            assert v["cells"][r][c] is None  # la réponse ne part pas avec la grille
            n = len(v["cells"])
            # une ligne complète donne la somme ; une ligne passant par « ? » n'a pas d'autre case vide
            full = [ln for ln in _lines(n) if all(v["cells"][i][j] is not None for i, j in ln)]
            assert full
            total = sum(v["cells"][i][j] for i, j in full[0])
            through = [ln for ln in _lines(n) if (r, c) in ln
                       and all(v["cells"][i][j] is not None for i, j in ln if (i, j) != (r, c))]
            assert through
            assert total - sum(v["cells"][i][j] for i, j in through[0] if (i, j) != (r, c)) == q.answer
            assert check_answer(q, str(int(q.answer)))


def test_pyramids_can_be_solved_without_guessing():
    rng = random.Random(2)
    for level in range(4, 10):
        for _ in range(200):
            q = casse_tete(level, rng, "pyramides")
            v = q.visual
            r, c = v["ask"]
            assert v["rows"][r][c] is None
            solved = _pyramid_solvable(v["rows"])
            assert solved[r][c] == q.answer
            if level >= 6:
                assert r == len(v["rows"]) - 1  # il faut redescendre jusqu'à la base


def test_balances_have_positive_whole_answers():
    rng = random.Random(3)
    for level in range(4, 10):
        for _ in range(200):
            q = casse_tete(level, rng, "balances")
            assert q.answer == int(q.answer) and q.answer > 0
            assert q.prompt.count(";") >= 1 and q.visual is None
