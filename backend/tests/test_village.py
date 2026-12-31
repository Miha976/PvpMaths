"""Le village mystère : indices vrais, une seule solution, communes réelles, API du casse-tête du jour."""
import random
from datetime import date, timedelta

import pytest

from app.pedagogy import village
from app.pedagogy.village import KINDS, VILLAGES, make, of_the_day, solutions

from .conftest import auth

DAYS = [(date(2027, 1, 1) + timedelta(days=i)).isoformat() for i in range(20)]


@pytest.mark.parametrize("key", list(KINDS))
def test_every_puzzle_has_exactly_one_solution(key):
    for day in DAYS:
        p = of_the_day(day, key)
        assert solutions(p) == 1, (day, p.clues)


@pytest.mark.parametrize("key", list(KINDS))
def test_no_clue_is_useless(key):
    rng = random.Random(key)
    for _ in range(6):
        p = make(KINDS[key], rng)
        for i in range(len(p.clues)):
            fewer = village.Puzzle(p.kind, p.people, p.categories, p.communes, p.clues[:i] + p.clues[i + 1:], p.solution)
            assert solutions(fewer) > 1, p.clues[i]


def test_the_puzzles_get_harder():
    sizes = {k: [len(of_the_day(d, k).clues) for d in DAYS] for k in KINDS}
    mean = {k: sum(v) / len(v) for k, v in sizes.items()}
    assert mean["village3"] < mean["village4"] < mean["village4f"]
    # au niveau difficile, au plus un indice direct (« X vit à Y »), donné seulement s'il le faut
    for d in DAYS:
        p = of_the_day(d, "village4f")
        direct = [c for c in p.clues if any(c == f"{who} vit à {v}." for who in p.people for v in p.categories[0][1])]
        assert len(direct) <= 1


def test_villages_and_communes_are_real():
    for d in DAYS:
        p = of_the_day(d, "village4")
        names = p.categories[0][1]
        assert len(set(names)) == 4 and all(VILLAGES[v] == p.communes[v] for v in names)
        assert all(not any(ch.isdigit() for ch in v) for v in names)
        for c in p.clues:
            assert "commune de A" not in c and "commune de O" not in c  # « d’Acoua », « d’Ouangani »


def test_same_puzzle_for_everyone_and_no_solution_sent():
    a = of_the_day("2027-05-01", "village4f")
    of_the_day.cache_clear()
    b = of_the_day("2027-05-01", "village4f")
    assert a.clues == b.clues and a.answer() == b.answer()
    pub = a.public()
    assert pub["type"] == "village" and "solution" not in pub and a.answer() not in str(pub)
    assert len(pub["villages"]) == 4 and len(pub["categories"]) == 3


def test_the_daily_puzzles_are_the_mystery_villages(client, make_profile):
    p = make_profile("Anli")
    url = f"/api/profiles/{p['id']}/casse-tetes/jour"
    data = client.get(url + "?day=2027-02-03", headers=auth(p)).json
    assert [x["kind"] for x in data["puzzles"]] == list(KINDS)
    day = data["day"]
    sol = of_the_day(day, "village4").answer()
    wrong = sol[1:] + sol[0]
    assert client.post(url, json={"day": day, "kind": "village4", "grille": wrong, "secondes": 30}, headers=auth(p)).json == {"correct": False}
    r = client.post(url, json={"day": day, "kind": "village4", "grille": sol, "secondes": 80, "verifications": 1}, headers=auth(p)).json
    assert r["correct"] and r["result"] == {"seconds": 80, "checks": 1} and r["streak"] == 1
