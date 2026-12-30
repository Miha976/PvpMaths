"""Choix de la prochaine question : calcul « nu » ou situation de la vraie vie, sans répétition."""
from __future__ import annotations

import random
from collections.abc import Iterable

from . import bank
from .generators import Question, can_generate, generate_classic

ILES_WEIGHT = 3       # les modèles des îles sortent comme 3 thèmes : chacun se raconte sur 15 îles
SITUATION_SHARE = 0.6  # part des situations quand une notion a aussi des calculs « nus »
REAL_LIFE = "vraie-vie"  # pseudo-notion : uniquement des situations, toutes notions confondues
_THEME_OF = {s.id: s.theme for s in bank.BANK}


def _fresh(candidates: list[bank.Situation], recent: set[str]) -> list[bank.Situation]:
    return [s for s in candidates if s.id not in recent]


def instantiate_near(sit: bank.Situation, level: int, rng: random.Random,
                     decor: str | None = None, decors: list[str] | None = None) -> Question:
    """`decor` : l'île où raconter un modèle ; sinon une des `decors` (les îles déjà trouvées), sinon n'importe laquelle."""
    lv = level if level in sit.levels else min(sit.levels, key=lambda x: abs(x - level))
    if decor is None and decors:
        decor = rng.choice(decors)
    return bank.instantiate(sit, lv, rng, decor=decor)


def _choose_situation(skill_filter: str | None, level: int, recent: set[str], theme: str | None,
                      rng: random.Random, level_of=None, last_theme: str | None = None) -> bank.Situation | None:
    """Situation jamais vue récemment : d'abord au bon niveau, puis aux niveaux voisins, puis n'importe lequel.

    `level_of(skill)` donne le niveau à viser pour chaque notion (mode « vraie vie »)."""
    pool = [s for s in bank.BANK
            if (skill_filter is None or s.skill == skill_filter) and (theme is None or s.theme == theme)]
    if not pool:
        return None
    target = (lambda s: level_of(s.skill)) if level_of else (lambda s: level)
    exact = [s for s in pool if target(s) in s.levels]
    near = [s for s in pool if any(abs(lv - target(s)) <= 1 for lv in s.levels)]
    for group in (_fresh(exact, recent), _fresh(near, recent), _fresh(pool, recent) if theme else [], exact, near, pool):
        if group:
            return _balanced_choice(group, last_theme, rng)
    return None


def _balanced_choice(group: list[bank.Situation], last_theme: str | None, rng: random.Random) -> bank.Situation:
    """Tire d'abord un thème au hasard (jamais le même deux fois de suite), puis une situation de ce thème.

    Sans cela, les thèmes qui ont le plus de situations faciles (cuisine…) écraseraient les autres."""
    themes = sorted({s.theme for s in group})
    if len(themes) > 1 and last_theme in themes:
        themes.remove(last_theme)
    theme = rng.choice(themes + [bank.ILES] * (ILES_WEIGHT - 1) if bank.ILES in themes else themes)
    return rng.choice([s for s in group if s.theme == theme])


def pick_question(skill: str, level: int, rng: random.Random, recent: Iterable[str] = (),
                  theme: str | None = None, mode: str = "mix", level_of=None,
                  decors: list[str] | None = None) -> Question:
    """mode : "mix" (calculs + situations), "bank" (situations seulement), "classic" (calculs seulement).

    `decors` : les îles où peuvent se passer les modèles (celles que l'enfant a déjà trouvées)."""
    recent_list = list(recent)
    recent = set(recent_list)
    last_theme = _THEME_OF.get(recent_list[-1]) if recent_list else None
    skill_filter = None if skill == REAL_LIFE else skill
    has_classic = skill_filter is not None and can_generate(skill_filter, level)

    # au CP, la banque n'a pas de situations du niveau : seulement des calculs ; à partir de la 5e, seulement
    # les situations avancées des métiers, quand la notion en a à ce niveau
    no_bank = level <= 0 or (level >= bank.ADVANCED_LEVEL and not bank.situations_for(skill_filter, level))
    if (mode == "classic" or (mode == "mix" and no_bank and not theme)) and has_classic:
        q = generate_classic(skill_filter, level, rng)
        assert q is not None
        return q

    use_bank = mode == "bank" or theme or not has_classic or rng.random() < SITUATION_SHARE
    if use_bank:
        sit = _choose_situation(skill_filter, level, recent, theme, rng, level_of, last_theme)
        if sit is not None:
            target = level_of(sit.skill) if level_of else level
            return instantiate_near(sit, target, rng, decors=decors)
    if has_classic:
        q = generate_classic(skill_filter, level, rng)
        assert q is not None
        return q
    sit = _choose_situation(skill_filter, level, recent, None, rng)
    assert sit is not None, f"aucune question pour {skill}"
    return instantiate_near(sit, level, rng, decors=decors)
