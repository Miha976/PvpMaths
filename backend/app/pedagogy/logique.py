"""Énigmes et logique, du CM2 (niveau 4) à l'expert (9) : suites, raisonnement, dénombrement.

Chaque énigme a une réponse entière, vérifiée par le calcul (jamais écrite à la main).
"""
from __future__ import annotations

import random

from .generators import NAMES, Question, _elle_il, fmt


def _name(rng: random.Random) -> str:
    return rng.choice(NAMES)


def _sequence(level: int, rng: random.Random) -> Question:
    if level == 4:
        start, step = rng.randint(1, 30), rng.choice([3, 4, 5, 6, 7, 9, 11, 12, 15, 25])
        terms = [start + i * step for i in range(5)]
        rule = f"On ajoute {step} à chaque fois."
    elif level == 5:
        kind = rng.choice(["mult", "carres", "moins"])
        if kind == "mult":
            start, k = rng.randint(1, 5), rng.choice([2, 3])
            terms = [start * k ** i for i in range(5)]
            rule = f"On multiplie par {k} à chaque fois."
        elif kind == "carres":
            off = rng.randint(1, 6)
            terms = [(off + i) ** 2 for i in range(5)]
            rule = f"Ce sont les carrés : {off}², {off + 1}², {off + 2}²…"
        else:
            start, step = rng.randint(80, 200), rng.choice([6, 7, 8, 9, 12, 15])
            terms = [start - i * step for i in range(5)]
            rule = f"On enlève {step} à chaque fois."
    else:
        kind = rng.choice(["fibo", "ecarts", "alterne"])
        if kind == "fibo":
            a, b = rng.randint(1, 5), rng.randint(1, 6)
            terms = [a, b]
            while len(terms) < 7:
                terms.append(terms[-1] + terms[-2])
            rule = "Chaque nombre est la somme des deux précédents."
        elif kind == "ecarts":
            start, gap, inc = rng.randint(1, 10), rng.randint(1, 4), rng.randint(1, 3)
            terms = [start]
            for i in range(5):
                terms.append(terms[-1] + gap + i * inc)
            rule = f"Les écarts augmentent de {inc} à chaque fois : +{gap}, +{gap + inc}, +{gap + 2 * inc}…"
        else:
            start, add, k = rng.randint(1, 6), rng.randint(1, 5), 2
            terms = [start]
            for i in range(5):
                terms.append(terms[-1] * k if i % 2 else terms[-1] + add)
            rule = f"On ajoute {add}, puis on multiplie par {k}, et on recommence."
    shown, answer = terms[:-1], terms[-1]
    return Question(
        "logique", level, f"Quel nombre vient ensuite ? {', '.join(fmt(t) for t in shown)}, ?", answer,
        [rule, f"Le nombre suivant est {fmt(answer)}."],
        ["Regarde comment on passe d'un nombre au suivant.", "Calcule les écarts entre les nombres."],
    )


