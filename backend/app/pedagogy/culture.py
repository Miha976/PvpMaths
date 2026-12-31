"""Les questions de culture générale sur Mayotte : géographie, lieux, histoire, sciences et découvertes (`mayotte/*.toml`).

À la différence des maths, rien n'est calculé : chaque question a une source, et le stock est fini. Le tirage
épuise donc toutes les questions d'une matière avant d'en reposer une, et un fait périmé (`jusqu_au`) n'est plus posé.

    python questions_mayotte.py     # depuis backend/ : contrôle la banque et affiche son contenu
"""
from __future__ import annotations

import random
import tomllib
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Any

from .generators import Question, order_question

DIRECTORY = Path(__file__).parent / "mayotte"
MIXED = "mayotte"          # pseudo-matière : toutes les matières mélangées
PREFIX = "mayotte:"        # préfixe des identifiants, dans l'historique des questions vues
LEVELS = {1: (1, 2), 2: (2, 3, 4), 3: (4, 5)}   # niveau de la question → niveaux du joueur
CHOICES = 4
CALC_SUBJECT = "decouvertes"   # le thème où sortent aussi les calculs sur Mayotte (banque, `mayotte = true`)
CALC_SHARE = 0.25               # une question sur quatre dans ce thème, s'il reste des calculs jamais vus
MAX_PROMPT, MAX_CHOICE = 140, 60                # pour tenir sur un téléphone et sur le grand écran


@dataclass(frozen=True)
class Subject:
    key: str
    label: str
    icon: str


SUBJECTS: dict[str, Subject] = {s.key: s for s in (
    Subject("geographie", "Géographie", "🏝️"),
    Subject("lieux", "Lieux", "📍"),
    Subject("histoire", "Histoire", "📜"),
    Subject("decouvertes", "Sciences et découvertes", "🌋"),
)}


class CultureError(ValueError):
    """Banque de questions mal remplie."""


@dataclass(frozen=True)
class Fact:
    id: str
    subject: str
    level: int
    prompt: str
    right: str
    wrong: tuple[str, ...]
    explanation: str
    source: str | tuple[str, ...]
    until: date | None = None
    order: tuple[str, ...] | None = None  # `ordre` dans le TOML : une question « remettre dans l'ordre » (right/wrong = ses éléments)
    time_s: int | None = None  # `temps` dans le TOML : temps pour répondre à plusieurs, si l'estimation ne convient pas

    @property
    def sources(self) -> tuple[str, ...]:
        """Une question « remettre dans l'ordre » peut citer une source par élément."""
        return (self.source,) if isinstance(self.source, str) else tuple(self.source)

    def active(self, today: date) -> bool:
        return self.until is None or today <= self.until


def _load_sources(directory: Path) -> dict[str, dict[str, Any]]:
    sources = tomllib.loads((directory / "sources.toml").read_text(encoding="utf-8"))
    for key, s in sources.items():
        if not s.get("titre") or not str(s.get("url", "")).startswith("https://") or not isinstance(s.get("verifie"), date):
            raise CultureError(f"source {key} : il faut `titre`, `url` (https) et `verifie` (une date)")
    return sources


def _villages(data: dict[str, Any]) -> list[Fact]:
    """Une question par village : retrouver sa commune."""
    communes: dict[str, list[str]] = data["communes"]
    return [Fact(f"{PREFIX}vil-{village.lower().replace(' ', '-')}", "lieux", 3 if len(villages) == 1 else 2,
                 f"Dans quelle commune se trouve le village de {village} ?", commune,
                 tuple(c for c in communes if c != commune), f"{village} est un village de la commune de {commune}.", data["source"])
            for commune, villages in communes.items() for village in villages]


