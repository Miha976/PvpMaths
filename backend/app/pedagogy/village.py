"""Le village mystère : un casse-tête de déduction sur Mayotte, pour le « casse-tête du jour ».

Trois ou quatre amis vivent chacun dans un village différent et ont chacun une activité (et, au niveau difficile,
un fruit préféré) différente. Des indices, tous vrais, permettent de retrouver qui vit où et qui fait quoi.

- Les villages et leur commune viennent de `mayotte/lieux.toml` (table `[villages]`, source GeoNames) : un indice
  peut dire « Zaïnaba vit dans la commune de Bandrélé », et l'appli rappelle la commune de chaque village du jour.
- Le générateur tire une solution, écrit tous les indices vrais possibles, en ajoute tant qu'il reste plusieurs
  solutions, puis retire ceux qui ne servent plus : le casse-tête a exactement UNE solution, sans indice inutile.
- Le solveur essaie toutes les répartitions (au plus 4! × 4! × 4! = 13 824) : c'est exact et assez rapide.
- Les mêmes casse-têtes pour tout le monde, chaque jour (graine = la date). La solution ne quitte pas le serveur.
"""
from __future__ import annotations

import hashlib
import random
import tomllib
from dataclasses import dataclass
from functools import lru_cache
from itertools import permutations, product
from pathlib import Path
from typing import Callable

NAMES = ("Anli", "Zaïnaba", "Mariama", "Soilihi", "Nassur", "Faïza", "Ibrahim", "Hadidja", "Ousseni", "Fatima")

# (nom dans le tableau, verbe : « Anli va à la pêche », « la personne qui va à la pêche »)
ACTIVITIES = (
    ("Pêche", "va à la pêche"),
    ("Debaa", "danse le debaa"),
    ("Football", "joue au football"),
    ("Randonnée", "fait de la randonnée"),
    ("Plongée", "plonge dans le lagon"),
    ("Musique", "joue de la musique"),
    ("Jardin", "cultive un jardin"),
    ("Vannerie", "tresse des paniers"),
)
FRUITS = (
    ("Mangue", "préfère la mangue"),
    ("Fruit à pain", "préfère le fruit à pain"),
    ("Jacque", "préfère le jacque"),
    ("Corossol", "préfère le corossol"),
    ("Papaye", "préfère la papaye"),
    ("Letchi", "préfère les letchis"),
    ("Ananas", "préfère l’ananas"),
)


def _villages() -> dict[str, str]:
    """Village → commune, sans les noms à numéro (« Tsoundzou 1 »)."""
    data = tomllib.loads((Path(__file__).parent / "mayotte" / "lieux.toml").read_text(encoding="utf-8"))
    return {v: c for c, vs in data["villages"]["communes"].items() for v in vs if not any(ch.isdigit() for ch in v)}


VILLAGES = _villages()


@dataclass(frozen=True)
class Kind:
    key: str
    label: str
    difficulty: str
    people: int
    fruits: bool  # une troisième catégorie
    direct: int   # indices directs « X vit à Y » / « X fait Z » permis au plus


KINDS: dict[str, Kind] = {
    "village3": Kind("village3", "Le village mystère", "Facile", 3, False, 1),
    "village4": Kind("village4", "Le village mystère", "Moyen", 4, False, 1),
    "village4f": Kind("village4f", "Le village mystère", "Difficile", 4, True, 0),
}

Solution = tuple[tuple[int, ...], ...]  # [catégorie][personne] = numéro de l'élément


@dataclass(frozen=True)
class Clue:
    text: str
    test: Callable[[Solution], bool]
    direct: bool = False


@dataclass
class Puzzle:
    kind: Kind
    people: list[str]
    categories: list[tuple[str, list[str]]]  # (« Village », [« Hamjago », …])
    communes: dict[str, str]
    clues: list[str]
    solution: Solution

    def public(self) -> dict:
        k = self.kind
        n = len(self.people)
        story = (f"{'Trois' if n == 3 else 'Quatre'} amis vivent chacun dans un village différent de Mayotte et ont "
                 f"chacun une activité préférée{' et un fruit préféré' if k.fruits else ''}, tous différents. "
                 "Retrouve qui vit où et qui fait quoi.")
        return {"type": "village", "kind": k.key, "label": k.label, "difficulty": k.difficulty, "rules": story,
                "people": self.people,
                "categories": [{"label": label, "items": items} for label, items in self.categories],
                "villages": [{"name": v, "commune": self.communes[v]} for v in self.categories[0][1]],
                "clues": self.clues}

    def answer(self) -> str:
        """Pour chaque personne, dans l'ordre : le numéro (à partir de 1) de son élément dans chaque catégorie."""
        return "".join(str(self.solution[c][p] + 1) for p in range(len(self.people)) for c in range(len(self.categories)))

    def check(self, raw: str) -> bool:
        return "".join(ch for ch in str(raw) if ch.isdigit()) == self.answer()