def _riddle(level: int, rng: random.Random) -> Question:
    n = _name(rng)
    if level == 6:
        # dans `later` ans, l'âge sera le double de celui d'il y a `before` ans : x + later = 2(x − before), donc x = later + 2 × before
        later, before = rng.randint(2, 10), rng.randint(1, 15)
        age = later + 2 * before
        pron = _elle_il(n).lower()
        return Question(
            "logique", level,
            f"Dans {later} ans, {n} aura le double de l'âge qu'{pron} avait il y a {before} ans. Quel âge a {n} ?",
            age,
            [f"Si {n} a x ans : x + {later} = 2 × (x − {before})", f"x + {later} = 2x − {2 * before}, donc x = {later + 2 * before}",
             f"Vérification : dans {later} ans, {age + later} ; il y a {before} ans, {age - before}, et {age - before} × 2 = {age + later}."],
            ["Essaie des âges, ou écris une équation avec x."],
        )
    if level == 7:
        if rng.random() < 0.5:
            heads, sheep = rng.randint(12, 40), 0
            sheep = rng.randint(2, heads - 2)
            legs = 2 * (heads - sheep) + 4 * sheep
            return Question(
                "logique", level,
                f"Dans une ferme, il y a des poules et des moutons : {heads} têtes et {legs} pattes. Combien de moutons ?",
                sheep,
                [f"Si tous étaient des poules : {heads} × 2 = {2 * heads} pattes.",
                 f"Il y a {legs - 2 * heads} pattes de plus : chaque mouton en ajoute 2.",
                 f"{legs - 2 * heads} ÷ 2 = {sheep} moutons."],
                ["Imagine d'abord que tous les animaux sont des poules."],
            )
        people = rng.randint(4, 20)
        return Question(
            "logique", level, f"{people} personnes se serrent toutes la main, une fois chacune. Combien de poignées de main ?",
            people * (people - 1) // 2,
            [f"Chacun serre {people - 1} mains : {people} × {people - 1} = {people * (people - 1)}",
             f"Chaque poignée est comptée deux fois : {people * (people - 1)} ÷ 2 = {people * (people - 1) // 2}"],
            ["Commence avec 3 ou 4 personnes et compte."],
        )
    if level == 8:
        kind = rng.choice(["consecutifs", "multiples", "tournoi"])
        if kind == "consecutifs":
            a = rng.randint(6, 30)
            return Question(
                "logique", level, f"Le produit de deux nombres entiers consécutifs est {a * (a + 1)}. Quel est le plus petit ?", a,
                [f"Le nombre cherché est proche de la racine carrée de {a * (a + 1)}.", f"{a} × {a + 1} = {a * (a + 1)}"],
                ["Cherche un nombre dont le carré est un peu plus petit."],
            )
        if kind == "multiples":
            k, lo = rng.choice([3, 4, 6, 7, 9, 11, 12, 13]), rng.randint(1, 50)
            hi = lo + rng.randint(40, 200)
            count = hi // k - (lo - 1) // k
            return Question(
                "logique", level, f"Combien y a-t-il de multiples de {k} entre {lo} et {hi} (compris) ?", count,
                [f"Jusqu'à {hi} : {hi} ÷ {k} → {hi // k} multiples.", f"Jusqu'à {lo - 1} : {lo - 1} ÷ {k} → {(lo - 1) // k} multiples.",
                 f"{hi // k} − {(lo - 1) // k} = {count}"],
                [f"Compte les multiples de {k} jusqu'à {hi}, puis enlève ceux qui sont avant {lo}."],
            )
        teams = rng.randint(4, 16)
        return Question(
            "logique", level, f"Dans un championnat de {teams} équipes, chaque équipe joue une fois contre chacune des autres. "
            "Combien de matchs en tout ?", teams * (teams - 1) // 2,
            [f"Chaque équipe joue {teams - 1} matchs : {teams} × {teams - 1} = {teams * (teams - 1)}",
             f"Un match fait jouer deux équipes : {teams * (teams - 1)} ÷ 2 = {teams * (teams - 1) // 2}"],
            ["C'est le même problème que les poignées de main."],
        )
    kind = rng.choice(["carres", "diviseurs", "horloge", "suite"])
    if kind == "carres":
        side = rng.randint(3, 8)
        total = sum(k * k for k in range(1, side + 1))
        return Question(
            "logique", level, f"Combien y a-t-il de carrés de toutes tailles dans une grille de {side} × {side} cases ?", total,
            [f"Carrés de 1 case : {side}², de 2 cases de côté : {side - 1}², … de {side} cases : 1².",
             f"{' + '.join(f'{k}²' for k in range(side, 0, -1))} = {total}"],
            ["Compte séparément les carrés de chaque taille."],
        )
    if kind == "diviseurs":
        n = rng.choice([12, 18, 24, 30, 36, 48, 60, 72, 84, 90, 96, 100, 120, 144, 180, 360])
        divs = [d for d in range(1, n + 1) if n % d == 0]
        return Question(
            "logique", level, f"Combien {n} a-t-il de diviseurs (1 et {n} compris) ?", len(divs),
            [f"Les diviseurs vont par paires : {', '.join(f'{d} × {n // d}' for d in divs if d * d <= n)}",
             f"Ils sont {len(divs)} : {', '.join(map(str, divs))}"],
            ["Cherche les paires de nombres dont le produit fait " f"{n}."],
        )
    if kind == "horloge":
        h, m = rng.randint(1, 11), rng.choice([0, 30])
        angle = abs(60 * h - 11 * m) // 2  # angle = |30h − 5,5m|
        angle = min(angle, 360 - angle)
        time = f"{h} h {m:02d}" if m else f"{h} h"
        return Question(
            "logique", level, f"Quel angle (en degrés, le plus petit) forment les aiguilles d'une horloge à {time} ?", angle,
            [f"La petite aiguille : {h} × 30° + {m} × 0,5° = {fmt(30 * h + m / 2)}° depuis midi.",
             f"La grande aiguille : {m} × 6° = {6 * m}°.", f"L'écart est de {angle}°."],
            ["En 1 heure, la petite aiguille tourne de 30° ; en 1 minute, la grande tourne de 6°."], unit="°",
        )
    u0, k, c, steps = rng.randint(1, 5), rng.choice([2, 3]), rng.randint(1, 4), rng.randint(3, 5)
    u = u0
    seq = [u0]
    for _ in range(steps):
        u = k * u + c
        seq.append(u)
    return Question(
        "logique", level, f"On part de {u0}. À chaque étape, on multiplie par {k} puis on ajoute {c}. "
        f"Quel nombre obtient-on après {steps} étapes ?", u,
        [" → ".join(fmt(x) for x in seq)],
        ["Fais les étapes une par une."],
    )


def logique(level: int, rng: random.Random) -> Question:
    from .casse_tetes import casse_tete
    roll = rng.random()
    if roll < (0.5 if level <= 5 else 0.35):  # carrés magiques, pyramides, balances (casse_tetes.py)
        return casse_tete(level, rng)
    if level <= 5 or roll < 0.6:
        q = _sequence(min(level, 6), rng)  # au-delà de la 5e : les suites les plus riches, au niveau demandé
        q.level = level
        q.topic = "suites"
        return q
    q = _riddle(level, rng)
    q.topic = "enigmes"
    return q
