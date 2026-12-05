"""Schémas en barres déduits de la formule de la réponse (ou des nombres de l'énoncé)."""
import random

from app.pedagogy import campaigns
from app.pedagogy.bank import BANK, instantiate
from app.pedagogy.schema import from_formula, from_prompt, public_schema


def f(expr, calc, env, answer, prompt):
    return from_formula(expr, calc, env, answer, prompt)


def test_parts_of_a_whole():
    assert f("a + b", {}, {"a": 16, "b": 30}, 46, "16 bols bleus et 30 bols rouges") == \
        {"kind": "parties", "parts": [16, 30], "total": 46, "ask": "total"}
    assert f("t - a", {}, {"t": 64, "a": 12}, 52, "64 affiches, tu en colles 12")["ask"] == "parts.1"


def test_equal_groups_count_comes_from_the_words():
    def groups(expr, env, answer, prompt):
        s = f(expr, {}, env, answer, prompt)
        return s["n"], s["each"]
    assert groups("a * b", {"a": 7, "b": 5}, 35, "Tu observes 7 constellations. Chacune compte 5 étoiles.") == (7, 5)
    assert groups("a * b", {"a": 22, "b": 11}, 242, "Une boîte contient 22 crayons. Combien dans 11 boîtes ?") == (11, 22)
    assert groups("a * b", {"a": 9, "b": 3}, 27, "9 randonneurs mangent chacun 3 tartines.") == (9, 3)
    assert groups("g * k", {"g": 500, "k": 10}, 5000, "Pour 4 personnes, 500 g. Pour 40 personnes ?") == (10, 500)
    assert f("a * b", {}, {"a": 21, "b": 9}, 189, "Un rectangle de 21 m sur 9 m. Quelle est son aire ?") is None
    assert f("m * 100", {}, {"m": 1}, 100, "1 m, combien de centimètres ?") is None


def test_sharing_or_grouping():
    assert f("a / b", {}, {"a": 128, "b": 8}, 16, "On partage 128 mangues dans 8 paniers.")["ask"] == "each"
    fois = f("a / b", {}, {"a": 100, "b": 25}, 4, "Le guépard court à 100 km/h, l'humain à 25 km/h. Combien de fois plus vite ?")
    assert (fois["n"], fois["each"], fois["ask"]) == (4, 25, "n")


def test_fraction_of_a_quantity_only_when_written():
    s = f("n * a / b", {}, {"n": 84, "a": 2, "b": 3}, 56, "84 visiteurs. Les 2/3 sont des enfants.")
    assert (s["kind"], s["num"], s["den"], s["ask"]) == ("fraction", 2, 3, "part")
    reste = f("n - n * a / b", {}, {"n": 120, "a": 3, "b": 4}, 30, "120 km. Les 3/4 sont faits. Combien reste-t-il ?")
    assert (reste["ask"], reste["part"]) == ("rest", 90)
    assert f("c * d / 100", {}, {"c": 5, "d": 250}, 12.5, "5 litres pour 100 km. Trajet de 250 km ?") is None


def test_public_schema_hides_what_is_asked():
    s = f("n * a / b", {}, {"n": 84, "a": 2, "b": 3}, 56, "Les 2/3 de 84.")
    assert public_schema(s)["part"] is None and public_schema(s)["rest"] is None and s["part"] == 56
    p = from_prompt("Ibrahim avait 79 bonbons. Il en donne 48.", 31)
    assert public_schema(p)["parts"] == [48, None] and p["parts"] == [48, 31]


def test_every_schema_adds_up():
    rng = random.Random(3)
    situations = BANK + [s for m in campaigns.METIERS.values() for s in m.situations.values()]
    count = 0
    for sit in situations:
        for level in sit.levels:
            q = instantiate(sit, level, rng)
            s = q.schema
            if not s:
                continue
            count += 1
            if s["kind"] == "parties":
                assert abs(sum(s["parts"]) - s["total"]) < 1e-6, sit.id
            elif s["kind"] == "groupes":
                assert abs(s["n"] * s["each"] - s["total"]) < 1e-6, sit.id
            else:
                assert abs(s["total"] * s["num"] / s["den"] - s["part"]) < 1e-6, sit.id
            assert "schema" in q.public() and q.public()["schema"] != s
    assert count > 300
