"""Le temps laissé pour répondre à une question, dans les parties à plusieurs (duel, équipage, défi, grand écran).

Chaque question a son propre temps, au lieu d'un réglage unique choisi par l'hôte. Il s'estime à partir de ce que
le joueur doit faire :
  • lire l'énoncé (et les réponses proposées, s'il y en a) ;
  • réfléchir, selon la notion et la difficulté (un problème ou une équation demande plus qu'une table) ;
  • écrire la réponse (une réponse à taper prend plus de temps qu'une réponse à toucher).
Une question peut fixer son temps elle-même : `temps = 45` dans les fichiers TOML (culture, situations), ou
`Question.time_s` posé par un générateur (les futurs casse-têtes interactifs, par exemple).

Les temps sont arrondis aux 5 secondes et vont de MIN_S à MAX_S. Les réglages ont été relus sur toutes les questions
écrites et sur des tirages de chaque calcul généré (voir tests/test_timing.py).
"""
from __future__ import annotations

import math
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from .generators import Question

MIN_S, MAX_S = 10, 90

# vitesse de lecture prudente : une appli tout public, lue aussi par de jeunes enfants (caractères par seconde)
READ_CPS = 14
BASE_S = 4  # voir la question, viser la réponse

# réflexion selon la notion : (secondes au plus bas niveau, secondes ajoutées par niveau)
THINK: dict[str, tuple[float, float]] = {
    "addition": (2, 1), "tables": (2, 0.8), "mult10": (3, 1),
    "decimaux": (4, 1.2), "fractions": (4, 1.5), "posees": (6, 2.5),
    "problemes": (8, 1.5), "mesures": (8, 1.5), "proportion": (8, 1.5),
    "relatifs": (5, 1), "litteral": (8, 1.5), "puissances": (6, 1.5), "equations": (12, 2),
    "logique": (10, 2), "sciences": (12, 2),
}
CULTURE_THINK = (3, 1.5)  # se souvenir, puis choisir parmi 4 réponses
VISUAL_S = 4  # une droite graduée, un schéma, une figure à regarder


def _think(q: Question) -> float:
    from . import culture
    if culture.is_culture(q.skill):
        start, per = CULTURE_THINK
        return start + per * (q.level - 1)
    start, per = THINK.get(q.skill, (6, 1.5))
    return start + per * max(0, q.level)


def estimate(q: Question) -> int:
    """Le temps conseillé pour cette question, en secondes (sans tenir compte d'un temps fixé à la main)."""
    reading = len(q.prompt) / READ_CPS
    if q.order:  # lire chaque élément, le comparer, le toucher
        reading += sum(len(c) for c in q.order) / READ_CPS
        writing = 2.0 * len(q.order)
    elif q.choices:
        reading += sum(len(c) for c in q.choices) / READ_CPS
        writing = 1.0
    else:
        shown = q.answer_label or f"{q.answer:g}"
        writing = 2 + 0.6 * len(shown.replace(".", "").replace("-", ""))
    extra = VISUAL_S if q.visual or q.schema else 0
    total = BASE_S + reading + _think(q) + writing + extra
    return max(MIN_S, min(MAX_S, 5 * math.ceil(total / 5)))


def time_for(q: Question) -> int:
    """Le temps de la question : celui qu'elle fixe elle-même, sinon l'estimation."""
    if q.time_s:
        return max(MIN_S, min(MAX_S * 2, int(q.time_s)))
    return estimate(q)
