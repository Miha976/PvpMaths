"""Épaves : les questions du cahier d'erreurs, coulées dans l'archipel.

Chaque erreur à revoir devient une épave à un endroit fixe de la carte, dans des eaux que l'enfant
a déjà explorées (sinon il ne la verrait pas), loin des îles et des autres épaves. On la renfloue
en répondant juste à la question : l'erreur est corrigée et l'épave livre un trésor (XP et pièces d'or).
"""
from __future__ import annotations

import math
import random

from .campaigns import BROUILLARD, METIERS, MONDE

ISLAND_RADIUS = 150          # comme `ISLAND_RADIUS` côté client (game/world.ts)
CLEAR_OF_ISLANDS = ISLAND_RADIUS * 1.75
CLEAR_OF_WRECKS = 160
MARGIN = 90
MAX_WRECKS = 12              # au-delà, les plus anciennes d'abord : la carte reste lisible
WRECK_GOLD = 5
WRECK_XP = 10

COLS = -(-MONDE[0] // BROUILLARD)
ROWS = -(-MONDE[1] // BROUILLARD)


def explored_cells(hexmap: str) -> list[tuple[int, int]]:
    """Cases vues (colonne, ligne), même codage que `Exploration` côté client (4 cases par chiffre, bit fort d'abord)."""
    out = []
    for i, ch in enumerate(hexmap or ""):
        n = int(ch, 16)
        for b in range(4):
            idx = i * 4 + b
            if idx < COLS * ROWS and n & (8 >> b):
                out.append((idx % COLS, idx // COLS))
    return out


def _free(x: float, y: float, taken: list[tuple[int, int]]) -> bool:
    if not (MARGIN <= x <= MONDE[0] - MARGIN and MARGIN <= y <= MONDE[1] - MARGIN):
        return False
    if any(math.hypot(x - m.ile.x, y - m.ile.y) < CLEAR_OF_ISLANDS for m in METIERS.values()):
        return False
    return all(math.hypot(x - tx, y - ty) >= CLEAR_OF_WRECKS for tx, ty in taken)


def place(explored: str, taken: list[tuple[int, int]], rng: random.Random, home: str | None = None) -> tuple[int, int]:
    """Un endroit pour une nouvelle épave : en mer, dans les eaux explorées si possible."""
    spots = []
    for c, r in explored_cells(explored):
        x, y = c * BROUILLARD + BROUILLARD // 2, r * BROUILLARD + BROUILLARD // 2
        if _free(x, y, taken):
            spots.append((x, y))
    if spots:
        x, y = rng.choice(spots)
        return x + rng.randint(-30, 30), y + rng.randint(-30, 30)
    # rien d'exploré (première partie) : autour de l'île de départ
    homes = [METIERS[home].ile] if home in METIERS else [m.ile for m in METIERS.values()]
    for _ in range(200):
        ile = rng.choice(homes)
        a, d = rng.uniform(0, 2 * math.pi), rng.uniform(CLEAR_OF_ISLANDS + 20, 460)
        x, y = ile.x + d * math.cos(a), ile.y + d * math.sin(a)
        if _free(x, y, taken):
            return round(x), round(y)
    return MONDE[0] // 2, MONDE[1] // 2
