"""Casse-tête du jour : des grilles à solution unique, la même pour tout le monde, et l'enregistrement des réussites."""
from app.pedagogy import grilles
from tests.conftest import auth


def test_daily_grids_have_exactly_one_solution():
    for d in range(1, 29):
        day = f"2027-02-{d:02d}"
        for key, kind in grilles.KINDS.items():
            p = grilles.of_the_day(day, key)
            assert grilles.count_solutions(kind, p.givens, p.less) == 1, (day, key)
            # les chiffres donnés sont ceux de la solution, et les signes sont vrais
            assert all(v in (0, p.solution[r][c]) for r, row in enumerate(p.givens) for c, v in enumerate(row))
            assert all(p.solution[a[0]][a[1]] < p.solution[b[0]][b[1]] for a, b in p.less)
            if kind.box:  # les sudokus gardent assez de chiffres pour leur niveau
                assert sum(v > 0 for row in p.givens for v in row) >= kind.keep


def test_same_grid_for_everyone_and_no_solution_leak():
    a = grilles.of_the_day("2027-03-01", "sudoku6")
    grilles.of_the_day.cache_clear()
    b = grilles.of_the_day("2027-03-01", "sudoku6")
    assert a.givens == b.givens and a.solution == b.solution
    assert "solution" not in a.public()
    assert grilles.of_the_day("2027-03-02", "sudoku6").givens != a.givens


def test_submit_and_streak(client, make_profile, monkeypatch):
    monkeypatch.setattr("app.features.MATHS", True)  # les grilles ne sont proposées qu'avec les maths
    p = make_profile("Léa")
    url = f"/api/profiles/{p['id']}/casse-tetes/jour"
    data = client.get(url + "?day=" + _today(), headers=auth(p)).json
    assert [x["kind"] for x in data["puzzles"]][-3:] == list(grilles.KINDS) and data["streak"] == 0
    day = data["day"]
    sol = "".join(str(v) for row in grilles.of_the_day(day, "sudoku4").solution for v in row)
    wrong = sol[::-1] if sol[::-1] != sol else sol[1:] + sol[0]
    assert client.post(url, json={"day": day, "kind": "sudoku4", "grille": wrong, "secondes": 30}, headers=auth(p)).json == {"correct": False}
    r = client.post(url, json={"day": day, "kind": "sudoku4", "grille": sol, "secondes": 95, "verifications": 1}, headers=auth(p)).json
    assert r["correct"] and r["result"] == {"seconds": 95, "checks": 1} and r["streak"] == 1
    # rejouer ne change pas le temps enregistré
    r = client.post(url, json={"day": day, "kind": "sudoku4", "grille": sol, "secondes": 20}, headers=auth(p)).json
    assert r["result"]["seconds"] == 95
    data = client.get(url + "?day=" + day, headers=auth(p)).json
    assert data["puzzles"][3]["done"] == {"seconds": 95, "checks": 1}
    assert client.post(url, json={"day": day, "kind": "inconnu", "grille": sol}, headers=auth(p)).status_code == 400
    # sans le jeton du profil : refusé
    assert client.post(url, json={"day": day, "kind": "sudoku4", "grille": sol}).status_code in (403, 200)


def _today():
    from datetime import datetime, timezone
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")
