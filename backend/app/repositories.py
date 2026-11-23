"""Accès aux données (profils, progression, erreurs, historique)."""
from __future__ import annotations

import json
import re
from typing import Any

from .db import Database
from .pedagogy.adaptive import SkillState, player_level
from .pedagogy.generators import SKILLS, Question

PSEUDO_RE = re.compile(r"^[\w\-\. ]{2,20}$", re.UNICODE)
AVATARS = ["🦊", "🐼", "🐯", "🐸", "🐙", "🦁", "🐢", "🦄", "🐬", "🦉", "🐝", "🚀"]


class ValidationError(ValueError):
    pass


class Repository:
    def __init__(self, db: Database):
        self.db = db

    # ------------------------------------------------------------------ profils
    def create_profile(self, pseudo: str, avatar: str | None = None) -> dict[str, Any]:
        pseudo = (pseudo or "").strip()
        if not PSEUDO_RE.match(pseudo):
            raise ValidationError("Le pseudo doit faire entre 2 et 20 caractères (lettres, chiffres, espaces, - _ .)")
        if self.db.one("SELECT id FROM profiles WHERE pseudo = ?", (pseudo,)):
            raise ValidationError("Ce pseudo est déjà pris.")
        avatar = avatar if avatar in AVATARS else AVATARS[0]
        pid = self.db.execute("INSERT INTO profiles (pseudo, avatar) VALUES (?, ?)", (pseudo, avatar))
        return self.get_profile(pid)

    def list_profiles(self) -> list[dict[str, Any]]:
        rows = self.db.query("SELECT id, pseudo, avatar, xp FROM profiles ORDER BY pseudo")
        return [{**dict(r), **player_level(r["xp"])} for r in rows]

    def profile_exists(self, pid: int) -> bool:
        return self.db.one("SELECT 1 FROM profiles WHERE id = ?", (pid,)) is not None

    def get_basic(self, pid: int) -> dict[str, Any] | None:
        row = self.db.one("SELECT id, pseudo, avatar FROM profiles WHERE id = ?", (pid,))
        return dict(row) if row else None

    def update_profile(self, pid: int, avatar: str | None) -> dict[str, Any] | None:
        if avatar in AVATARS:
            self.db.execute("UPDATE profiles SET avatar = ? WHERE id = ?", (avatar, pid))
        return self.get_profile(pid)

    def delete_profile(self, pid: int) -> None:
        self.db.execute("DELETE FROM profiles WHERE id = ?", (pid,))

    def get_profile(self, pid: int) -> dict[str, Any] | None:
        row = self.db.one("SELECT * FROM profiles WHERE id = ?", (pid,))
        if not row:
            return None
        profile = dict(row)
        skills = []
        for key, skill in SKILLS.items():
            st = self.get_skill_state(pid, key)
            skills.append({
                "key": key, "label": skill.label, "icon": skill.icon,
                "level": st.level, "mastered": st.mastered,
                "answered": st.answered, "correct": st.correct,
                "accuracy": round(100 * st.correct / st.answered) if st.answered else None,
            })
        open_mistakes = self.db.one(
            "SELECT COUNT(*) c FROM mistakes WHERE profile_id = ? AND resolved_at IS NULL", (pid,))["c"]
        resolved = self.db.one(
            "SELECT COUNT(*) c FROM mistakes WHERE profile_id = ? AND resolved_at IS NOT NULL", (pid,))["c"]
        history = [dict(r) for r in self.db.query(
            """SELECT date(created_at) day, SUM(answered) answered, SUM(correct) correct
               FROM activity WHERE profile_id = ? AND created_at >= datetime('now', '-13 days')
               GROUP BY day ORDER BY day""", (pid,))]
        totals = self.db.one(
            "SELECT COALESCE(SUM(answered),0) a, COALESCE(SUM(correct),0) c FROM activity WHERE profile_id = ?",
            (pid,))
        profile.update(player_level(profile["xp"]))
        profile["skills"] = skills
        profile["stars"] = sum(s["mastered"] for s in skills)
        profile["open_mistakes"] = open_mistakes
        profile["history"] = history
        profile["total_answered"], profile["total_correct"] = totals["a"], totals["c"]
        profile["badges"] = self._badges(profile, resolved)
        return profile

    @staticmethod
    def _badges(p: dict[str, Any], resolved: int) -> list[dict[str, Any]]:
        rules = [
            ("first", "🌱", "Premier pas", "Répondre à une première question", p["total_answered"] >= 1),
            ("hundred", "💯", "Centurion", "100 bonnes réponses", p["total_correct"] >= 100),
            ("streak10", "🔥", "En feu", "10 bonnes réponses d'affilée", p["best_streak"] >= 10),
            ("flash", "⚡", "Éclair", "20 points au défi chrono", p["chrono_best"] >= 20),
            ("duel", "⚔️", "Duelliste", "Gagner un duel", p["duels_won"] >= 1),
            ("champion", "🏆", "Champion", "Gagner 10 duels", p["duels_won"] >= 10),
            ("stars", "⭐", "Étoile montante", "Gagner 5 étoiles", p["stars"] >= 5),
            ("expert", "🎓", "Expert", "Maîtriser une compétence (5 étoiles)",
             any(s["mastered"] >= 5 for s in p["skills"])),
            ("clean", "📒", "Cahier propre", "Corriger 10 erreurs", resolved >= 10),
        ]
        return [{"key": k, "icon": i, "label": l, "description": d, "earned": bool(e)} for k, i, l, d, e in rules]

    def add_xp(self, pid: int, xp: int) -> None:
        self.db.execute("UPDATE profiles SET xp = xp + ? WHERE id = ?", (xp, pid))

    def update_best_streak(self, pid: int, streak: int) -> None:
        self.db.execute("UPDATE profiles SET best_streak = MAX(best_streak, ?) WHERE id = ?", (streak, pid))

    def update_chrono_best(self, pid: int, score: int) -> bool:
        row = self.db.one("SELECT chrono_best FROM profiles WHERE id = ?", (pid,))
        if row and score > row["chrono_best"]:
            self.db.execute("UPDATE profiles SET chrono_best = ? WHERE id = ?", (score, pid))
            return True
        return False

    def record_duel(self, pid: int, won: bool) -> None:
        self.db.execute(
            "UPDATE profiles SET duels_played = duels_played + 1, duels_won = duels_won + ? WHERE id = ?",
            (1 if won else 0, pid))

    # -------------------------------------------------------------- progression
    def get_skill_state(self, pid: int, skill: str) -> SkillState:
        row = self.db.one("SELECT * FROM skill_progress WHERE profile_id = ? AND skill = ?", (pid, skill))
        if not row:
            return SkillState()
        return SkillState(row["level"], row["streak"], row["recent"], row["answered"], row["correct"], row["mastered"])

    def save_skill_state(self, pid: int, skill: str, st: SkillState) -> None:
        self.db.execute(
            """INSERT INTO skill_progress (profile_id, skill, level, streak, recent, answered, correct, mastered)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT(profile_id, skill) DO UPDATE SET
                 level=excluded.level, streak=excluded.streak, recent=excluded.recent,
                 answered=excluded.answered, correct=excluded.correct, mastered=excluded.mastered""",
            (pid, skill, st.level, st.streak, st.recent, st.answered, st.correct, st.mastered))

    # ---------------------------------------------------------- cahier d'erreurs
    def add_mistake(self, pid: int, q: Question, given: Any) -> None:
        self.db.execute(
            "INSERT INTO mistakes (profile_id, skill, level, question_json, given_answer) VALUES (?, ?, ?, ?, ?)",
            (pid, q.skill, q.level, json.dumps(q.to_dict(), ensure_ascii=False), None if given is None else str(given)))

    def open_mistakes(self, pid: int, limit: int = 20) -> list[tuple[int, Question]]:
        rows = self.db.query(
            """SELECT id, question_json FROM mistakes WHERE profile_id = ? AND resolved_at IS NULL
               ORDER BY created_at, id LIMIT ?""", (pid, limit))
        return [(r["id"], Question.from_dict(json.loads(r["question_json"]))) for r in rows]

    def resolve_mistake(self, mistake_id: int) -> None:
        self.db.execute("UPDATE mistakes SET resolved_at = datetime('now') WHERE id = ?", (mistake_id,))

    # ------------------------------------------------------------- historique
    def add_activity(self, pid: int, mode: str, skill: str | None, answered: int, correct: int, score: int = 0) -> None:
        if answered <= 0 and score <= 0:
            return
        self.db.execute(
            "INSERT INTO activity (profile_id, mode, skill, answered, correct, score) VALUES (?, ?, ?, ?, ?, ?)",
            (pid, mode, skill, answered, correct, score))
