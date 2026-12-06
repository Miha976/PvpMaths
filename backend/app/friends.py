"""Les amis : on s'ajoute avec un code d'ami, l'autre accepte, puis chacun voit les stats de l'autre.

Pensé pour des enfants, sur un serveur en ligne :
- pas de recherche par pseudo : on ne peut trouver quelqu'un que si on a son code (donné en vrai, en classe, à la maison) ;
- une demande doit être acceptée : connaître un code ne suffit pas pour voir les stats ;
- la fiche d'un ami ne montre que des choses dont on peut être fier (niveau, îles, équipage, séries, badges) :
  ni erreurs, ni taux de réussite, ni notions fragiles.
"""
from __future__ import annotations

import secrets
from datetime import datetime, timezone
from typing import Any

from .db import Database, now_iso
from .pedagogy import crew, enigmes
from .pedagogy.adaptive import player_level

# sans 0/O, 1/I/L : un code se lit à voix haute et se recopie sans se tromper
CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
CODE_LEN = 6
MAX_FRIENDS = 50
MAX_PENDING = 20


class FriendError(ValueError):
    pass


def clean_code(raw: Any) -> str:
    """« k7p 2qx », « K7P-2QX » → « K7P2QX »."""
    return "".join(c for c in str(raw or "").upper() if c.isalnum())


def show_code(code: str) -> str:
    return f"{code[:3]}-{code[3:]}"


