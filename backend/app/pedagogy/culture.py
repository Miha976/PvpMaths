"""Les questions de culture générale sur Mayotte : géographie, lieux, histoire (fichiers `mayotte/*.toml`).

À la différence des maths, rien n'est calculé : chaque question a une source, et le stock est fini. Le tirage
épuise donc toutes les questions d'une matière avant d'en reposer une, et un fait périmé (`jusqu_au`) n'est plus posé.

    python questions_mayotte.py     # depuis backend/ : contrôle la banque et affiche son contenu
"""
from __future__ import annotations

import random
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from datetime import date
from pathlib import Path

from contenu import CHOIX_MIN, MATIERES, ContenuError, Source, lire_toml

from .generators import Question

DIRECTORY = Path(__file__).parent / "mayotte"
MIXED = "mayotte"          # pseudo-matière : toutes les matières mélangées
PREFIX = "mayotte:"        # préfixe des identifiants, dans l'historique des questions vues
LEVELS = {1: (1, 2), 2: (2, 3, 4), 3: (4, 5)}   # niveau de la question → niveaux du joueur
CHOICES = CHOIX_MIN
CultureError = ContenuError   # les règles de contrôle sont dans le paquet `contenu`, partagé avec l'outil d'édition


@dataclass(frozen=True)
class Subject:
    key: str
    label: str
    icon: str


SUBJECTS: dict[str, Subject] = {s.key: s for s in (
    Subject("geographie", "Géographie", "🏝️"),
    Subject("lieux", "Lieux", "📍"),
    Subject("histoire", "Histoire", "📜"),
)}


assert set(SUBJECTS) == set(MATIERES)


@dataclass(frozen=True)
class Fact:
    id: str
    subject: str
    level: int
    prompt: str
    right: str
    wrong: tuple[str, ...]
    explanation: str
    source: str
    until: date | None = None

    def active(self, today: date) -> bool:
        return self.until is None or today <= self.until


def _read(directory: Path) -> tuple[list[Fact], dict[str, Source]]:
    bank = lire_toml(directory)
    return [Fact(PREFIX + q.id, q.matiere, q.niveau, q.question, q.choix[0], q.choix[1:], q.explication, q.source, q.jusqu_au)
            for q in bank.questions], bank.sources


def load(directory: Path = DIRECTORY) -> list[Fact]:
    return _read(directory)[0]


FACTS, SOURCES = _read(DIRECTORY)
_BY_ID = {f.id: f for f in FACTS}


def is_culture(skill: str | None) -> bool:
    return skill == MIXED or skill in SUBJECTS


def to_question(fact: Fact, level: int, rng: random.Random) -> Question:
    choices = [fact.right, *rng.sample(fact.wrong, CHOICES - 1)]
    rng.shuffle(choices)
    return Question(skill=fact.subject, level=level, prompt=fact.prompt, answer=float(choices.index(fact.right)),
                    explanation=[fact.explanation, f"Source : {SOURCES[fact.source].titre}."],
                    choices=choices, template=fact.id)


def pick(skill: str, rng: random.Random, recent: Iterable[str] = (), level_of: Callable[[str], int] = lambda _s: 2,
         today: date | None = None) -> Question:
    """Une question jamais vue, de préférence au niveau du joueur ; quand tout a été vu, une des plus anciennes."""
    today = today or date.today()
    seen = {t: i for i, t in enumerate(recent)}
    subjects = [skill] if skill in SUBJECTS else list(SUBJECTS)
    pools = {s: [f for f in FACTS if f.subject == s and f.active(today)] for s in subjects}
    # mélange : une matière au hasard, parmi celles où il reste du neuf
    left = [s for s in subjects if any(f.id not in seen for f in pools[s])]
    subject = rng.choice(left or subjects)
    pool, level = pools[subject], level_of(subject)
    fresh = [f for f in pool if f.id not in seen]
    if fresh:
        gap = lambda f: min(abs(lv - level) for lv in LEVELS[f.level])  # noqa: E731
        best = min(map(gap, fresh))
        return to_question(rng.choice([f for f in fresh if gap(f) == best]), level, rng)
    oldest = sorted(pool, key=lambda f: seen[f.id])[:max(1, len(pool) // 4)]
    return to_question(rng.choice(oldest), level, rng)


def refresh(q: Question, rng: random.Random) -> Question | None:
    """La version actuelle d'une question déjà posée (corrigée depuis, peut-être), ou None si elle a été retirée."""
    fact = _BY_ID.get(q.template or "")
    return to_question(fact, q.level, rng) if fact and fact.active(date.today()) else None


def retired(q: Question) -> bool:
    """Une question de culture qui ne doit plus être posée (retirée de la banque, ou fait périmé)."""
    return (q.template or "").startswith(PREFIX) and not (
        q.template in _BY_ID and _BY_ID[q.template].active(date.today()))
