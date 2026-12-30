"""Casse-têtes à réponse unique (notion Logique, du CM2 au niveau expert) : carrés magiques, pyramides d'additions,
balances de fruits.

Chaque casse-tête est construit à partir de sa solution, puis vérifié : la case demandée doit se déduire des cases
visibles, sans deviner (`_pyramid_solvable`, et une ligne complète du carré pour la somme magique). La grille part
avec la question (`Question.visual`, sans les cases cachées) ; l'interface la dessine.
"""
from __future__ import annotations

import random

from .generators import Question, fmt

# --------------------------------------------------------------------------- carrés magiques

LO_SHU = [[2, 7, 6], [9, 5, 1], [4, 3, 8]]
DURER = [[16, 3, 2, 13], [5, 10, 11, 8], [9, 6, 7, 12], [4, 15, 14, 1]]


def _symmetry(grid: list[list[int]], rng: random.Random) -> list[list[int]]:
    """Une des 8 symétries du carré (rotations et retournements) : toujours magique."""
    g = [row[:] for row in grid]
    for _ in range(rng.randint(0, 3)):
        g = [list(row) for row in zip(*g[::-1])]
    return [row[::-1] for row in g] if rng.random() < 0.5 else g


def _lines(n: int) -> list[list[tuple[int, int]]]:
    rows = [[(r, c) for c in range(n)] for r in range(n)]
    cols = [[(r, c) for r in range(n)] for c in range(n)]
    diags = [[(i, i) for i in range(n)], [(i, n - 1 - i) for i in range(n)]]
    return rows + cols + diags


def _line_name(line: list[tuple[int, int]], n: int) -> str:
    (r0, c0), (r1, c1) = line[0], line[1]
    if r0 == r1:
        return f"la ligne {r0 + 1}"
    if c0 == c1:
        return f"la colonne {c0 + 1}"
    return "la diagonale" if c1 > c0 else "l'autre diagonale"


def magic_square(level: int, rng: random.Random) -> Question:
    if level <= 7:
        base, n = LO_SHU, 3
        a = {4: 1, 5: rng.randint(1, 3), 6: rng.randint(2, 6), 7: rng.randint(3, 12)}[level]
        b = {4: rng.randint(0, 10), 5: rng.randint(0, 20), 6: rng.randint(0, 40), 7: rng.randint(0, 60)}[level]
        hidden_count = 1 if level <= 5 else 2
    else:
        base, n = DURER, 4
        a, b = rng.randint(1, 4 if level == 8 else 9), rng.randint(0, 30)
        hidden_count = 2 if level == 8 else 3
    grid = [[a * v + b for v in row] for row in _symmetry(base, rng)]
    total = sum(grid[0])
    lines = _lines(n)
    cells = [(r, c) for r in range(n) for c in range(n)]
    for _ in range(200):
        hidden = set(rng.sample(cells, hidden_count))
        full = [ln for ln in lines if not hidden & set(ln)]
        ask = rng.choice(sorted(hidden))
        through = [ln for ln in lines if ask in ln and not (hidden - {ask}) & set(ln)]
        if full and through:
            break
    else:  # pragma: no cover - toujours trouvé en pratique
        raise RuntimeError("carré magique introuvable")
    line = rng.choice(through)
    known = [grid[r][c] for r, c in line if (r, c) != ask]
    answer = grid[ask[0]][ask[1]]
    shown = [[None if (r, c) in hidden else grid[r][c] for c in range(n)] for r in range(n)]
    ref = full[0]
    others = " + ".join(fmt(x) for x in known)
    return Question(
        "logique", level,
        "Carré magique : chaque ligne, chaque colonne et chaque diagonale ont la même somme. Quel nombre va à la place du « ? » ?",
        answer,
        [f"La somme magique se lit sur {_line_name(ref, n)}, complète : {' + '.join(fmt(grid[r][c]) for r, c in ref)} = {fmt(total)}.",
         f"Sur {_line_name(line, n)} : {fmt(total)} − ({others}) = {fmt(answer)}."],
        ["Trouve d'abord une ligne, une colonne ou une diagonale complète : sa somme est la somme magique.",
         "Puis cherche une ligne qui contient le « ? » et aucune autre case vide."],
        visual={"kind": "grille", "cells": shown, "ask": list(ask)},
    )


# --------------------------------------------------------------------------- pyramides d'additions

def _pyramid(base: list[int]) -> list[list[int]]:
    """Les étages, du sommet à la base : chaque brique est la somme des deux briques sous elle."""
    rows = [base]
    while len(rows[0]) > 1:
        below = rows[0]
        rows.insert(0, [below[i] + below[i + 1] for i in range(len(below) - 1)])
    return rows


def _pyramid_solvable(rows: list[list[int | None]]) -> list[list[int | None]]:
    """Ce qu'on peut déduire sans deviner : une brique = somme des deux du dessous, ou haut − voisine."""
    g = [row[:] for row in rows]
    changed = True
    while changed:
        changed = False
        for r in range(len(g) - 1):
            for c in range(len(g[r])):
                top, left, right = g[r][c], g[r + 1][c], g[r + 1][c + 1]
                if top is None and left is not None and right is not None:
                    g[r][c], changed = left + right, True
                elif top is not None and left is None and right is not None:
                    g[r + 1][c], changed = top - right, True
                elif top is not None and right is None and left is not None:
                    g[r + 1][c + 1], changed = top - left, True
    return g


