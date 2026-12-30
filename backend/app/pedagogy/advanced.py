"""Niveaux 6 à 9 (5e, 4e, 3e, expert) des notions existantes.

Chaque générateur prend le niveau (6 à 9) et renvoie une Question exacte : les calculs passent par
Fraction ou Decimal, jamais par des flottants. `mesures` et `proportion`, qui n'ont que la banque de
situations aux niveaux 1 à 5, ont ici des calculs « nus » pour les niveaux avancés.
"""
from __future__ import annotations

import random
import re
from decimal import Decimal
from math import gcd
from fractions import Fraction
from typing import Callable

from .generators import Question, fmt

FIRST_LEVEL = 6


def _d(units: int, places: int) -> Decimal:
    return Decimal(units) / (Decimal(10) ** places)


def _places(x: Decimal) -> int:
    x = x.normalize()
    return max(0, -x.as_tuple().exponent)  # type: ignore[operator]


_SUP = str.maketrans("0123456789-", "⁰¹²³⁴⁵⁶⁷⁸⁹⁻")


def pow10(e: int) -> str:
    """10³, 10⁻² : l'exposant écrit en exposant."""
    return "10" + str(e).translate(_SUP)


def _padded(x: Decimal, places: int) -> str:
    return f"{x:.{places}f}".replace(".", ",")


def _frac_label(f: Fraction) -> str:
    return str(f.numerator) if f.denominator == 1 else f"{f.numerator}/{f.denominator}"