def de(commune: str) -> str:
    """« de Bandrélé », « d’Ouangani »."""
    return f"d’{commune}" if commune[0].lower() in "aeiouyéèêh" else f"de {commune}"


def _pick_villages(n: int, rng: random.Random) -> list[str]:
    """Des villages, dont souvent deux de la même commune : l'indice « dans la commune de… » laisse alors un doute."""
    by_commune: dict[str, list[str]] = {}
    for v, c in VILLAGES.items():
        by_commune.setdefault(c, []).append(v)
    chosen: list[str] = []
    big = [c for c, vs in by_commune.items() if len(vs) >= 2]
    if big and rng.random() < 0.7:
        chosen += rng.sample(by_commune[rng.choice(big)], 2)
    others = [v for v in VILLAGES if v not in chosen and VILLAGES[v] not in {VILLAGES[x] for x in chosen}]
    while len(chosen) < n:
        v = rng.choice(others)
        chosen.append(v)
        others = [o for o in others if VILLAGES[o] != VILLAGES[v]]
    rng.shuffle(chosen)
    return chosen


def _clues(people: list[str], cats: list[tuple[str, list[tuple[str, str]]]], communes: dict[str, str],
           sol: Solution) -> list[Clue]:
    """Tous les indices vrais pour cette solution. cats[0] : les villages, (nom, nom) ; ensuite (nom, verbe)."""
    n = len(people)
    out: list[Clue] = []

    def who(c: int, i: int) -> str:  # « la personne qui vit à Hamjago », « la personne qui va à la pêche »
        name, verb = cats[c][1][i]
        return f"la personne qui vit à {name}" if c == 0 else f"la personne qui {verb}"

    def does(c: int, i: int, neg: bool = False) -> str:  # « vit à Hamjago », « ne va pas à la pêche »
        name, verb = cats[c][1][i]
        if c == 0:
            return f"ne vit pas à {name}" if neg else f"vit à {name}"
        if not neg:
            return verb
        head, _, rest = verb.partition(" ")
        return f"ne {head} pas {rest}" if head[0] not in "aeiouéèh" else f"n’{head} pas {rest}"

    for c in range(len(cats)):
        for p in range(n):
            mine = sol[c][p]
            out.append(Clue(f"{people[p]} {does(c, mine)}.", lambda s, c=c, p=p, i=mine: s[c][p] == i, direct=True))
            for i in range(n):
                if i != mine:
                    out.append(Clue(f"{people[p]} {does(c, i, neg=True)}.", lambda s, c=c, p=p, i=i: s[c][p] != i))
            # « ni à X ni à Y »
            if c == 0 and n == 4:
                others = [i for i in range(n) if i != mine]
                for a, b in [(others[0], others[1]), (others[0], others[2]), (others[1], others[2])]:
                    out.append(Clue(f"{people[p]} ne vit ni à {cats[0][1][a][0]} ni à {cats[0][1][b][0]}.",
                                    lambda s, p=p, a=a, b=b: s[0][p] not in (a, b)))
    # la commune (un village de la commune, ou pas)
    villages = [name for name, _ in cats[0][1]]
    for p in range(n):
        home = communes[villages[sol[0][p]]]
        inside = {i for i, v in enumerate(villages) if communes[v] == home}
        out.append(Clue(f"{people[p]} vit dans la commune {de(home)}.", lambda s, p=p, ins=frozenset(inside): s[0][p] in ins,
                        direct=len(inside) == 1))
        for other in sorted({communes[v] for v in villages} - {home}):
            outside = frozenset(i for i, v in enumerate(villages) if communes[v] == other)
            out.append(Clue(f"{people[p]} ne vit pas dans la commune {de(other)}.", lambda s, p=p, o=outside: s[0][p] not in o))
    # entre deux catégories : « la personne qui vit à X va à la pêche »
    for c1 in range(len(cats)):
        for c2 in range(c1 + 1, len(cats)):
            for p in range(n):
                i1, i2 = sol[c1][p], sol[c2][p]
                subject = who(c1, i1)
                out.append(Clue(f"{subject[0].upper()}{subject[1:]} {does(c2, i2)}.",
                                lambda s, c1=c1, c2=c2, i1=i1, i2=i2: s[c2][s[c1].index(i1)] == i2))
                for j in range(n):
                    if j != i2:
                        out.append(Clue(f"{subject[0].upper()}{subject[1:]} {does(c2, j, neg=True)}.",
                                        lambda s, c1=c1, c2=c2, i1=i1, j=j: s[c2][s[c1].index(i1)] != j))
    return out