def load(directory: Path = DIRECTORY) -> list[Fact]:
    sources = _load_sources(directory)
    facts: list[Fact] = []
    for subject in SUBJECTS:
        data = tomllib.loads((directory / f"{subject}.toml").read_text(encoding="utf-8"))
        for raw in data.get("q", []):
            where = f"{subject}.toml, {raw.get('id', '?')}"
            unknown = set(raw) - {"id", "niveau", "question", "choix", "ordre", "explication", "source", "jusqu_au", "temps"}
            missing = {"id", "niveau", "question", "explication", "source"} - set(raw)
            if ("choix" in raw) == ("ordre" in raw):
                missing.add("choix ou ordre (un seul des deux)")
            if unknown or missing:
                raise CultureError(f"{where} : champs inconnus {sorted(unknown)}, manquants {sorted(missing)}")
            items = raw.get("choix") or raw["ordre"]
            source = raw["source"] if isinstance(raw["source"], str) else tuple(raw["source"])
            facts.append(Fact(PREFIX + raw["id"], subject, raw["niveau"], raw["question"], items[0],
                              tuple(items[1:]), raw["explication"], source, raw.get("jusqu_au"),
                              tuple(raw["ordre"]) if "ordre" in raw else None, raw.get("temps")))
        if "villages" in data:
            facts += _villages(data["villages"])
    ids: set[str] = set()
    prompts: set[str] = set()
    for f in facts:
        choices = [c.strip().lower() for c in (f.right, *f.wrong)]
        problem = (
            "identifiant en double" if f.id in ids else
            "question en double" if f.prompt in prompts else
            f"source inconnue {f.source}" if any(s not in sources for s in f.sources) else
            "un ordre se range avec 4 à 6 éléments" if f.order and not 4 <= len(f.order) <= 6 else
            "niveau attendu : 1, 2 ou 3" if f.level not in LEVELS else
            "deux choix identiques" if len(set(choices)) != len(choices) else
            f"il faut au moins {CHOICES} choix" if len(choices) < CHOICES else
            "énoncé ou explication vide" if not f.prompt.strip() or not f.explanation.strip() else
            "énoncé trop long" if len(f.prompt) > MAX_PROMPT else
            "choix trop long" if max(map(len, choices)) > MAX_CHOICE else
            "`jusqu_au` doit être une date" if f.until is not None and not isinstance(f.until, date) else None)
        if problem:
            raise CultureError(f"{f.id} : {problem}")
        ids.add(f.id)
        prompts.add(f.prompt)
    return facts


SOURCES = _load_sources(DIRECTORY)
FACTS: list[Fact] = load()
_BY_ID = {f.id: f for f in FACTS}


def is_culture(skill: str | None) -> bool:
    return skill == MIXED or skill in SUBJECTS


def to_question(fact: Fact, level: int, rng: random.Random) -> Question:
    if fact.order:
        q = order_question(fact.subject, level, fact.prompt, list(fact.order), rng, [fact.explanation])
        q.template, q.time_s = fact.id, fact.time_s
        return q
    choices = [fact.right, *rng.sample(fact.wrong, CHOICES - 1)]
    rng.shuffle(choices)
    return Question(skill=fact.subject, level=level, prompt=fact.prompt, answer=float(choices.index(fact.right)),
                    explanation=[fact.explanation],  # la source reste dans les TOML, pour la relecture
                    choices=choices, template=fact.id, time_s=fact.time_s)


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
    if subject == CALC_SUBJECT and rng.random() < CALC_SHARE:
        calc = mayotte_calc(level, rng, seen)
        if calc is not None:
            return calc
    fresh = [f for f in pool if f.id not in seen]
    if fresh:
        gap = lambda f: min(abs(lv - level) for lv in LEVELS[f.level])  # noqa: E731
        best = min(map(gap, fresh))
        return to_question(rng.choice([f for f in fresh if gap(f) == best]), level, rng)
    oldest = sorted(pool, key=lambda f: seen[f.id])[:max(1, len(pool) // 4)]
    return to_question(rng.choice(oldest), level, rng)


def mayotte_calc(level: int, rng: random.Random, seen: Iterable[str] = ()) -> Question | None:
    """Un calcul jamais vu sur Mayotte (le boutre, l'ylang-ylang, le volcan…), compté dans « Sciences et
    découvertes ». Le niveau du joueur (1 à 5) choisit où le placer parmi les niveaux de maths de la situation."""
    from . import bank, timing
    seen = set(seen)
    fresh = [s for s in bank.BANK if s.mayotte and s.id not in seen]
    if not fresh:
        return None
    sit = rng.choice(fresh)
    lo, hi = min(sit.levels), max(sit.levels)
    q = bank.instantiate(sit, lo + int((min(max(level, 1), 5) - 1) * (hi - lo) / 4 + 0.5), rng)
    q.time_s = q.time_s or timing.estimate(q)  # temps estimé en maths : un calcul prend plus qu'un QCM
    q.skill, q.schema = CALC_SUBJECT, None
    return q


def refresh(q: Question, rng: random.Random) -> Question | None:
    """La version actuelle d'une question déjà posée (corrigée depuis, peut-être), ou None si elle a été retirée."""
    fact = _BY_ID.get(q.template or "")
    return to_question(fact, q.level, rng) if fact and fact.active(date.today()) else None


def retired(q: Question) -> bool:
    """Une question de culture qui ne doit plus être posée (retirée de la banque, ou fait périmé)."""
    return (q.template or "").startswith(PREFIX) and not (
        q.template in _BY_ID and _BY_ID[q.template].active(date.today()))