def _decompose(a: Decimal, b: Decimal, op: str) -> list[str]:
    """Calcul de tête : on ajoute (ou on enlève) b en deux morceaux, la partie « ronde » puis le reste."""
    big = Decimal(int(b // 100) * 100) if b >= 100 else Decimal(int(b // 10) * 10) if b >= 10 else Decimal(int(b))
    rest = b - big
    sign = 1 if op == "+" else -1
    first = a + sign * big
    steps = [f"Je décompose {fmt(b)} = {fmt(big)} + {fmt(rest)}"] if big and rest else []
    if big and rest:
        steps += [f"{fmt(a)} {op} {fmt(big)} = {fmt(first)}", f"{fmt(first)} {op} {fmt(rest)} = {fmt(first + sign * rest)}"]
    else:
        steps.append(f"{fmt(a)} {op} {fmt(b)} = {fmt(a + sign * b)}")
    return steps


# --------------------------------------------------------------------------- #
# Calcul mental + / −
# --------------------------------------------------------------------------- #
def addition(level: int, rng: random.Random) -> Question:
    op = rng.choice(["+", "−"])
    if level == 6:
        a, b = Decimal(rng.randint(1000, 9999)), Decimal(rng.randint(20, 199) * 5)
    elif level == 7:
        a, b = _d(rng.randint(500, 4999), 2), _d(rng.randint(105, 1995), rng.choice([1, 2]))
    elif level == 8:
        a, b = Decimal(rng.randint(312, 989)), Decimal(rng.randint(156, 899))
    else:
        a, b = Decimal(rng.randint(3000, 9999)), Decimal(rng.randint(1101, 2999))
    if op == "−" and b > a:
        a, b = b, a
    if op == "−" and a == b:
        b -= 1
    result = a + b if op == "+" else a - b
    return Question(
        "addition", level, f"{fmt(a)} {op} {fmt(b)}", float(result), _decompose(a, b, op),
        ["Décompose le second nombre en une partie ronde et un reste.",
         "Calcule d'abord avec la partie ronde."], decimals=_places(result),
    )


# --------------------------------------------------------------------------- #
# Tables et produits de tête
# --------------------------------------------------------------------------- #
def tables(level: int, rng: random.Random) -> Question:
    if level == 6:
        a, b = rng.choice([11, 12]), rng.randint(3, 12)
        expl = [f"{a} × {b} = 10 × {b} + {a - 10} × {b} = {10 * b} + {(a - 10) * b} = {a * b}"]
        hint = f"{a} × {b}, c'est 10 × {b} plus {a - 10} × {b}."
    elif level == 7:
        if rng.random() < 0.5:
            n = rng.randint(11, 15)
            return Question("tables", level, f"{n} × {n}", n * n,
                            [f"{n} × {n} = {n} × 10 + {n} × {n - 10} = {n * 10} + {n * (n - 10)} = {n * n}",
                             "C'est un carré, utile à connaître par cœur."], [f"Calcule {n} × 10, puis ajoute {n} × {n - 10}."])
        a, b = rng.randint(13, 49), rng.randint(3, 9)
        t, u = a // 10 * 10, a % 10
        expl = [f"{a} × {b} = {t} × {b} + {u} × {b}", f"= {t * b} + {u * b} = {a * b}"]
        hint = f"Décompose {a} en {t} + {u}."
    elif level == 8:
        if rng.random() < 0.5:
            d, q = rng.choice([12, 13, 14, 15, 16, 25]), rng.randint(6, 19)
            return Question("tables", level, f"{d * q} ÷ {d}", q,
                            [f"On cherche combien de fois {d} dans {d * q}.", f"{d} × {q} = {d * q}, donc {d * q} ÷ {d} = {q}"],
                            [f"Essaie {d} × 10 = {d * 10}, puis ajuste."])
        a, b = rng.choice([25, 15, 50, 75]), rng.choice([4, 8, 12, 16, 24, 6, 14])
        expl = [f"{a} × {b} = {a} × {b // 2} × 2" if b % 2 == 0 else f"{a} × {b}",
                f"= {a * (b // 2)} × 2 = {a * b}" if b % 2 == 0 else f"= {a * b}"]
        hint = "Coupe l'un des nombres en deux, puis double le résultat."
    else:
        a, b = rng.randint(21, 49), rng.randint(21, 39)
        t = b // 10 * 10
        expl = [f"{a} × {b} = {a} × {t} + {a} × {b - t}", f"= {a * t} + {a * (b - t)} = {a * b}"]
        hint = f"Décompose {b} en {t} + {b - t}."
    return Question("tables", level, f"{a} × {b}", a * b, expl, [hint])


# --------------------------------------------------------------------------- #
# × et ÷ par 10, 100… puis puissances de 10
# --------------------------------------------------------------------------- #
def mult10(level: int, rng: random.Random) -> Question:
    if level == 6:
        n = _d(rng.randint(12, 9999), rng.choice([0, 1, 2]))
        k = rng.choice([Decimal("0.1"), Decimal("0.01")])
        res = n * k
        div = int(1 / k)
        return Question(
            "mult10", level, f"{fmt(n)} × {fmt(k)}", float(res),
            [f"Multiplier par {fmt(k)}, c'est diviser par {div}.", f"{fmt(n)} ÷ {div} = {fmt(res)}"],
            [f"{fmt(k)}, c'est un {'dixième' if div == 10 else 'centième'}."], decimals=_places(res),
        )
    if level == 7:
        n, e = _d(rng.randint(11, 999), rng.choice([1, 2])), rng.randint(2, 5)
        res = n * Decimal(10) ** e
        return Question(
            "mult10", level, f"{fmt(n)} × {pow10(e)}", float(res),
            [f"{pow10(e)} = 1{'0' * e} : la virgule se décale de {e} rangs vers la droite.", f"{fmt(n)} × {pow10(e)} = {fmt(res)}"],
            [f"{pow10(e)}, c'est 1 suivi de {e} zéros."], decimals=_places(res),
        )
    if level == 8:
        mant, e = _d(rng.randint(11, 99), 1), rng.randint(3, 7)
        n = mant * Decimal(10) ** e
        return Question(
            "mult10", level, f"{fmt(n)} = {fmt(mant)} × 10ⁿ. Combien vaut n ?", e,
            [f"Pour passer de {fmt(mant)} à {fmt(n)}, la virgule se décale de {e} rangs vers la droite.",
             f"{fmt(n)} = {fmt(mant)} × {pow10(e)} : c'est l'écriture scientifique."],
            ["Compte de combien de rangs il faut décaler la virgule."],
        )
    mant, e = _d(rng.randint(11, 99), 1), rng.randint(2, 4)
    res = mant / Decimal(10) ** e
    return Question(
        "mult10", level, f"{fmt(mant)} × {pow10(-e)} (écris le nombre décimal)", float(res),
        [f"{pow10(-e)} = {fmt(Decimal(1) / Decimal(10) ** e)} : la virgule se décale de {e} rangs vers la gauche.",
         f"{fmt(mant)} × {pow10(-e)} = {fmt(res)}"],
        ["Un exposant négatif rend le nombre plus petit."], decimals=_places(res),
    )


# --------------------------------------------------------------------------- #
# Opérations posées
# --------------------------------------------------------------------------- #
def posees(level: int, rng: random.Random) -> Question:
    if level == 6:
        a, b = rng.randint(124, 987), rng.choice([x for x in range(13, 90) if x % 10])
        t, u = b // 10 * 10, b % 10
        return Question(
            "posees", level, f"Pose et calcule : {fmt(a)} × {b}", a * b,
            [f"{fmt(a)} × {u} = {fmt(a * u)}", f"{fmt(a)} × {t} = {fmt(a * t)}", f"{fmt(a * u)} + {fmt(a * t)} = {fmt(a * b)}"],
            [f"Calcule {fmt(a)} × {u}, puis {fmt(a)} × {t}, et additionne."],
        )
    if level == 7:
        d, q, r = rng.randint(12, 48), rng.randint(21, 199), 0
        r = rng.randint(0, d - 1)
        n = d * q + r
        return Question(
            "posees", level, f"Pose la division : quel est le quotient de {fmt(n)} par {d} ?", q,
            [f"{d} × {q} = {fmt(d * q)}", f"{fmt(n)} − {fmt(d * q)} = {r}, plus petit que {d}",
             f"Le quotient est {q} (reste {r})."],
            [f"Cherche d'abord combien de fois {d} dans les premiers chiffres de {fmt(n)}."],
        )
    if level == 8:
        a, b = _d(rng.randint(101, 999), 1), _d(rng.randint(12, 99), 1)
        res = a * b
        ai, bi = int(a * 10), int(b * 10)
        return Question(
            "posees", level, f"Pose et calcule : {fmt(a)} × {fmt(b)}", float(res),
            [f"Sans les virgules : {ai} × {bi} = {fmt(ai * bi)}",
             "Un chiffre après la virgule dans chaque facteur : 2 chiffres après la virgule dans le résultat.",
             f"{fmt(a)} × {fmt(b)} = {fmt(res)}"],
            ["Multiplie sans les virgules, puis compte les chiffres après la virgule."], decimals=_places(res),
        )
    b = _d(rng.randint(12, 95), 1)
    q = _d(rng.randint(11, 99), 1)
    a = b * q
    return Question(
        "posees", level, f"Pose et calcule : {fmt(a)} ÷ {fmt(b)}", float(q),
        [f"On multiplie les deux nombres par 10 pour diviser par un entier : {fmt(a * 10)} ÷ {fmt(b * 10)}",
         f"{fmt(b * 10)} × {fmt(q)} = {fmt(a * 10)}", f"{fmt(a)} ÷ {fmt(b)} = {fmt(q)}"],
        ["Rends le diviseur entier en multipliant les deux nombres par 10."], decimals=_places(q),
    )


# --------------------------------------------------------------------------- #
# Nombres décimaux
# --------------------------------------------------------------------------- #
def decimaux(level: int, rng: random.Random) -> Question:
    if level == 6:
        x = _d(rng.randint(100000, 999999), 5)
        res = x.quantize(Decimal("0.01"), rounding="ROUND_HALF_UP")
        return Question(
            "decimaux", level, f"Arrondis {fmt(x)} au centième.", float(res),
            [f"Le chiffre des millièmes est {int(x * 1000) % 10}.",
             "S'il vaut 5 ou plus, on arrondit au-dessus ; sinon, on garde le centième.", f"{fmt(x)} ≈ {fmt(res)}"],
            ["Regarde le chiffre juste après les centièmes."], decimals=2,
        )
    if level == 7:
        a, b = _d(rng.randint(2, 9), 1), _d(rng.randint(2, 9), rng.choice([1, 2]))
        res = a * b
        return Question(
            "decimaux", level, f"{fmt(a)} × {fmt(b)}", float(res),
            [f"Sans les virgules : {int(a * 10)} × {int(b * 10 ** _places(b))} = {int(a * 10) * int(b * 10 ** _places(b))}",
             f"{1 + _places(b)} chiffres après la virgule : {_padded(res, 1 + _places(b))}"
             + ("" if _places(res) == 1 + _places(b) else f", soit {fmt(res)}")],
            ["Multiplier par un nombre plus petit que 1 rend le résultat plus petit."], decimals=_places(res),
        )
    if level == 8:
        d, q = _d(rng.randint(2, 9), 1), Decimal(rng.randint(2, 12))
        a = d * q
        return Question(
            "decimaux", level, f"{fmt(a)} ÷ {fmt(d)}", float(q),
            [f"On multiplie les deux nombres par 10 : {fmt(a * 10)} ÷ {fmt(d * 10)}", f"{fmt(d * 10)} × {fmt(q)} = {fmt(a * 10)}"],
            ["Diviser par un nombre plus petit que 1 rend le résultat plus grand."],
        )
    a, b, c = _d(rng.randint(5, 95), 1), _d(rng.randint(5, 45), 1), Decimal(rng.randint(2, 9))
    res = a + b * c
    return Question(
        "decimaux", level, f"{fmt(a)} + {fmt(b)} × {fmt(c)}", float(res),
        ["La multiplication passe avant l'addition.", f"{fmt(b)} × {fmt(c)} = {fmt(b * c)}", f"{fmt(a)} + {fmt(b * c)} = {fmt(res)}"],
        ["Quelle opération faut-il faire en premier ?"], decimals=_places(res),
    )


# --------------------------------------------------------------------------- #
# Fractions (réponse écrite « a/b » ou en décimal)
# --------------------------------------------------------------------------- #
def _fraction_question(level: int, prompt: str, res: Fraction, expl: list[str], hints: list[str]) -> Question:
    return Question("fractions", level, prompt, float(res), expl + [f"Réponse : {_frac_label(res)}"], hints,
                    answer_label=_frac_label(res))


def fractions(level: int, rng: random.Random) -> Question:
    """Tire jusqu'à une question sans fraction égale à 1 et dont le résultat n'est pas déjà dans l'énoncé
    (sinon recopier une fraction de l'énoncé serait refusé : voir read_answer)."""
    for _ in range(50):
        q = _fractions(level, rng)
        given = [Fraction(int(a), int(b)) for a, b in re.findall(r"(\d+)/(\d+)", q.prompt)]
        if all(f != 1 for f in given) and Fraction(q.answer_label or "0") not in given:
            return q
    return q


def _fractions(level: int, rng: random.Random) -> Question:
    hint_write = "Tu peux écrire ta réponse sous la forme a/b."
    if level == 6:
        n = rng.randint(5, 12)
        a, b = rng.randint(1, n - 2), 0
        b = rng.randint(1, n - 1 - a)
        res = Fraction(a + b, n)
        return _fraction_question(level, f"{a}/{n} + {b}/{n}", res,
                                  ["Même dénominateur : on additionne les numérateurs.", f"{a}/{n} + {b}/{n} = {a + b}/{n}"],
                                  ["Le dénominateur ne change pas.", hint_write])
    if level == 7:
        b, d = rng.choice([(2, 3), (3, 4), (2, 5), (4, 6), (3, 5), (4, 5), (2, 7), (6, 4)])
        a, c = rng.randint(1, b - 1) if b > 1 else 1, rng.randint(1, d - 1)
        res = Fraction(a, b) + Fraction(c, d)
        m = b * d // gcd(b, d)
        return _fraction_question(level, f"{a}/{b} + {c}/{d}", res,
                                  [f"On met au même dénominateur {m} : {a * m // b}/{m} + {c * m // d}/{m}",
                                   f"= {a * m // b + c * m // d}/{m}"],
                                  ["Cherche un dénominateur commun.", hint_write])
    if level == 8:
        a, b, c, d = rng.randint(1, 5), rng.randint(2, 9), rng.randint(1, 7), rng.randint(2, 9)
        res = Fraction(a, b) * Fraction(c, d)
        return _fraction_question(level, f"{a}/{b} × {c}/{d}", res,
                                  ["On multiplie les numérateurs entre eux et les dénominateurs entre eux.",
                                   f"{a}/{b} × {c}/{d} = {a * c}/{b * d}"],
                                  ["Numérateur × numérateur, dénominateur × dénominateur.", hint_write])
    a, b, c, d = rng.randint(1, 7), rng.randint(2, 9), rng.randint(1, 7), rng.randint(2, 9)
    res = Fraction(a, b) / Fraction(c, d)
    return _fraction_question(level, f"{a}/{b} ÷ {c}/{d}", res,
                              [f"Diviser par {c}/{d}, c'est multiplier par son inverse {d}/{c}.",
                               f"{a}/{b} × {d}/{c} = {a * d}/{b * c}"],
                              ["Diviser par une fraction, c'est multiplier par son inverse.", hint_write])


# --------------------------------------------------------------------------- #
# Problèmes
# --------------------------------------------------------------------------- #
def problemes(level: int, rng: random.Random) -> Question:
    if level == 6:
        price, pct = rng.randint(4, 30) * 10, rng.choice([10, 20, 25, 30, 40, 50])
        paid = Fraction(price * (100 - pct), 100)
        return Question(
            "problemes", level, f"Un article coûte {price} €. Il est soldé à −{pct} %. Combien le paie-t-on ?",
            float(paid), [f"La remise : {pct} % de {price} = {fmt(Fraction(price * pct, 100))} €",
                          f"{price} − {fmt(Fraction(price * pct, 100))} = {fmt(paid)} €"],
            [f"Calcule d'abord {pct} % de {price}."], unit="€", decimals=2 if paid.denominator > 1 else 0,
        )
    if level == 7:
        speed, mins = rng.choice([60, 72, 80, 90, 100, 110, 120]), rng.choice([30, 45, 75, 90, 105, 150])
        dist = Fraction(speed * mins, 60)
        while dist.denominator != 1:
            mins = rng.choice([30, 90, 150])
            dist = Fraction(speed * mins, 60)
        h, m = divmod(mins, 60)
        dur = f"{h} h {m:02d}" if h else f"{m} min"
        return Question(
            "problemes", level, f"Une voiture parcourt {fmt(dist)} km en {dur}. Quelle est sa vitesse moyenne en km/h ?",
            speed, [f"{dur} = {fmt(Fraction(mins, 60))} h", f"{fmt(dist)} ÷ {fmt(Fraction(mins, 60))} = {speed} km/h"],
            ["Vitesse = distance ÷ durée, avec la durée en heures."], unit="km/h",
        )
    if level == 8:
        capital, rate, years = rng.randint(5, 40) * 100, rng.choice([2, 3, 4, 5]), rng.randint(2, 5)
        interest = capital * rate * years // 100
        return Question(
            "problemes", level,
            f"On place {fmt(capital)} € à {rate} % d'intérêts simples par an. Combien d'intérêts gagne-t-on en {years} ans ?",
            interest, [f"Par an : {rate} % de {fmt(capital)} = {fmt(capital * rate // 100)} €",
                       f"En {years} ans : {fmt(capital * rate // 100)} × {years} = {fmt(interest)} €"],
            ["Calcule les intérêts d'une année, puis multiplie."], unit="€",
        )
    x, k, c = rng.randint(4, 25), rng.randint(2, 5), rng.randint(3, 30)
    return Question(
        "problemes", level, f"Je pense à un nombre. Je le multiplie par {k}, puis j'ajoute {c}. J'obtiens {k * x + c}. Quel est ce nombre ?",
        x, [f"On remonte les calculs : {k * x + c} − {c} = {k * x}", f"{k * x} ÷ {k} = {x}",
            f"Vérification : {x} × {k} + {c} = {k * x + c}"],
        ["Fais les opérations inverses, dans l'ordre inverse."],
    )


# --------------------------------------------------------------------------- #
# Mesures (conversions avancées)
# --------------------------------------------------------------------------- #
def mesures(level: int, rng: random.Random) -> Question:
    if level == 6:
        x = _d(rng.randint(11, 999), rng.choice([1, 2]))
        res = x * 100
        return Question("mesures", level, f"{fmt(x)} m² = ? dm²", float(res),
                        ["1 m² = 100 dm² (10 dm × 10 dm).", f"{fmt(x)} × 100 = {fmt(res)} dm²"],
                        ["Pour les aires, on change de rang de 2 en 2."], unit="dm²", decimals=_places(res))
    if level == 7:
        x = _d(rng.randint(11, 999), rng.choice([1, 2]))
        res = x * 1000
        return Question("mesures", level, f"{fmt(x)} L = ? cm³", float(res),
                        ["1 L = 1 dm³ = 1 000 cm³.", f"{fmt(x)} × 1 000 = {fmt(res)} cm³"],
                        ["Un litre, c'est un cube de 10 cm de côté."], unit="cm³", decimals=_places(res))
    if level == 8:
        ms = rng.randint(2, 45)
        kmh = Fraction(ms * 36, 10)
        return Question("mesures", level, f"{fmt(kmh)} km/h = ? m/s", ms,
                        ["1 km/h = 1 000 m en 3 600 s, soit 1/3,6 m/s.", f"{fmt(kmh)} ÷ 3,6 = {ms} m/s"],
                        ["Pour passer des km/h aux m/s, on divise par 3,6."], unit="m/s")
    quarters = rng.randint(5, 39)
    hours = Fraction(quarters, 4)
    return Question("mesures", level, f"{fmt(hours)} h = ? min", int(hours * 60),
                    ["1 h = 60 min.", f"{fmt(hours)} × 60 = {int(hours * 60)} min"],
                    ["Attention : 0,5 h n'est pas 50 min."], unit="min")


# --------------------------------------------------------------------------- #
# Proportionnalité
# --------------------------------------------------------------------------- #
def proportion(level: int, rng: random.Random) -> Question:
    if level == 6:
        pct, n = rng.choice([5, 15, 35, 45, 12, 8]), rng.randint(2, 40) * 20
        res = Fraction(pct * n, 100)
        return Question("proportion", level, f"Combien font {pct} % de {fmt(n)} ?", float(res),
                        [f"{pct} % de {fmt(n)} = {pct} × {fmt(n)} ÷ 100", f"= {fmt(res)}"],
                        ["Calcule d'abord 1 % (on divise par 100)."], decimals=2 if res.denominator > 1 else 0)
    if level == 7:
        scale, cm = rng.choice([10000, 20000, 25000, 50000, 100000]), rng.randint(2, 18)
        km = Fraction(cm * scale, 100000)
        return Question("proportion", level,
                        f"Sur une carte à l'échelle 1/{fmt(scale)}, deux villages sont à {cm} cm. Quelle est la distance réelle en km ?",
                        float(km), [f"1 cm sur la carte = {fmt(scale)} cm en vrai.",
                                    f"{cm} × {fmt(scale)} = {fmt(cm * scale)} cm = {fmt(km)} km"],
                        ["1 km = 100 000 cm."], unit="km", decimals=2 if km.denominator > 1 else 0)
    if level == 8:
        old = rng.choice([20, 40, 50, 80, 120, 200, 250])
        pct = rng.choice([-50, -25, -20, -10, 10, 15, 20, 25, 50, 75])
        new = Fraction(old * (100 + pct), 100)
        word = "augmenté" if pct > 0 else "baissé"
        return Question("proportion", level,
                        f"Un prix passe de {old} € à {fmt(new)} €. De quel pourcentage a-t-il {word} ?", abs(pct),
                        [f"Variation : {fmt(abs(new - old))} €", f"{fmt(abs(new - old))} ÷ {old} = {fmt(Fraction(abs(pct), 100))}",
                         f"soit {abs(pct)} %"], ["Divise la variation par le prix de départ."], unit="%")
    a, days = rng.choice([4, 6, 8, 10, 12]), rng.choice([6, 9, 10, 12, 15])
    total = a * days
    b = rng.choice([x for x in (2, 3, 4, 5, 6, 8, 9, 10, 12, 15, 20) if total % x == 0 and x != a])
    return Question("proportion", level,
                    f"{a} personnes font un travail en {days} jours. Combien de jours faut-il à {b} personnes, au même rythme ?",
                    total // b, [f"Le travail représente {a} × {days} = {total} journées de travail.",
                                 f"{total} ÷ {b} = {total // b} jours"],
                    ["Plus on est nombreux, moins il faut de jours : ce n'est pas proportionnel."], unit="jours")


ADVANCED: dict[str, Callable[[int, random.Random], Question]] = {
    "addition": addition, "tables": tables, "mult10": mult10, "posees": posees, "decimaux": decimaux,
    "fractions": fractions, "problemes": problemes, "mesures": mesures, "proportion": proportion,
}
