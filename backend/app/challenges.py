"""Les défis entre amis : une régate sur les mêmes questions, en même temps ou chacun à son heure.

1. Je défie un ami sur une notion (mêmes réglages qu'un duel). Les questions sont tirées une fois pour toutes.
2. Chacun joue sa course quand il veut, même en même temps : l'ami peut rejoindre pendant que je joue.
   Le serveur chronomètre chaque question (le minuteur part quand il l'envoie).
3. Le bateau de l'autre navigue à côté du mien : pour chaque question qu'il a déjà jouée, on sait s'il avait
   juste et en combien de temps, et son bateau avance à ce moment-là de ma question (son « fantôme »).
   S'il joue en même temps, ses réponses arrivent au fur et à mesure.
4. Comme à la régate : le plus de bonnes réponses gagne, les points (rapidité, série) départagent.

Un défi reste ouvert DAYS_OPEN jours après sa création. Les deux gagnent de l'XP ; le gagnant un bonus.
"""
from __future__ import annotations

import json
import random
import time
from collections import deque
from datetime import datetime, timedelta, timezone
from typing import Any

from .db import Database, now_iso
from .friends import FriendError
from .pedagogy.generators import Question, check_answer
from .realtime.rooms import points, round_question, sanitize_settings

DAYS_OPEN = 7
GRACE_S = 1.0          # tolérance réseau sur le temps de réponse
MAX_SENT_OPEN = 10     # défis envoyés qui attendent une réponse
MAX_PER_FRIEND = 3     # … dont au plus 3 au même ami
XP_PER_CORRECT = 5
XP_WIN = 20


def now() -> float:
    """L'horloge du chrono (remplacée dans les tests)."""
    return time.time()


def _limit(settings: dict[str, Any], question: dict[str, Any]) -> float:
    """Le temps d'une question du défi : le sien (time_s), ou le réglage unique des défis plus anciens."""
    return float(question.get("time_s") or settings.get("roundTime") or 20)


