"""Casse-têtes en grille du « casse-tête du jour » : mini-sudoku 4 × 4, futoshiki 4 × 4, sudoku 6 × 6.

Les mêmes grilles pour tout le monde, chaque jour (graine = la date), pour pouvoir comparer et partager.
Chaque grille est construite depuis une solution tirée au hasard, puis réduite tant qu'elle n'a qu'UNE solution
(`count_solutions` s'arrête dès qu'il en trouve deux). La solution ne quitte jamais le serveur : l'appli vérifie
seule les règles (doublons, signes), le serveur dit si la grille complète est la bonne.
"""
from __future__ import annotations

import hashlib
import random
from dataclasses import dataclass, field
from functools import lru_cache

Grid = list[list[int]]  # 0 = case vide


@dataclass(frozen=True)
class Kind:
    key: str
    label: str
    difficulty: str
    size: int
    box: tuple[int, int] | None  # (lignes, colonnes) d'un bloc de sudoku ; None : futoshiki (pas de blocs)
    rules: str
    keep: int = 0  # chiffres laissés au minimum : une grille minimale est souvent trop dure pour son niveau


KINDS: dict[str, Kind] = {
    "sudoku4": Kind("sudoku4", "Mini-sudoku 4 × 4", "Facile", 4, (2, 2),
                    "Chaque ligne, chaque colonne et chaque carré de 2 × 2 contient les chiffres de 1 à 4, une seule fois.", keep=7),
    "futoshiki4": Kind("futoshiki4", "Futoshiki 4 × 4", "Moyen", 4, None,
                       "Chaque ligne et chaque colonne contient les chiffres de 1 à 4, une seule fois, "
                       "et les signes < et > entre deux cases doivent être respectés.", keep=2),
    "sudoku6": Kind("sudoku6", "Sudoku 6 × 6", "Difficile", 6, (2, 3),
                    "Chaque ligne, chaque colonne et chaque bloc de 2 × 3 contient les chiffres de 1 à 6, une seule fois.", keep=16),
}


@dataclass
class Puzzle:
    kind: Kind
    givens: Grid
    solution: Grid
    # futoshiki : ((r1, c1), (r2, c2)) veut dire « case 1 < case 2 », entre deux cases voisines
    less: list[tuple[tuple[int, int], tuple[int, int]]] = field(default_factory=list)

    def public(self) -> dict:
        k = self.kind
        return {"type": "grille", "kind": k.key, "label": k.label, "difficulty": k.difficulty, "size": k.size,
                "box": list(k.box) if k.box else None, "rules": k.rules, "givens": self.givens,
                "less": [[list(a), list(b)] for a, b in self.less]}

    def check(self, raw: str) -> bool:
        """La grille complète, ligne par ligne (« 1234341221434321 ») : est-ce la solution ?"""
        digits = "".join(ch for ch in str(raw) if ch.isdigit())
        return digits == "".join(str(v) for row in self.solution for v in row)


# --------------------------------------------------------------------------- règles et solveur

def _ok(kind: Kind, g: Grid, r: int, c: int, v: int, less) -> bool:
    n = kind.size
    if any(g[r][j] == v for j in range(n) if j != c) or any(g[i][c] == v for i in range(n) if i != r):
        return False
    if kind.box:
        br, bc = kind.box
        r0, c0 = r - r % br, c - c % bc
        if any(g[i][j] == v for i in range(r0, r0 + br) for j in range(c0, c0 + bc) if (i, j) != (r, c)):
            return False
    for (a, b) in less:
        va = v if a == (r, c) else g[a[0]][a[1]]
        vb = v if b == (r, c) else g[b[0]][b[1]]
        if va and vb and not va < vb:
            return False
    return True


def count_solutions(kind: Kind, givens: Grid, less=(), limit: int = 2) -> int:
    g = [row[:] for row in givens]
    n = kind.size
    empties = [(r, c) for r in range(n) for c in range(n) if not g[r][c]]
    found = 0

    def walk(i: int) -> bool:
        nonlocal found
        if i == len(empties):
            found += 1
            return found >= limit
        r, c = empties[i]
        for v in range(1, n + 1):
            if _ok(kind, g, r, c, v, less):
                g[r][c] = v
                if walk(i + 1):
                    return True
                g[r][c] = 0
        return False

    walk(0)
    return found


def _full_grid(kind: Kind, rng: random.Random) -> Grid:
    n = kind.size
    g = [[0] * n for _ in range(n)]

    def fill(i: int) -> bool:
        if i == n * n:
            return True
        r, c = divmod(i, n)
        values = list(range(1, n + 1))
        rng.shuffle(values)
        for v in values:
            if _ok(kind, g, r, c, v, ()):
                g[r][c] = v
                if fill(i + 1):
                    return True
                g[r][c] = 0
        return False

    fill(0)
    return g


def _neighbours(n: int) -> list[tuple[tuple[int, int], tuple[int, int]]]:
    pairs = [((r, c), (r, c + 1)) for r in range(n) for c in range(n - 1)]
    return pairs + [((r, c), (r + 1, c)) for r in range(n - 1) for c in range(n)]


def make(kind: Kind, rng: random.Random) -> Puzzle:
    n = kind.size
    solution = _full_grid(kind, rng)
    cells = [(r, c) for r in range(n) for c in range(n)]
    less: list = []
    if kind.box:
        givens = [row[:] for row in solution]
    else:
        # futoshiki : on part de quelques signes, on ajoute signes et chiffres jusqu'à une seule solution
        givens = [[0] * n for _ in range(n)]
        pairs = _neighbours(n)
        rng.shuffle(pairs)
        for a, b in pairs[:5]:
            less.append((a, b) if solution[a[0]][a[1]] < solution[b[0]][b[1]] else (b, a))
        extra = [p for p in pairs[5:]]
        while count_solutions(kind, givens, less) > 1:
            if extra and rng.random() < 0.6:
                a, b = extra.pop()
                less.append((a, b) if solution[a[0]][a[1]] < solution[b[0]][b[1]] else (b, a))
            else:
                r, c = rng.choice([cell for cell in cells if not givens[cell[0]][cell[1]]])
                givens[r][c] = solution[r][c]
    # on retire tout ce qui peut l'être sans perdre l'unicité (chiffres, puis signes)
    order = cells[:]
    rng.shuffle(order)
    for r, c in order:
        if sum(v > 0 for row in givens for v in row) <= kind.keep:
            break
        if givens[r][c]:
            keep = givens[r][c]
            givens[r][c] = 0
            if count_solutions(kind, givens, less) != 1:
                givens[r][c] = keep
    for sign in less[:]:
        less.remove(sign)
        if count_solutions(kind, givens, less) != 1:
            less.append(sign)
    return Puzzle(kind, givens, solution, sorted(less))


@lru_cache(maxsize=64)
def of_the_day(day: str, key: str) -> Puzzle:
    """La grille du jour pour ce type : la même pour tout le monde ce jour-là."""
    seed = int(hashlib.sha256(f"anliquiz:{day}:{key}".encode()).hexdigest()[:12], 16)
    return make(KINDS[key], random.Random(seed))