def pyramid(level: int, rng: random.Random) -> Question:
    size = {4: 3, 5: 3, 6: 4, 7: 4, 8: 4, 9: 5}[level]
    hi = {4: 10, 5: 25, 6: 15, 7: 30, 8: 50, 9: 20}[level]
    hidden_count = {4: 2, 5: 2, 6: 4, 7: 5, 8: 6, 9: 8}[level]
    base = [rng.randint(1, hi) for _ in range(size)]
    rows = _pyramid(base)
    cells = [(r, c) for r in range(len(rows)) for c in range(len(rows[r]))]
    # aux premiers niveaux, on cherche le sommet ; ensuite, une brique du bas (il faut redescendre)
    for _ in range(400):
        hidden = set(rng.sample(cells, hidden_count))
        targets = [(0, 0)] if level <= 5 else [cell for cell in hidden if cell[0] == len(rows) - 1]
        if level <= 5:
            hidden.add((0, 0))
        if not targets:
            continue
        ask = rng.choice(sorted(targets))
        shown = [[None if (r, c) in hidden else rows[r][c] for c in range(len(rows[r]))] for r in range(len(rows))]
        solved = _pyramid_solvable(shown)
        if all(v is not None for row in solved for v in row):
            break
    else:  # pragma: no cover
        raise RuntimeError("pyramide introuvable")
    answer = rows[ask[0]][ask[1]]
    where = "au sommet" if ask == (0, 0) else "dans la brique du bas marquée « ? »"
    return Question(
        "logique", level,
        f"Pyramide d'additions : chaque brique est la somme des deux briques posées dessous. Quel nombre va {where} ?",
        answer,
        ["On complète la pyramide brique par brique : en montant, on additionne les deux briques du dessous ; "
         "en descendant, on retire la brique voisine à celle du dessus.",
         f"Les étages complets, du haut vers le bas : {' / '.join(' '.join(fmt(v) for v in row) for row in rows)}.",
         f"Le « ? » vaut {fmt(answer)}."],
        ["Commence par une brique dont les deux briques du dessous sont connues.",
         "Pour redescendre : brique du dessous = brique du dessus − sa voisine."],
        visual={"kind": "pyramide", "rows": shown, "ask": list(ask)},
    )


# --------------------------------------------------------------------------- balances de fruits

FRUITS = ["🥥", "🍌", "🥭", "🍍", "🍋", "🍉", "🍓", "🍐"]


def balance(level: int, rng: random.Random) -> Question:
    a_s, b_s, c_s = rng.sample(FRUITS, 3)
    if level <= 5:
        hi = 10 if level == 4 else 20
        a, b = rng.randint(2, hi), rng.randint(1, hi)
        k = 2 if level == 4 else 3
        eqs = [f"{' + '.join([a_s] * k)} = {fmt(k * a)}", f"{a_s} + {b_s} = {fmt(a + b)}"]
        steps = [f"{k} × {a_s} = {fmt(k * a)}, donc {a_s} = {fmt(k * a)} ÷ {k} = {fmt(a)}.",
                 f"{a_s} + {b_s} = {fmt(a + b)}, donc {b_s} = {fmt(a + b)} − {fmt(a)} = {fmt(b)}."]
        ask, answer = b_s, b
    elif level <= 7:
        a, b = rng.randint(3, 25), rng.randint(1, 20)
        if a == b:
            a += 1
        if a < b:
            a, b = b, a
        c = rng.randint(1, 15)
        eqs = [f"{a_s} + {b_s} = {fmt(a + b)}", f"{a_s} − {b_s} = {fmt(a - b)}", f"{b_s} + {c_s} = {fmt(b + c)}"]
        steps = [f"En ajoutant les deux premières balances : 2 × {a_s} = {fmt(a + b)} + {fmt(a - b)} = {fmt(2 * a)}, donc {a_s} = {fmt(a)}.",
                 f"{b_s} = {fmt(a + b)} − {fmt(a)} = {fmt(b)}.",
                 f"{c_s} = {fmt(b + c)} − {fmt(b)} = {fmt(c)}."]
        ask, answer = c_s, c
    else:
        a, b, c = rng.randint(2, 12), rng.randint(2, 12), rng.randint(2, 15)
        eqs = [f"{a_s} × {a_s} = {fmt(a * a)}", f"{a_s} × {b_s} = {fmt(a * b)}", f"{b_s} + {c_s} + {c_s} = {fmt(b + 2 * c)}"]
        steps = [f"{a_s} × {a_s} = {fmt(a * a)}, donc {a_s} = {fmt(a)} (les fruits valent des nombres positifs).",
                 f"{a_s} × {b_s} = {fmt(a * b)}, donc {b_s} = {fmt(a * b)} ÷ {fmt(a)} = {fmt(b)}.",
                 f"{c_s} + {c_s} = {fmt(b + 2 * c)} − {fmt(b)} = {fmt(2 * c)}, donc {c_s} = {fmt(c)}."]
        ask, answer = c_s, c
    return Question(
        "logique", level,
        f"Chaque fruit vaut un nombre. {' ; '.join(eqs)}. Combien vaut {ask} ?",
        answer, steps,
        ["Commence par l'égalité où il n'y a qu'une sorte de fruit.", "Remplace ensuite ce fruit par sa valeur dans les autres."],
    )


PUZZLES = {"carres": magic_square, "pyramides": pyramid, "balances": balance}


def casse_tete(level: int, rng: random.Random, kind: str | None = None) -> Question:
    kind = kind or rng.choice(sorted(PUZZLES))
    q = PUZZLES[kind](max(4, min(9, level)), rng)
    q.level, q.topic = level, kind
    return q
