"""Moteur adaptatif : la difficulté suit l'enfant.

Règles (volontairement simples et lisibles par un parent) :
- 4 bonnes réponses d'affilée au niveau courant → niveau suivant (et une étoile gagnée) ;
- 2 erreurs parmi les 3 dernières réponses → on redescend d'un niveau pour reconsolider ;
- chaque erreur est rangée dans le « cahier d'erreurs » pour être retravaillée plus tard.

Le but : rester dans la zone où l'enfant réussit ~75 % du temps (assez pour être motivé,
pas assez pour s'ennuyer), ce qu'un quiz à difficulté fixe ne permet pas.
"""
from __future__ import annotations

from dataclasses import dataclass

from .generators import MAX_LEVEL, MIN_LEVEL, level_bounds

LEVEL_UP_STREAK = 4
WINDOW = 3
ERRORS_TO_LEVEL_DOWN = 2


@dataclass
class SkillState:
    level: int = 1
    streak: int = 0
    recent: str = ""  # historique récent "1" = juste, "0" = faux
    answered: int = 0
    correct: int = 0
    mastered: int = 0  # nombre d'étoiles (niveaux maîtrisés, 0..5)


@dataclass
class Transition:
    leveled_up: bool = False
    leveled_down: bool = False
    star_gained: bool = False


def apply_answer(state: SkillState, correct: bool, skill: str | None = None) -> Transition:
    """Met à jour le niveau d'une notion, sans sortir des niveaux qu'elle sait poser."""
    lo, hi = level_bounds(skill) if skill else (MIN_LEVEL, MAX_LEVEL)
    t = Transition()
    state.answered += 1
    state.recent = (state.recent + ("1" if correct else "0"))[-10:]

    if correct:
        state.correct += 1
        state.streak += 1
        if state.streak >= LEVEL_UP_STREAK:
            if state.level > state.mastered:
                state.mastered = state.level
                t.star_gained = True
            if state.level < hi:
                state.level += 1
                t.leveled_up = True
            state.streak = 0
            state.recent = ""
    else:
        state.streak = 0
        if state.recent[-WINDOW:].count("0") >= ERRORS_TO_LEVEL_DOWN and state.level > lo:
            state.level -= 1
            state.recent = ""
            t.leveled_down = True
    return t


def xp_for(correct: bool, elapsed_ms: int | None, level: int, used_hints: int = 0) -> int:
    if not correct:
        return 1  # on récompense l'effort, un peu
    base = 8 + 2 * level
    if elapsed_ms is not None and elapsed_ms < 8000:
        base += 3
    return max(2, base - 3 * used_hints)


def player_level(xp: int) -> dict[str, int]:
    """Niveau global du joueur : chaque niveau demande 50 XP de plus que le précédent."""
    level, need, remaining = 1, 100, xp
    while remaining >= need:
        remaining -= need
        level += 1
        need += 50
    return {"level": level, "xp_in_level": remaining, "xp_for_next": need}
