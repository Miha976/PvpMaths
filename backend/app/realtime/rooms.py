"""État des duels en réseau local, gardé en mémoire (source de vérité unique, côté serveur)."""
from __future__ import annotations

import random
import threading
import time
from dataclasses import dataclass, field
from typing import Any

from collections import deque

from ..pedagogy.bank import THEMES
from ..pedagogy.generators import MENTAL_SKILLS, SKILLS, Question, check_answer
from ..pedagogy.questions import REAL_LIFE, pick_question

MAX_PLAYERS = 6
ROUND_CHOICES = (5, 10, 15, 20)
TIME_CHOICES = (10, 15, 20, 30, 45, 60)
BASE_POINTS = 100
SPEED_BONUS = 100

DEFAULT_SETTINGS = {"skill": "mental", "level": 2, "rounds": 10, "roundTime": 20, "theme": None}


class RoomError(Exception):
    pass


@dataclass
class Player:
    profile_id: int
    pseudo: str
    avatar: str
    sid: str | None
    score: int = 0
    connected: bool = True
    correct_count: int = 0
    streak: int = 0
    answer: str | None = None
    answer_ms: int | None = None
    wrong_questions: list[tuple[Question, str]] = field(default_factory=list)

    def public(self, host_id: int) -> dict[str, Any]:
        return {
            "id": self.profile_id, "pseudo": self.pseudo, "avatar": self.avatar,
            "score": self.score, "connected": self.connected, "correctCount": self.correct_count,
            "streak": self.streak, "hasAnswered": self.answer is not None,
            "isHost": self.profile_id == host_id,
        }


@dataclass
class Room:
    code: str
    host_id: int
    settings: dict[str, Any] = field(default_factory=lambda: dict(DEFAULT_SETTINGS))
    players: dict[int, Player] = field(default_factory=dict)
    status: str = "lobby"  # lobby | countdown | question | reveal | finished
    round_index: int = 0
    question: Question | None = None
    round_started: float = 0.0
    game_id: int = 0
    last_reveal: dict[str, Any] | None = None
    ranking: list[dict[str, Any]] | None = None
    recent: deque = field(default_factory=lambda: deque(maxlen=60))  # situations déjà jouées

    # --------------------------------------------------------------- lecture
    def public(self) -> dict[str, Any]:
        players = sorted(self.players.values(), key=lambda p: -p.score)
        return {
            "code": self.code, "hostId": self.host_id, "status": self.status,
            "settings": self.settings, "roundIndex": self.round_index,
            "totalRounds": self.settings["rounds"],
            "players": [p.public(self.host_id) for p in players],
            "ranking": self.ranking,
        }

    def connected_players(self) -> list[Player]:
        return [p for p in self.players.values() if p.connected]

    def round_duration_ms(self) -> int:
        return int(self.settings["roundTime"]) * 1000

    def all_answered(self) -> bool:
        active = self.connected_players()
        return bool(active) and all(p.answer is not None for p in active)

    # ---------------------------------------------------------- déroulement
    def next_question(self, rng: random.Random) -> Question:
        skill, theme = self.settings["skill"], self.settings.get("theme")
        level = int(self.settings["level"])
        if theme:  # duel à thème : uniquement des situations de ce thème
            target = skill if skill in SKILLS else REAL_LIFE
            self.question = pick_question(target, level, rng, self.recent, theme=theme, mode="bank")
        elif skill == "mental":
            self.question = pick_question(rng.choice(MENTAL_SKILLS), level, rng, self.recent, mode="classic")
        elif skill == "all":
            self.question = pick_question(rng.choice(list(SKILLS)), level, rng, self.recent)
        elif skill == REAL_LIFE:
            self.question = pick_question(REAL_LIFE, level, rng, self.recent, mode="bank")
        else:
            self.question = pick_question(skill, level, rng, self.recent)
        if self.question.template:
            self.recent.append(self.question.template)
        self.round_index += 1
        self.round_started = time.monotonic()
        self.status = "question"
        for p in self.players.values():
            p.answer, p.answer_ms = None, None
        return self.question

    def submit(self, profile_id: int, raw: Any) -> None:
        if self.status != "question" or self.question is None:
            raise RoomError("Aucune question en cours.")
        player = self.players.get(profile_id)
        if not player:
            raise RoomError("Tu ne fais pas partie de cette partie.")
        if player.answer is not None:
            raise RoomError("Tu as déjà répondu.")
        elapsed = int((time.monotonic() - self.round_started) * 1000)
        if elapsed > self.round_duration_ms() + 500:  # petite tolérance réseau
            raise RoomError("Trop tard !")
        player.answer = "" if raw is None else str(raw)[:20]
        player.answer_ms = min(elapsed, self.round_duration_ms())

    def reveal(self) -> dict[str, Any]:
        q = self.question
        assert q is not None
        duration = self.round_duration_ms()
        results = []
        for p in self.players.values():
            ok = p.answer is not None and check_answer(q, p.answer)
            gained = 0
            if ok:
                remaining = max(0.0, 1 - (p.answer_ms or 0) / duration)
                gained = BASE_POINTS + int(SPEED_BONUS * remaining)
                p.streak += 1
                if p.streak >= 3:
                    gained += 20  # bonus de série
                p.correct_count += 1
                p.score += gained
            else:
                p.streak = 0
                p.wrong_questions.append((q, p.answer or ""))
            results.append({"id": p.profile_id, "answer": p.answer, "correct": ok,
                            "timeMs": p.answer_ms, "gained": gained})
        self.status = "reveal"
        self.last_reveal = {
            "index": self.round_index, "expected": q.expected_label(), "unit": None if q.choices else q.unit,
            "prompt": q.prompt, "explanation": q.explanation, "results": results,
        }
        return self.last_reveal

    def finish(self) -> list[dict[str, Any]]:
        self.status = "finished"
        self.question = None
        ordered = sorted(self.players.values(), key=lambda p: (-p.score, -p.correct_count))
        top = ordered[0].score if ordered else 0
        ranking, prev_score, rank = [], None, 0
        for i, p in enumerate(ordered):
            if p.score != prev_score:
                rank, prev_score = i + 1, p.score
            ranking.append({"id": p.profile_id, "pseudo": p.pseudo, "avatar": p.avatar, "score": p.score,
                            "correctCount": p.correct_count, "rank": rank,
                            "winner": len(ordered) > 1 and p.score == top and top > 0})
        self.ranking = ranking
        return ranking

    def reset_for_rematch(self) -> None:
        self.status, self.round_index, self.question = "lobby", 0, None
        self.last_reveal, self.ranking = None, None
        self.game_id += 1
        for pid in [pid for pid, p in self.players.items() if not p.connected]:
            del self.players[pid]
        for p in self.players.values():
            p.score = p.correct_count = p.streak = 0
            p.answer = p.answer_ms = None
            p.wrong_questions = []