class ChallengeMixin:
    """Mélangé à `Repository`."""

    db: Database

    # ------------------------------------------------------------- création
    def create_challenge(self, pid: int, friend: int, raw: dict[str, Any] | None,
                         rng: random.Random | None = None) -> dict[str, Any]:
        if not self.are_friends(pid, friend):
            raise FriendError("On ne peut défier que ses amis.")
        self._cleanup_challenges()
        open_rows = self.db.query("SELECT to_id FROM challenges WHERE from_id = ? AND to_done_at IS NULL", (pid,))
        if len(open_rows) >= MAX_SENT_OPEN:
            raise FriendError("Tu as déjà beaucoup de défis en cours. Attends qu'on te réponde !")
        if sum(1 for r in open_rows if r["to_id"] == friend) >= MAX_PER_FRIEND:
            raise FriendError("Ton ami a déjà 3 défis de toi à relever. Laisse-lui le temps de jouer !")
        settings = {**sanitize_settings(raw), "mode": "duel", "island": None}
        rng = rng or random.Random()
        recent: deque = deque(maxlen=60)
        questions = [round_question(settings, rng, recent).to_dict() for _ in range(settings["rounds"])]
        cid = self.db.insert(
            "INSERT INTO challenges (from_id, to_id, settings, questions, created_at) VALUES (?, ?, ?, ?, ?)",
            (pid, friend, json.dumps(settings), json.dumps(questions), now_iso()))
        return self.challenge(pid, cid)

    def _cleanup_challenges(self) -> None:
        """Les défis que personne n'a finis disparaissent au bout de DAYS_OPEN jours."""
        cutoff = (datetime.now(timezone.utc) - timedelta(days=DAYS_OPEN)).strftime("%Y-%m-%dT%H:%M:%S")
        self.db.execute("DELETE FROM challenges WHERE from_done_at IS NULL AND to_done_at IS NULL AND created_at < ?",
                        (cutoff,))

    # -------------------------------------------------------------- lecture
    def _challenge_row(self, pid: int, cid: int) -> tuple[dict[str, Any], str]:
        row = self.db.one("SELECT * FROM challenges WHERE id = ?", (cid,))
        if not row or pid not in (row["from_id"], row["to_id"]):
            raise FriendError("Ce défi n'existe pas.")
        return row, ("from" if row["from_id"] == pid else "to")

    @staticmethod
    def _run(row: dict[str, Any], role: str) -> dict[str, Any]:
        raw = row[f"{role}_run"]
        return json.loads(raw) if raw else {"served": {}, "answers": []}

    @staticmethod
    def _expired(row: dict[str, Any]) -> bool:
        if row["from_done_at"] and row["to_done_at"]:
            return False
        sent = datetime.strptime(row["created_at"], "%Y-%m-%dT%H:%M:%S").replace(tzinfo=timezone.utc)
        return datetime.now(timezone.utc) - sent > timedelta(days=DAYS_OPEN)

    @staticmethod
    def _live(row: dict[str, Any], role: str, run: dict[str, Any]) -> bool:
        """En train de jouer : une question lui a été envoyée il y a peu, et sa course n'est pas finie."""
        if row[f"{role}_done_at"] or not run["served"]:
            return False
        questions = json.loads(row["questions"])
        i = min(len(run["answers"]), len(questions) - 1)
        limit = _limit(json.loads(row["settings"]), questions[i])
        return now() - max(run["served"].values()) < limit + 15

    @staticmethod
    def _totals(run: dict[str, Any]) -> dict[str, int]:
        answers = run["answers"]
        return {"correct": sum(1 for a in answers if a["correct"]), "score": sum(a["gained"] for a in answers),
                "answered": len(answers)}

    def _result(self, row: dict[str, Any]) -> list[dict[str, Any]] | None:
        """Le classement, une fois les deux courses finies (même règle que la régate)."""
        if not (row["from_done_at"] and row["to_done_at"]):
            return None
        out = []
        for role in ("from", "to"):
            p = self.get_basic(row[f"{role}_id"]) or {"id": row[f"{role}_id"], "pseudo": "?", "avatar": "❓"}
            out.append({**p, **self._totals(self._run(row, role))})
        a, b = ((r["correct"], r["score"]) for r in out)
        for r, mine, other in ((out[0], a, b), (out[1], b, a)):
            r["winner"] = mine > other and mine[0] > 0
        return sorted(out, key=lambda r: (r["correct"], r["score"]), reverse=True)

    def _status(self, row: dict[str, Any], role: str) -> str:
        if row["from_done_at"] and row["to_done_at"]:
            return "termine"
        if self._expired(row):
            return "expire"
        if row[f"{role}_done_at"]:
            return "en_attente"      # j'ai fini, l'autre pas encore
        # pas encore fini : j'ai lancé le défi (à terminer) ou on me l'a lancé (à relever)
        return "a_terminer" if role == "from" else "a_relever"

    def _summary(self, pid: int, row: dict[str, Any], role: str) -> dict[str, Any]:
        other_role = "to" if role == "from" else "from"
        settings = json.loads(row["settings"])
        result = self._result(row)
        me = next((r for r in result or [] if r["id"] == pid), None)
        return {
            "id": row["id"], "statut": self._status(row, role), "role": role,
            "ami": self.get_basic(row[f"{other_role}_id"]),
            "reglages": settings, "creeLe": row["created_at"],
            "gagne": bool(me and me["winner"]),
            "egalite": bool(result and not any(r["winner"] for r in result)),
            # le résultat est « nouveau » pour celui qui a fini le premier (l'autre l'a vu en finissant),
            # tant qu'il ne l'a pas regardé
            "nouveau": bool(row["from_done_at"] and row["to_done_at"]) and not row[f"{role}_seen"],
            # l'ami est en train de jouer ce défi, là, maintenant
            "enDirect": self._live(row, other_role, self._run(row, other_role)),
        }


    def challenges(self, pid: int) -> dict[str, list[dict[str, Any]]]:
        """Mes défis, rangés : à relever, à terminer, en attente, et les derniers résultats."""
        self._cleanup_challenges()
        rows = self.db.query(
            "SELECT * FROM challenges WHERE from_id = ? OR to_id = ? ORDER BY id DESC",
            (pid, pid))
        out: dict[str, list[dict[str, Any]]] = {"a_relever": [], "a_terminer": [], "en_attente": [], "resultats": []}
        for row in rows:
            role = "from" if row["from_id"] == pid else "to"
            s = self._summary(pid, row, role)
            if s["ami"] is None:
                continue
            if s["statut"] in ("termine", "expire"):
                if len(out["resultats"]) < 10:
                    out["resultats"].append(s)
            else:
                out[s["statut"]].append(s)
        return out

    def challenge(self, pid: int, cid: int) -> dict[str, Any]:
        """Un défi : mon avancement, la course de l'autre (jusqu'où il en est), le classement (si tout est joué)."""
        row, role = self._challenge_row(pid, cid)
        other_role = "to" if role == "from" else "from"
        run, other = self._run(row, role), self._run(row, other_role)
        summary = self._summary(pid, row, role)
        if summary["nouveau"]:
            self.db.execute(f"UPDATE challenges SET {role}_seen = 1 WHERE id = ?", (cid,))
        return {
            **summary,
            "total": len(json.loads(row["questions"])),
            "moi": {**self._totals(run), "fini": bool(row[f"{role}_done_at"])},
            # la course de l'autre, question par question : juste ou pas, et en combien de temps
            # (son bateau avance à ce moment de ma question). Partielle s'il n'a pas fini, vide s'il n'a pas commencé.
            "fantome": [{"correct": a["correct"], "ms": a["ms"]} for a in other["answers"]],
            "adversaire": {"fini": bool(row[f"{other_role}_done_at"]), "enDirect": summary["enDirect"],
                           "answered": len(other["answers"])},
            "classement": self._result(row),
        }

    # -------------------------------------------------------------- partie
    def _save_run(self, cid: int, role: str, run: dict[str, Any]) -> None:
        self.db.execute(f"UPDATE challenges SET {role}_run = ? WHERE id = ?", (json.dumps(run), cid))

    def _miss_expired(self, run: dict[str, Any], limit_s: float) -> None:
        """Une question envoyée et restée sans réponse trop longtemps compte comme ratée."""
        i = len(run["answers"])
        served = run["served"].get(str(i))
        if served is not None and now() - served > limit_s + GRACE_S:
            run["answers"].append({"answer": None, "correct": False, "ms": int(limit_s * 1000), "gained": 0})

    def challenge_question(self, pid: int, cid: int) -> dict[str, Any]:
        """La question en cours de ma course (le chrono part au premier envoi, pas à chaque rechargement)."""
        row, role = self._challenge_row(pid, cid)
        if row[f"{role}_done_at"] or self._expired(row):
            raise FriendError("Cette course est terminée.")
        settings = json.loads(row["settings"])
        questions = json.loads(row["questions"])
        run = self._run(row, role)
        i = len(run["answers"])
        if i < len(questions):
            limit = _limit(settings, questions[i])
            self._miss_expired(run, limit)
            i = len(run["answers"])
        if i >= len(questions):
            self._save_run(cid, role, run)
            return self._finish_run(pid, cid, role) | {"fin": True}
        if str(i) not in run["served"]:
            run["served"][str(i)] = now()
        self._save_run(cid, role, run)
        q = Question.from_dict(questions[i])
        remaining = max(0, int((limit - (now() - run["served"][str(i)])) * 1000))
        return {"index": i, "total": len(questions), "question": q.public(), "durationMs": int(limit * 1000),
                "remainingMs": remaining, "fin": False}

    def challenge_answer(self, pid: int, cid: int, index: Any, raw: Any) -> dict[str, Any]:
        row, role = self._challenge_row(pid, cid)
        if row[f"{role}_done_at"]:
            raise FriendError("Cette course est terminée.")
        settings = json.loads(row["settings"])
        questions = json.loads(row["questions"])
        run = self._run(row, role)
        try:
            index = int(index)
        except (TypeError, ValueError):
            raise FriendError("Question inconnue.")
        if index != len(run["answers"]) or str(index) not in run["served"]:
            raise FriendError("Ce n'est pas la question en cours.")
        limit = _limit(settings, questions[index])
        q = Question.from_dict(questions[index])
        elapsed = now() - run["served"][str(index)]
        late = elapsed > limit + GRACE_S
        given = None if raw is None or late else str(raw)[:20]
        ok = given is not None and check_answer(q, given)
        streak = 0
        for a in reversed(run["answers"]):
            if not a["correct"]:
                break
            streak += 1
        gained = points(1 - elapsed / limit, streak + 1) if ok else 0
        run["answers"].append({"answer": given, "correct": ok, "ms": int(min(elapsed, limit) * 1000), "gained": gained})
        self._save_run(cid, role, run)
        last = len(run["answers"]) >= len(questions)
        out = {"index": index, "correct": ok, "late": late, "gained": gained, "expected": q.expected_label(),
               "unit": None if q.choices else q.unit, "explanation": q.explanation, "fin": last}
        if last:
            out |= self._finish_run(pid, cid, role)
        return out

    def _finish_run(self, pid: int, cid: int, role: str) -> dict[str, Any]:
        """Fin de ma course : XP, cahier d'erreurs, historique ; si l'autre avait joué, le classement."""
        row = self.db.one("SELECT * FROM challenges WHERE id = ?", (cid,))
        if not row[f"{role}_done_at"]:
            self.db.execute(f"UPDATE challenges SET {role}_done_at = ? WHERE id = ?", (now_iso(), cid))
            run = self._run(row, role)
            totals = self._totals(run)
            settings = json.loads(row["settings"])
            questions = json.loads(row["questions"])
            self.add_xp(pid, XP_PER_CORRECT * totals["correct"])
            self.add_activity(pid, "defi", settings["skill"], len(questions), totals["correct"], totals["score"])
            for a, q in list(zip(run["answers"], questions))[:20]:
                if not a["correct"]:
                    self.add_mistake(pid, Question.from_dict(q), a["answer"] or "")
            row = self.db.one("SELECT * FROM challenges WHERE id = ?", (cid,))
            result = self._result(row)
            if result:  # les deux ont joué : c'est un duel comme un autre (et je vois le résultat en finissant)
                self.db.execute(f"UPDATE challenges SET {role}_seen = 1 WHERE id = ?", (cid,))
                for r in result:
                    self.record_duel(r["id"], r["winner"])
                    if r["winner"]:
                        self.add_xp(r["id"], XP_WIN)
        row = self.db.one("SELECT * FROM challenges WHERE id = ?", (cid,))
        return {"classement": self._result(row), "statut": self._status(row, role)}
