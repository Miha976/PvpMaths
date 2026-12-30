"""Le casse-tête du jour : trois grilles par jour (pedagogy/grilles.py), sans chrono imposé.

On enregistre la première réussite de chaque grille : le temps mis (mesuré par l'appareil : c'est un jeu sans enjeu,
on ne se défie que soi-même et ses amis) et le nombre de vérifications ratées. La série compte les jours d'affilée
avec au moins une grille réussie.
"""
from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any

from .db import Database, now_iso
from .pedagogy import grilles

MAX_SECONDS = 24 * 3600


class PuzzleError(ValueError):
    pass


class PuzzleMixin:
    """Mélangé à `Repository`."""

    db: Database

    def puzzles_of_day(self, pid: int | None, day: str) -> dict[str, Any]:
        done = {}
        if pid is not None:
            rows = self.db.query("SELECT kind, seconds, checks FROM daily_puzzles WHERE profile_id = ? AND day = ?", (pid, day))
            done = {r["kind"]: {"seconds": r["seconds"], "checks": r["checks"]} for r in rows}
        puzzles = [grilles.of_the_day(day, key).public() | {"done": done.get(key)} for key in grilles.KINDS]
        return {"day": day, "puzzles": puzzles, "streak": self._puzzle_streak(pid, day) if pid is not None else 0}

    def submit_puzzle(self, pid: int, day: str, kind: Any, grid: Any, seconds: Any, checks: Any) -> dict[str, Any]:
        if kind not in grilles.KINDS:
            raise PuzzleError("Casse-tête inconnu.")
        try:
            seconds = max(1, min(MAX_SECONDS, int(seconds)))
            checks = max(0, min(999, int(checks)))
        except (TypeError, ValueError):
            raise PuzzleError("Temps ou vérifications invalides.")
        puzzle = grilles.of_the_day(day, kind)
        if not puzzle.check(str(grid)[:64]):
            return {"correct": False}
        # la première réussite compte (rejouer la grille ne change pas le temps)
        if not self.db.one("SELECT 1 FROM daily_puzzles WHERE profile_id = ? AND day = ? AND kind = ?", (pid, day, kind)):
            self.db.execute(
                "INSERT INTO daily_puzzles (profile_id, day, kind, seconds, checks, done_at) VALUES (?, ?, ?, ?, ?, ?)",
                (pid, day, kind, seconds, checks, now_iso()))
        row = self.db.one("SELECT seconds, checks FROM daily_puzzles WHERE profile_id = ? AND day = ? AND kind = ?", (pid, day, kind))
        return {"correct": True, "result": {"seconds": row["seconds"], "checks": row["checks"]},
                "streak": self._puzzle_streak(pid, day)}

    def _puzzle_streak(self, pid: int, day: str) -> int:
        days = {r["day"] for r in self.db.query("SELECT DISTINCT day FROM daily_puzzles WHERE profile_id = ?", (pid,))}
        d = datetime.strptime(day, "%Y-%m-%d")
        if d.strftime("%Y-%m-%d") not in days:  # pas encore joué aujourd'hui : la série d'hier tient toujours
            d -= timedelta(days=1)
        streak = 0
        while d.strftime("%Y-%m-%d") in days:
            streak += 1
            d -= timedelta(days=1)
        return streak
