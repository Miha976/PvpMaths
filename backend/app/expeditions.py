"""L'Île Oubliée à deux : une expédition avec un ami.

Odile l'a écrit : « Elle s'ouvre quand on arrive ensemble. » Celui dont l'île est sortie du brouillard
(le capitaine) invite un ami (le matelot). Ils jouent la grande énigme finale chacun sur son appareil,
à tour de rôle : le capitaine répond aux étapes 1, 3, 5, le matelot aux étapes 2, 4, 6. Celui qui attend
voit la même étape et peut aider (à voix haute, ou par message) ; il voit ensuite la correction.
Les deux appareils se mettent à jour en interrogeant le serveur.

À l'arrivée, chacun gagne l'XP de la finale. L'île est « trouvée » (or, badge, page du journal) pour chaque
joueur dont la carte d'Odile est complète et qui ne l'avait pas encore trouvée : un matelot qui n'en est pas
encore là a vu l'île, mais sa propre carte reste à finir.
"""
from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from typing import Any

from .db import Database, now_iso
from .friends import FriendError
from .pedagogy import ile_oubliee

HOURS_OPEN = 24  # une expédition qui n'avance plus disparaît au bout d'un jour


class ExpeditionMixin:
    """Mélangé à `Repository`."""

    db: Database

    def _cleanup_expeditions(self) -> None:
        cutoff = (datetime.now(timezone.utc) - timedelta(hours=HOURS_OPEN)).strftime("%Y-%m-%dT%H:%M:%S")
        self.db.execute("DELETE FROM expeditions WHERE solved_at IS NULL AND updated_at < ?", (cutoff,))

    def create_expedition(self, pid: int, friend: int) -> dict[str, Any]:
        if not self.are_friends(pid, friend):
            raise FriendError("On ne peut partir qu'avec un ami.")
        if not ile_oubliee.conditions(self.enigma_progress(pid))["ouverte"]:
            raise FriendError("L'Île Oubliée est encore dans le brouillard pour toi : il faut toute la carte "
                              "d'Odile et les cinq secrets.")
        self._cleanup_expeditions()
        # une seule expédition en cours à la fois : la nouvelle remplace l'ancienne
        self.db.execute("DELETE FROM expeditions WHERE host_id = ? AND solved_at IS NULL", (pid,))
        at = now_iso()
        xid = self.db.insert(
            "INSERT INTO expeditions (host_id, guest_id, created_at, updated_at) VALUES (?, ?, ?, ?)",
            (pid, friend, at, at))
        return self.expedition(pid, xid)

    def _expedition_row(self, pid: int, xid: int) -> tuple[dict[str, Any], str]:
        row = self.db.one("SELECT * FROM expeditions WHERE id = ?", (xid,))
        if not row or pid not in (row["host_id"], row["guest_id"]):
            raise FriendError("Cette expédition n'existe plus.")
        return row, ("capitaine" if row["host_id"] == pid else "matelot")

    @staticmethod
    def _turn(step: int) -> str:
        return "capitaine" if step % 2 == 0 else "matelot"

    def expedition(self, pid: int, xid: int) -> dict[str, Any]:
        row, role = self._expedition_row(pid, xid)
        if role == "matelot" and not row["joined_at"]:
            # le matelot ouvre l'invitation : il est à bord
            at = now_iso()
            self.db.execute("UPDATE expeditions SET joined_at = ?, updated_at = ? WHERE id = ?", (at, at, xid))
            row = {**row, "joined_at": at}
        solved = bool(row["solved_at"])
        n = len(ile_oubliee.FINALE.etapes)
        detail = ile_oubliee.detail(None)
        return {
            "id": row["id"], "role": role,
            "capitaine": self._card(row["host_id"]), "matelot": self._card(row["guest_id"]),
            "aBord": bool(row["joined_at"]),
            "etape": n if solved else row["step"], "essais": row["misses"],
            "tour": None if solved else self._turn(row["step"]),
            "dernier": json.loads(row["last"]) if row["last"] else None,
            "resolue": solved,
            "recompense": ile_oubliee.reward() if solved else None,
            # ce que j'ai gagné à l'arrivée : l'or et le badge seulement si l'île était sortie du brouillard pour moi
            "gain": (json.loads(row["gains"]).get(role) if row["gains"] else None) if solved else None,
            "finale": {k: detail[k] for k in ("titre", "icone", "arrivee", "coco", "etapes")},
        }

    def expeditions(self, pid: int) -> list[dict[str, Any]]:
        """Les expéditions en cours où je suis (invitations comprises), les plus récentes d'abord."""
        self._cleanup_expeditions()
        rows = self.db.query(
            "SELECT * FROM expeditions WHERE (host_id = ? OR guest_id = ?) AND solved_at IS NULL ORDER BY id DESC",
            (pid, pid))
        out = []
        for r in rows:
            role = "capitaine" if r["host_id"] == pid else "matelot"
            other = self._card(r["guest_id"] if role == "capitaine" else r["host_id"])
            if other:
                out.append({"id": r["id"], "role": role, "ami": other, "aBord": bool(r["joined_at"]),
                            "etape": r["step"], "tour": self._turn(r["step"])})
        return out

    def expedition_answer(self, pid: int, xid: int, index: Any, raw: Any) -> dict[str, Any]:
        row, role = self._expedition_row(pid, xid)
        if row["solved_at"]:
            raise FriendError("L'expédition est déjà arrivée.")
        if not row["joined_at"]:
            raise FriendError("Attends que ton ami monte à bord.")
        if self._turn(row["step"]) != role:
            raise FriendError("C'est au tour de ton ami de répondre. Aide-le !")
        try:
            result, p = ile_oubliee.answer({"step": row["step"], "misses": row["misses"], "solved_at": None},
                                           int(index), raw)
        except (TypeError, ValueError) as err:
            raise FriendError(str(err) or "Réponse invalide.") from err
        at = now_iso()
        last = {**result, "par": role, "reponse": None if raw is None else str(raw)}
        last.pop("recompense", None)
        self.db.execute(
            "UPDATE expeditions SET step = ?, misses = ?, last = ?, updated_at = ?, solved_at = ? WHERE id = ?",
            (p["step"], p["misses"], json.dumps(last, ensure_ascii=False), at, at if p["solved_at"] else None, xid))
        if p["solved_at"]:
            gains = {"capitaine": self._expedition_reward(row["host_id"]),
                     "matelot": self._expedition_reward(row["guest_id"])}
            self.db.execute("UPDATE expeditions SET gains = ? WHERE id = ?", (json.dumps(gains), xid))
        return {**result, "par": role}

    def _expedition_reward(self, pid: int) -> dict[str, Any]:
        """XP pour chacun ; l'île trouvée (or, badge) si elle était sortie du brouillard et pas encore trouvée."""
        f = ile_oubliee.FINALE
        self.add_xp(pid, f.xp)
        c = ile_oubliee.conditions(self.enigma_progress(pid))
        found = c["ouverte"] and not c["resolue"]
        if found:
            self.save_enigma_progress(pid, ile_oubliee.FINALE_ID, len(f.etapes), 0, True)
            self.add_gold(pid, f.gold)
        return {"xp": f.xp, "or": f.gold if found else 0, "trouvee": found, "dejaTrouvee": c["resolue"]}

    def cancel_expedition(self, pid: int, xid: int) -> None:
        self._expedition_row(pid, xid)
        self.db.execute("DELETE FROM expeditions WHERE id = ? AND solved_at IS NULL", (xid,))
