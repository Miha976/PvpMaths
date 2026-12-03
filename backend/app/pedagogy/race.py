"""La traversée du lac pendant une étape de mission.

Le serveur calcule la course, le client ne fait que l'animer. Règles choisies pour ne jamais
décourager l'enfant :

- **Bateau** : la première réponse décide de l'embarquement (juste → hors-bord, faux → barque).
  Ensuite, une erreur fait descendre d'un bateau, et 2 bonnes réponses d'affilée font monter d'un bateau.
  Seules la justesse et la série comptent, jamais le temps de réponse.
- **Poursuivant** (un concurrent, un orage… selon le métier) : à chaque question principale, l'écart
  change de (vitesse du bateau − vitesse du poursuivant). Il est plafonné pour que la course reste vivante.
- **Rattrapé** (écart ≤ 0) : quiz de relance de quelques questions plus faciles. Quel que soit le résultat,
  on repart : il n'y a pas de fin de partie, seulement moins d'étoiles.
- **Arrivée** : chaque question principale fait avancer d'une bouée, donc on arrive toujours au bout.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

BOATS = ("barque", "voilier", "hors-bord")
SPEED = {"barque": 1, "voilier": 2, "hors-bord": 3}
RIVAL_SPEED = 2
START_GAP = 2
MAX_GAP = 4
STREAK_TO_UPGRADE = 2
RELANCE_QUESTIONS = 2


@dataclass
class Race:
    length: int                       # nombre de bouées = questions principales de l'étape
    position: int = 0
    boat: str | None = None           # None : encore sur le quai
    gap: int = START_GAP
    streak: int = 0
    relance_left: int = 0
    relance_correct: int = 0
    penalties: int = 0
    events: list[str] = field(default_factory=list)

    @property
    def in_relance(self) -> bool:
        return self.relance_left > 0

    @property
    def arrived(self) -> bool:
        return self.position >= self.length and not self.in_relance

    def stars(self) -> int:
        return max(1, 3 - self.penalties)

    def answer(self, correct: bool) -> list[str]:
        """Applique une réponse et renvoie les événements à animer."""
        events: list[str] = []
        if self.in_relance:
            self.relance_left -= 1
            self.relance_correct += int(correct)
            if not self.in_relance:
                self.gap = 2 if self.relance_correct else 1
                events.append("echappe")
        else:
            self._move_boat(correct, events)
            self.position += 1
            self.gap = min(MAX_GAP, self.gap + SPEED[self.boat] - RIVAL_SPEED)
            if self.gap <= 0:
                self.gap = 0
                self.penalties += 1
                self.relance_left, self.relance_correct = RELANCE_QUESTIONS, 0
                events.append("rattrape")
            if self.arrived:
                events.append("arrivee")
        if "echappe" in events and self.position >= self.length:
            events.append("arrivee")
        self.events = events
        return events

    def _move_boat(self, correct: bool, events: list[str]) -> None:
        if self.boat is None:  # embarquement
            self.boat = "hors-bord" if correct else "barque"
            self.streak = 0
            events.append(f"embarque:{self.boat}")
            return
        tier = BOATS.index(self.boat)
        if correct:
            self.streak += 1
            if self.streak >= STREAK_TO_UPGRADE and tier < len(BOATS) - 1:
                self.boat, self.streak = BOATS[tier + 1], 0
                events.append(f"bateau:{self.boat}")
        else:
            self.streak = 0
            if tier > 0:
                self.boat = BOATS[tier - 1]
                events.append(f"bateau:{self.boat}")

    def public(self) -> dict[str, Any]:
        return {
            "length": self.length, "position": self.position, "boat": self.boat, "gap": self.gap,
            "maxGap": MAX_GAP, "phase": "relance" if self.in_relance else ("arrivee" if self.arrived else "traversee"),
            "relanceLeft": self.relance_left, "penalties": self.penalties, "stars": self.stars(),
            "events": self.events,
        }