def sanitize_settings(raw: dict[str, Any] | None, base: dict[str, Any] | None = None) -> dict[str, Any]:
    s = dict(base or DEFAULT_SETTINGS)
    raw = raw or {}
    skill = raw.get("skill", s["skill"])
    if skill in ("mental", "all", REAL_LIFE) or skill in SKILLS:
        s["skill"] = skill
    if "theme" in raw:
        s["theme"] = raw["theme"] if raw["theme"] in THEMES else None
    try:
        s["level"] = max(1, min(5, int(raw.get("level", s["level"]))))
    except (TypeError, ValueError):
        pass
    if raw.get("rounds") in ROUND_CHOICES:
        s["rounds"] = raw["rounds"]
    if raw.get("roundTime") in TIME_CHOICES:
        s["roundTime"] = raw["roundTime"]
    return s


class RoomManager:
    def __init__(self, rng: random.Random | None = None):
        self.rng = rng or random.Random()
        self.lock = threading.RLock()
        self.rooms: dict[str, Room] = {}
        self.sid_index: dict[str, tuple[str, int]] = {}  # sid -> (code, profile_id)

    def _new_code(self) -> str:
        alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # sans 0/O/1/I pour éviter la confusion
        while True:
            code = "".join(self.rng.choice(alphabet) for _ in range(4))
            if code not in self.rooms:
                return code

    def create(self, sid: str, profile: dict[str, Any], settings: dict[str, Any] | None) -> Room:
        with self.lock:
            self.leave(sid)
            room = Room(self._new_code(), profile["id"], sanitize_settings(settings))
            room.players[profile["id"]] = Player(profile["id"], profile["pseudo"], profile["avatar"], sid)
            self.rooms[room.code] = room
            self.sid_index[sid] = (room.code, profile["id"])
            return room

    def join(self, sid: str, code: str, profile: dict[str, Any]) -> Room:
        with self.lock:
            code = (code or "").strip().upper()
            room = self.rooms.get(code)
            if not room:
                raise RoomError("Aucune partie avec ce code.")
            existing = room.players.get(profile["id"])
            if existing:
                if existing.connected and existing.sid != sid:
                    raise RoomError("Ce profil est déjà dans la partie sur un autre appareil.")
                # reconnexion
                self.leave(sid)
                existing.sid, existing.connected = sid, True
                self.sid_index[sid] = (code, profile["id"])
                return room
            if room.status != "lobby":
                raise RoomError("La partie a déjà commencé.")
            if len(room.players) >= MAX_PLAYERS:
                raise RoomError(f"La partie est complète ({MAX_PLAYERS} joueurs max).")
            self.leave(sid)
            room.players[profile["id"]] = Player(profile["id"], profile["pseudo"], profile["avatar"], sid)
            self.sid_index[sid] = (code, profile["id"])
            return room

    def leave(self, sid: str) -> Room | None:
        """Retire (lobby) ou marque déconnecté (partie en cours). Retourne la salle impactée."""
        with self.lock:
            entry = self.sid_index.pop(sid, None)
            if not entry:
                return None
            code, pid = entry
            room = self.rooms.get(code)
            if not room:
                return None
            player = room.players.get(pid)
            if player and player.sid == sid:
                if room.status in ("lobby", "finished"):
                    del room.players[pid]
                else:
                    player.connected, player.sid = False, None
            if not room.connected_players():
                del self.rooms[code]
                room.game_id += 1  # stoppe la boucle de jeu éventuelle
                return None
            if room.host_id not in room.players or not room.players[room.host_id].connected:
                room.host_id = room.connected_players()[0].profile_id
            return room

    def by_sid(self, sid: str) -> tuple[Room, Player] | None:
        with self.lock:
            entry = self.sid_index.get(sid)
            if not entry:
                return None
            room = self.rooms.get(entry[0])
            if not room or entry[1] not in room.players:
                return None
            return room, room.players[entry[1]]