class FriendsMixin:
    """Mélangé à `Repository` : utilise `self.db`, `get_profile`, `mission_stars`, `enigma_progress`, `daily_status`."""

    db: Database

    # ------------------------------------------------------------------ code
    def friend_code(self, pid: int) -> str:
        row = self.db.one("SELECT code FROM friend_codes WHERE profile_id = ?", (pid,))
        if row:
            return show_code(row["code"])
        while True:
            code = "".join(secrets.choice(CODE_ALPHABET) for _ in range(CODE_LEN))
            if not self.db.one("SELECT 1 FROM friend_codes WHERE code = ?", (code,)):
                break
        self.db.execute("INSERT INTO friend_codes (profile_id, code) VALUES (?, ?) ON CONFLICT (profile_id) DO NOTHING",
                        (pid, code))
        return show_code(self.db.one("SELECT code FROM friend_codes WHERE profile_id = ?", (pid,))["code"])

    # ------------------------------------------------------------- relations
    def _link(self, a: int, b: int) -> dict[str, Any] | None:
        return self.db.one(
            "SELECT * FROM friendships WHERE (requester_id = ? AND target_id = ?) OR (requester_id = ? AND target_id = ?)",
            (a, b, b, a))

    def are_friends(self, a: int, b: int) -> bool:
        link = self._link(a, b)
        return bool(link and link["accepted_at"])

    def friend_ids(self, pid: int) -> list[int]:
        rows = self.db.query(
            "SELECT requester_id, target_id FROM friendships WHERE accepted_at IS NOT NULL AND (requester_id = ? OR target_id = ?)",
            (pid, pid))
        return [r["target_id"] if r["requester_id"] == pid else r["requester_id"] for r in rows]

    def add_friend(self, pid: int, raw_code: Any) -> dict[str, Any]:
        """Envoie une demande avec le code d'un autre joueur. Si lui m'avait déjà demandé, on devient amis tout de suite."""
        code = clean_code(raw_code)
        if len(code) != CODE_LEN:
            raise FriendError(f"Un code d'ami a {CODE_LEN} caractères, comme K7P-2QX.")
        row = self.db.one("SELECT profile_id FROM friend_codes WHERE code = ?", (code,))
        if not row:
            raise FriendError("Personne n'a ce code. Vérifie les lettres et les chiffres !")
        other = row["profile_id"]
        if other == pid:
            raise FriendError("C'est ton propre code ! Donne-le à un ami pour qu'il t'ajoute.")
        friend = self.get_basic(other)
        link = self._link(pid, other)
        if link and link["accepted_at"]:
            raise FriendError(f"{friend['pseudo']} est déjà ton ami.")
        if link and link["requester_id"] == pid:
            raise FriendError(f"Ta demande est déjà partie. {friend['pseudo']} doit l'accepter.")
        if link:  # il m'avait demandé : j'accepte en l'ajoutant
            self.accept_friend(pid, other)
            return {"statut": "amis", "ami": friend}
        if len(self.friend_ids(pid)) >= MAX_FRIENDS:
            raise FriendError(f"Tu as déjà {MAX_FRIENDS} amis : c'est le maximum.")
        pending = self.db.one("SELECT COUNT(*) c FROM friendships WHERE requester_id = ? AND accepted_at IS NULL", (pid,))["c"]
        if pending >= MAX_PENDING:
            raise FriendError("Tu as trop de demandes en attente. Attends qu'on te réponde !")
        self.db.execute("INSERT INTO friendships (requester_id, target_id, created_at) VALUES (?, ?, ?)",
                        (pid, other, now_iso()))
        return {"statut": "envoyee", "ami": friend}

    def accept_friend(self, pid: int, other: int) -> None:
        link = self._link(pid, other)
        if not link or link["target_id"] != pid:
            raise FriendError("Cette demande n'existe plus.")
        if not link["accepted_at"]:
            if len(self.friend_ids(pid)) >= MAX_FRIENDS:
                raise FriendError(f"Tu as déjà {MAX_FRIENDS} amis : c'est le maximum.")
            self.db.execute("UPDATE friendships SET accepted_at = ? WHERE requester_id = ? AND target_id = ?",
                            (now_iso(), other, pid))

    def remove_friend(self, pid: int, other: int) -> None:
        """Refuser une demande, l'annuler, ou retirer un ami : la relation disparaît des deux côtés."""
        self.db.execute(
            "DELETE FROM friendships WHERE (requester_id = ? AND target_id = ?) OR (requester_id = ? AND target_id = ?)",
            (pid, other, other, pid))

    # ------------------------------------------------------------- affichage
    def _last_played(self, pid: int) -> str | None:
        row = self.db.one("SELECT MAX(created_at) last FROM activity WHERE profile_id = ?", (pid,))
        return row["last"][:10] if row and row["last"] else None

    def _card(self, pid: int) -> dict[str, Any] | None:
        row = self.db.one("SELECT id, pseudo, avatar, xp FROM profiles WHERE id = ?", (pid,))
        if not row:
            return None
        return {"id": row["id"], "pseudo": row["pseudo"], "avatar": row["avatar"],
                "level": player_level(row["xp"])["level"], "dernierJeu": self._last_played(pid)}

    def friends(self, pid: int) -> dict[str, Any]:
        """Mon code, mes amis, les demandes reçues (à accepter) et envoyées (en attente)."""
        rows = self.db.query("SELECT * FROM friendships WHERE requester_id = ? OR target_id = ? ORDER BY created_at",
                             (pid, pid))
        amis, recues, envoyees = [], [], []
        for r in rows:
            other = r["target_id"] if r["requester_id"] == pid else r["requester_id"]
            card = self._card(other)
            if not card:
                continue
            if r["accepted_at"]:
                amis.append(card)
            elif r["target_id"] == pid:
                recues.append(card)
            else:
                envoyees.append(card)
        amis.sort(key=lambda c: c["pseudo"].lower())
        return {"code": self.friend_code(pid), "amis": amis, "recues": recues, "envoyees": envoyees}

    def stats(self, pid: int) -> dict[str, Any]:
        """Ce qu'un ami voit de moi (et ce qu'on lui compare) : que des choses dont on peut être fier."""
        p = self.get_profile(pid)
        stars = self.mission_stars(pid)
        aboard = crew.recruited(self.parcours(pid))
        progress = self.enigma_progress(pid)
        solved = {k for k, v in progress.items() if v.get("solved_at")}
        duos = [e for e in enigmes.ENIGMES.values() if e.aide]
        daily = self.daily_status(pid, datetime.now(timezone.utc).strftime("%Y-%m-%d"))
        return {
            "id": pid, "pseudo": p["pseudo"], "avatar": p["avatar"],
            "level": p["level"], "xp": p["xp"], "bateau": p["boat_paint"],
            "etoilesIles": sum(stars.values()),
            "equipage": [{"metier": k, "icone": crew.CREW[k][1]} for k in aboard], "equipageTotal": len(crew.CREW),
            "carte": {"trouves": sum(1 for e in enigmes.ENIGMES.values() if not e.aide and e.id in solved),
                      "total": enigmes.FRAGMENTS_TOTAL},
            "secrets": {"trouves": sum(1 for e in duos if e.id in solved), "total": len(duos)},
            "notions": p["stars"],
            "defi": {"serie": daily["streak"], "record": daily["best"]},
            "duels": {"gagnes": p["duels_won"], "joues": p["duels_played"]},
            "chrono": p["chrono_best"],
            "badges": [{"icon": b["icon"], "label": b["label"]} for b in p["badges"] if b["earned"]],
            "dernierJeu": self._last_played(pid),
        }

    def friend_stats(self, pid: int, other: int) -> dict[str, Any]:
        if not self.are_friends(pid, other):
            raise FriendError("Vous n'êtes pas (encore) amis.")
        return {"ami": self.stats(other), "moi": self.stats(pid)}