def make(kind: Kind, rng: random.Random) -> Puzzle:
    n = kind.people
    people = rng.sample(NAMES, n)
    villages = _pick_villages(n, rng)
    cats: list[tuple[str, list[tuple[str, str]]]] = [("Village", [(v, v) for v in villages]),
                                                     ("Activité", rng.sample(ACTIVITIES, n))]
    if kind.fruits:
        cats.append(("Fruit", rng.sample(FRUITS, n)))
    perms = list(permutations(range(n)))
    sol: Solution = tuple(rng.choice(perms) for _ in cats)
    every = list(product(perms, repeat=len(cats)))
    pool = _clues(people, cats, VILLAGES, sol)
    rng.shuffle(pool)
    pool.sort(key=lambda c: c.direct)  # les indirects d'abord, les directs en dernier recours

    chosen: list[Clue] = []
    left = every
    directs = 0
    for clue in pool:
        if len(left) == 1:
            break
        if clue.direct and directs >= kind.direct:
            continue
        kept = [s for s in left if clue.test(s)]
        if len(kept) < len(left):
            chosen.append(clue)
            directs += clue.direct
            left = kept
    if len(left) != 1:  # trop peu d'indices permis : on s'autorise un indice direct de plus
        for clue in pool:
            kept = [s for s in left if clue.test(s)]
            if len(kept) < len(left):
                chosen.append(clue)
                left = kept
            if len(left) == 1:
                break
    # retirer les indices devenus inutiles (on garde l'ordre de tirage)
    for clue in list(chosen):
        rest = [c for c in chosen if c is not clue]
        if sum(all(c.test(s) for c in rest) for s in every) == 1:
            chosen = rest
    rng.shuffle(chosen)
    return Puzzle(kind, people, [(label, [name for name, _ in items]) for label, items in cats],
                  {v: VILLAGES[v] for v in villages}, [c.text for c in chosen], sol)


def solutions(puzzle: Puzzle) -> int:
    """Le nombre de répartitions qui respectent tous les indices (pour les tests : doit valoir 1)."""
    n = len(puzzle.people)
    cats: list[tuple[str, list[tuple[str, str]]]] = []
    lookup = {**{a: v for a, v in ACTIVITIES}, **{a: v for a, v in FRUITS}}
    for i, (label, items) in enumerate(puzzle.categories):
        cats.append((label, [(x, x if i == 0 else lookup[x]) for x in items]))
    every = list(product(list(permutations(range(n))), repeat=len(cats)))
    texts = set(puzzle.clues)
    # on retrouve chaque indice parmi tous ceux qu'on sait écrire, pour n'importe quelle solution
    tests: dict[str, Callable[[Solution], bool]] = {}
    for s in every:
        for c in _clues(puzzle.people, cats, puzzle.communes, s):
            if c.text in texts and c.text not in tests:
                tests[c.text] = c.test
        if len(tests) == len(texts):
            break
    assert len(tests) == len(texts), "indice inconnu"
    return sum(all(t(s) for t in tests.values()) for s in every)


@lru_cache(maxsize=64)
def of_the_day(day: str, key: str) -> Puzzle:
    """Le village mystère du jour pour ce niveau : le même pour tout le monde ce jour-là."""
    seed = int(hashlib.sha256(f"anliquiz:{day}:{key}".encode()).hexdigest()[:12], 16)
    return make(KINDS[key], random.Random(seed))
