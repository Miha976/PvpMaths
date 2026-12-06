"""Le parcours de l'archipel : l'ordre des îles, propre à chaque profil.

- Chaque profil commence sur une île tirée au sort, puis l'île suivante est elle aussi tirée au sort, une fois
  pour toutes : `order` est la liste des 15 métiers, dans l'ordre où l'enfant les découvrira.
- Une île s'ouvre quand on a terminé celle d'avant (la première est ouverte d'emblée). Elle reste cachée dans le
  brouillard de la carte : il faut naviguer pour la trouver.
- Les îles s'allongent avec le voyage : les premières sont courtes (une seule mission, 3 questions par étape),
  les dernières complètes (deux missions, 5 questions par étape). La longueur dépend de la place de l'île dans
  l'ordre du profil, pas de l'île elle-même.
- Une île est « terminée » quand chacune de ses étapes (à sa longueur) a au moins une étoile : son membre
  d'équipage monte à bord.
"""
from __future__ import annotations

import random
from dataclasses import dataclass
from typing import Any

from .campaigns import METIERS, Etape, Metier, Mission

# les SHORT_ISLANDS premières îles du voyage n'ont que leur première mission
SHORT_ISLANDS = 5
# questions par étape selon la place de l'île : 3 pour les 3 premières, 4 jusqu'à la 9ᵉ, puis 5
QUESTIONS_BY_RANK = ((3, 3), (9, 4), (len(METIERS), 5))


def questions_for(rank: int) -> int:
    for upto, n in QUESTIONS_BY_RANK:
        if rank < upto:
            return n
    return QUESTIONS_BY_RANK[-1][1]


def new_order(stars: dict[str, int], rng: random.Random | None = None) -> list[str]:
    """Un ordre tiré au sort. Pour un profil qui jouait déjà, ses îles terminées d'abord (dans l'ordre où elles
    s'ouvraient), puis celles qu'il a commencées, puis les autres au hasard : il ne perd rien."""
    rng = rng or random.Random()
    def played(key: str) -> int:
        etapes = [e.key for _, e in METIERS[key].etapes()]
        n = sum(1 for k in etapes if stars.get(k, 0) > 0)
        return 2 if n == len(etapes) else 1 if n else 0
    rest = list(METIERS)
    rng.shuffle(rest)
    by_threshold = sorted(METIERS, key=lambda k: METIERS[k].ile.etoiles)
    done = [k for k in by_threshold if played(k) == 2]
    started = [k for k in by_threshold if played(k) == 1]
    return done + started + [k for k in rest if k not in done and k not in started]


@dataclass
class Parcours:
    order: list[str]
    stars: dict[str, int]

    def rank(self, key: str) -> int:
        return self.order.index(key)

    def missions(self, key: str) -> list[Mission]:
        m = METIERS[key]
        return m.missions[:1] if self.rank(key) < SHORT_ISLANDS else m.missions

    def etapes(self, key: str) -> list[Etape]:
        return [e for m in self.missions(key) for e in m.etapes]

    def questions(self, key: str) -> int:
        return questions_for(self.rank(key))

    def progress(self, key: str) -> tuple[int, int]:
        """(étapes terminées, étapes en tout) de l'île, à sa longueur."""
        etapes = self.etapes(key)
        return sum(1 for e in etapes if self.stars.get(e.key, 0) > 0), len(etapes)

    def done(self, key: str) -> bool:
        d, t = self.progress(key)
        return d == t

    @property
    def done_count(self) -> int:
        return sum(1 for k in self.order if self.done(k))

    def started(self, key: str) -> bool:
        return any(self.stars.get(e.key, 0) > 0 for _, e in METIERS[key].etapes())

    def unlocked(self, key: str) -> bool:
        """Les îles terminées, celle qu'on est en train de faire, et celle d'après une fois la précédente finie."""
        return self.rank(key) <= self.done_count or self.started(key)

    @property
    def current(self) -> str | None:
        """L'île à faire (ou à trouver) : la première de l'ordre qui n'est pas terminée."""
        return next((k for k in self.order if not self.done(k)), None)

    @property
    def start(self) -> str:
        return self.order[0]

    def etape_unlocked(self, etape_key: str) -> bool:
        """Une étape est ouverte si son île l'est, si elle fait partie de l'île à sa longueur, et si c'est la
        première ou si la précédente est réussie."""
        metier = next((m for m in METIERS.values() if any(e.key == etape_key for _, e in m.etapes())), None)
        if metier is None or not self.unlocked(metier.key):
            return False
        keys = [e.key for e in self.etapes(metier.key)]
        if etape_key not in keys:
            return False
        i = keys.index(etape_key)
        return i == 0 or self.stars.get(keys[i - 1], 0) > 0

    def recruited(self) -> list[str]:
        """Les membres d'équipage à bord, dans l'ordre du voyage (l'ordre où les îles ont été terminées)."""
        return [k for k in self.order if self.done(k)]

    def public(self) -> dict[str, Any]:
        return {"ordre": self.order, "depart": self.start, "courante": self.current, "terminees": self.done_count}


def metier_of(key: str) -> Metier:
    return METIERS[key]
