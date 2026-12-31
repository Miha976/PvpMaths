"""Révisions espacées du cahier d'erreurs (comme une boîte de Leitner).

Une erreur se révise d'abord tout de suite. Juste : elle revient 1 jour plus tard, puis 4 jours après ;
à la 3e bonne réponse espacée, elle est maîtrisée et quitte le cahier. Fausse : elle repart du début.
Au-delà de la première révision, la question revient avec d'autres nombres (même situation, même niveau) :
on vérifie que la méthode est retenue, pas la réponse.
"""
from __future__ import annotations

import random
from datetime import datetime, timedelta

from . import bank, culture
from .generators import SKILLS, Question, can_generate, generate_classic

REVIEW_DAYS = (1, 4)                 # délai après la 1re, puis la 2e bonne réponse
MASTERED_AT = len(REVIEW_DAYS) + 1   # bonnes réponses espacées pour maîtriser une erreur

_SITUATIONS = {s.id: s for s in bank.BANK}


def after_review(box: int, correct: bool, now: datetime) -> tuple[int, datetime | None, bool]:
    """(nouvelle boîte, prochaine révision, maîtrisée ?) après une révision."""
    if not correct:
        return 0, None, False                       # tout de suite à revoir, du début
    if box + 1 >= MASTERED_AT:
        return box + 1, None, True
    return box + 1, now + timedelta(days=REVIEW_DAYS[box]), False


def twin(q: Question, box: int, rng: random.Random) -> Question:
    """La question à poser pour cette révision : l'originale la première fois, ensuite une jumelle."""
    current = culture.refresh(q, rng)
    if current is not None:
        return current      # culture générale : la version à jour, avec les choix remélangés
    if box == 0:
        return q
    sit = _SITUATIONS.get(q.template or "")
    if sit is not None:
        from .questions import instantiate_near
        other = instantiate_near(sit, q.level, rng, decor=q.decor)
        other.skill = q.skill  # un calcul sur Mayotte reste dans « Sciences et découvertes »
        return other
    if q.template is None and q.skill in SKILLS and can_generate(q.skill, q.level):
        other = generate_classic(q.skill, q.level, rng)
        if other is not None:
            return other
    return q
