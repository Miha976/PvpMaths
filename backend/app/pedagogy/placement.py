"""Test de placement : 8 questions pour trouver le niveau de départ en maths, du CP à l'expert.

Recherche par paliers : on part du CM1 (3) ; une bonne réponse fait monter, une erreur fait descendre, de 3 niveaux
puis 2, puis 1. Les questions alternent quatre notions qui existent à tous les niveaux. Le niveau trouvé devient
le niveau de chaque notion qui sait poser ce niveau ; les notions du collège restent fermées si on en est loin.
"""
from __future__ import annotations

from dataclasses import dataclass, field

from .generators import GRADES, MAX_LEVEL, MIN_LEVEL

LENGTH = 8
START = 3
STEPS = [3, 2, 1, 1, 1, 1, 1, 1]
SKILLS = ["addition", "problemes", "mult10", "tables"]  # toutes vont du CP (0) à l'expert (9)


@dataclass
class Placement:
    level: int = START
    answers: list[tuple[int, bool]] = field(default_factory=list)

    @property
    def done(self) -> bool:
        return len(self.answers) >= LENGTH

    def skill(self) -> str:
        return SKILLS[len(self.answers) % len(SKILLS)]

    def answer(self, correct: bool) -> None:
        step = STEPS[min(len(self.answers), len(STEPS) - 1)]
        self.answers.append((self.level, correct))
        self.level = max(MIN_LEVEL, min(MAX_LEVEL, self.level + (step if correct else -step)))

    def result(self) -> int:
        """Le plus haut niveau réussi, sans dépasser le premier niveau raté au-dessus de lui."""
        passed = [lv for lv, ok in self.answers if ok]
        if not passed:
            return MIN_LEVEL
        best = max(passed)
        failed_above = [lv for lv, ok in self.answers if not ok and lv <= best]
        # une erreur à un niveau inférieur ou égal au meilleur succès : on reste prudent, un cran en dessous
        return max(MIN_LEVEL, best - 1) if failed_above else best

    def summary(self) -> dict[str, object]:
        lv = self.result()
        return {"level": lv, "grade": GRADES[lv]}
