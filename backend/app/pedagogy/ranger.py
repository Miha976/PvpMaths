"""« Remettre dans l'ordre » pour les maths : ranger des nombres décimaux, des fractions, des nombres relatifs.

Les nombres sont choisis pour piéger les idées fausses classiques (0,5 et 0,45 : « le plus long est le plus grand » ;
−7 et −2 : « 7 est plus grand que 2 ») et sont tous différents en valeur.
"""
from __future__ import annotations

import math
import random
from fractions import Fraction

from .generators import Question, fmt, order_question

SHARE = 0.15  # part des questions de ces notions posées sous la forme « range… »
LEVELS = {"decimaux": range(3, 10), "fractions": range(6, 10), "relatifs": range(6, 10)}


def _direction(rng: random.Random) -> tuple[bool, str]:
    up = rng.random() < 0.6
    return up, "du plus petit au plus grand" if up else "du plus grand au plus petit"


def _decimals(level: int, rng: random.Random) -> list[float]:
    """Des nombres proches qui se ressemblent : même partie entière, chiffres permutés, longueurs différentes."""
    whole = rng.randint(0, 9 if level >= 5 else 3)
    a, b = rng.sample(range(1, 10), 2)
    c = rng.randint(1, 9)
    pool = {whole + a / 10, whole + b / 10, whole + (10 * a + b) / 100, whole + (10 * b + a) / 100,
            whole + a / 100 + b / 1000 if level >= 6 else whole + (10 * a + c) / 100,
            whole + (100 * a + b) / 1000 if level >= 6 else whole + c / 10}
    values = sorted({round(v, 3) for v in pool})
    return rng.sample(values, min(len(values), 4 if level <= 6 else 5))


def decimaux(level: int, rng: random.Random) -> Question:
    for _ in range(50):
        values = _decimals(level, rng)
        if len(values) >= 4:
            break
    up, how = _direction(rng)
    ordered = sorted(values, reverse=not up)
    labels = [fmt(v) for v in ordered]
    return order_question(
        "decimaux", level, f"Range ces nombres {how} : touche-les dans l'ordre.", labels, rng,
        [f"On compare chiffre par chiffre, en commençant par la partie entière, puis les dixièmes, les centièmes…",
         f"Rangés {how} : {' ; '.join(labels)}."],
        ["Écris-les avec le même nombre de chiffres après la virgule : 0,5 devient 0,500.",
         "Un nombre plus long n'est pas forcément plus grand."],
    )


NICE = [Fraction(n, d) for d in (2, 3, 4, 5, 6, 8, 10, 12) for n in range(1, 2 * d) if Fraction(n, d).denominator == d]


def fractions(level: int, rng: random.Random) -> Question:
    pool = [f for f in NICE if f < (1 if level <= 7 else 2)]
    values: list[Fraction] = []
    while len(values) < 4:
        f = rng.choice(pool)
        if all(f != v for v in values):
            values.append(f)
    up, how = _direction(rng)
    ordered = sorted(values, reverse=not up)
    labels = [f"{f.numerator}/{f.denominator}" for f in ordered]
    common = 1
    for f in values:
        common = common * f.denominator // math.gcd(common, f.denominator)
    same = [f"{f.numerator * common // f.denominator}/{common}" for f in ordered]
    return order_question(
        "fractions", level, f"Range ces fractions {how} : touche-les dans l'ordre.", labels, rng,
        [f"Avec le même dénominateur {common} : {' ; '.join(same)}.", f"Rangées {how} : {' ; '.join(labels)}."],
        ["Mets-les au même dénominateur pour les comparer.", "Ou compare-les à 1/2 et à 1."],
    )


def relatifs(level: int, rng: random.Random) -> Question:
    span = {6: 10, 7: 20, 8: 30, 9: 50}[level]
    values: set[float] = set()
    while len(values) < 5:
        v = rng.randint(-span, span)
        if level >= 8 and rng.random() < 0.4:
            v = v + rng.choice([0.5, 0.25]) * (1 if v >= 0 else -1)
        values.add(v)
    nums = list(values)
    if all(v >= 0 for v in nums):  # au moins deux négatifs : c'est tout l'intérêt
        nums[0], nums[1] = -abs(nums[0]) - 1, -abs(nums[1]) - 2
    nums = sorted(set(nums))
    up, how = _direction(rng)
    ordered = sorted(nums, reverse=not up)
    labels = [fmt(v).replace("-", "−") for v in ordered]
    return order_question(
        "relatifs", level, f"Range ces nombres {how} : touche-les dans l'ordre.", labels, rng,
        ["Les négatifs sont plus petits que les positifs ; entre deux négatifs, le plus loin de zéro est le plus petit.",
         f"Rangés {how} : {' ; '.join(labels)}."],
        ["Place-les sur une droite graduée : plus on va à gauche, plus c'est petit.", "−7 est plus petit que −2."],
    )


GENERATORS = {"decimaux": decimaux, "fractions": fractions, "relatifs": relatifs}


def maybe(skill: str, level: int, rng: random.Random) -> Question | None:
    """Une question « range… » pour cette notion, de temps en temps (sinon None)."""
    if skill in GENERATORS and level in LEVELS[skill] and rng.random() < SHARE:
        return GENERATORS[skill](level, rng)
    return None
