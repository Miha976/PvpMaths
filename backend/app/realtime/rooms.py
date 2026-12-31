"""État des parties à plusieurs, gardé en mémoire (source de vérité unique, côté serveur).

Deux façons de jouer dans une salle :
- `duel` : chacun son bateau, le plus de bonnes réponses gagne la régate ;
- `coop` (équipage) : tout le monde sur le même bateau, face au poursuivant d'une île. Après chaque question,
  si au moins la moitié de l'équipage a trouvé, le bateau prend de l'avance ; si personne n'a trouvé, le
  poursuivant se rapproche. Comme en solo, être rattrapé ne fait jamais perdre : on arrive toujours à l'île.

Une partie peut aussi être hébergée par un grand écran (PC, TV) : il choisit les règles, lance et affiche la partie,
mais ne joue pas. Les joueurs répondent sur leur téléphone.
"""
from __future__ import annotations

import random
import secrets
import threading
import time
from dataclasses import dataclass, field
from typing import Any

from collections import deque

from ..pedagogy.bank import THEMES
from ..pedagogy.campaigns import METIERS
from .. import features
from ..pedagogy import culture
from ..pedagogy.generators import (
    MAX_LEVEL, MENTAL_SKILLS, MIN_LEVEL, SKILLS, Question, check_answer, generate_classic, level_bounds, skills_at,
    snap_level,
)
from ..pedagogy import topics
from ..pedagogy.timing import time_for
from ..pedagogy.questions import REAL_LIFE, pick_question

MAX_PLAYERS = 6
MAX_PLAYERS_SCREEN = 12  # partie diffusée sur grand écran
SCREEN_HOST = 0  # « profil » de l'hôte quand c'est un grand écran (aucun joueur n'a cet identifiant)
ROUND_CHOICES = (5, 10, 15, 20)
DEFAULT_TIME_S = 20  # parties créées avant le temps par question (défis en cours) ; sinon voir timing.py
BASE_POINTS = 100
SPEED_BONUS = 100

DEFAULT_SETTINGS = {"skill": "mental" if features.MATHS else culture.MIXED, "level": 2, "topic": None, "rounds": 10, "theme": None,
                    "mode": "duel", "island": None}
MODES = ("duel", "coop")
CREW_MAX_GAP = 3
# encouragements entre coéquipiers : des emojis choisis, jamais de texte libre
CHEERS = ("👏", "💪", "🔥", "😂", "🙌", "🤔")
CHEER_COOLDOWN_S = 1.2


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
    last_cheer: float = 0.0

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
    recent: deque = field(default_factory=lambda: deque(maxlen=120))  # questions déjà jouées
    # équipage : l'avance commune sur le poursuivant, et qui poursuit (tiré au départ parmi ceux de l'île)
    crew_gap: int = CREW_MAX_GAP - 1
    crew_rival: dict[str, str] | None = None
    crew_island: str | None = None
    crew_caught: int = 0
    # grand écran : sa connexion (None s'il est coupé) et la clé qui lui permet, à lui seul, de revenir
    screen_sid: str | None = None
    screen_key: str | None = None

    @property
    def max_players(self) -> int:
        return MAX_PLAYERS_SCREEN if self.screen_key else MAX_PLAYERS

    @property
    def coop(self) -> bool:
        return self.settings.get("mode") == "coop"

    # --------------------------------------------------------------- lecture
    def public(self) -> dict[str, Any]:
        players = sorted(self.players.values(), key=lambda p: (-p.correct_count, -p.score))
        return {
            "code": self.code, "hostId": self.host_id, "status": self.status,
            "settings": self.settings, "roundIndex": self.round_index,
            "totalRounds": self.settings["rounds"],
            "players": [p.public(self.host_id) for p in players],
            "ranking": self.ranking,
            "crew": self.crew_public() if self.coop else None,
            "screen": {"connected": self.screen_sid is not None} if self.screen_key else None,
        }

    def crew_public(self) -> dict[str, Any]:
        return {"gap": self.crew_gap, "maxGap": CREW_MAX_GAP, "island": self.crew_island,
                "rival": self.crew_rival, "caught": self.crew_caught,
                "correct": sum(p.correct_count for p in self.players.values())}

    def start_crew(self, rng: random.Random) -> None:
        """Départ de l'équipage : l'île choisie (ou une au hasard) et l'un de ses poursuivants."""
        key = self.settings.get("island") if self.settings.get("island") in METIERS else rng.choice(sorted(METIERS))
        metier = METIERS[key]
        p = rng.choice(metier.missions).poursuivant
        self.crew_island, self.crew_rival = key, {"nom": p["nom"], "icone": p["icone"]}
        self.crew_gap, self.crew_caught = CREW_MAX_GAP - 1, 0

    def connected_players(self) -> list[Player]:
        return [p for p in self.players.values() if p.connected]

    def round_duration_ms(self) -> int:
        """Le temps de la question en cours (fixé par round_question) ; 20 s sans question."""
        q = self.question
        return int(q.time_s if q and q.time_s else DEFAULT_TIME_S) * 1000

    def remaining_ms(self) -> int:
        """Temps restant pour répondre (pour un appareil qui revient en pleine question)."""
        return max(0, self.round_duration_ms() - int((time.monotonic() - self.round_started) * 1000))

    def all_answered(self) -> bool:
        active = self.connected_players()
        return bool(active) and all(p.answer is not None for p in active)

    # ---------------------------------------------------------- déroulement
    def next_question(self, rng: random.Random) -> Question:
        self.question = round_question(self.settings, rng, self.recent)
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
                p.streak += 1
                gained = points(1 - (p.answer_ms or 0) / duration, p.streak)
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
        if self.coop:
            self.last_reveal["crew"] = self.crew_move(results)
        return self.last_reveal

    def crew_move(self, results: list[dict[str, Any]]) -> dict[str, Any]:
        """L'équipage avance ensemble : la moitié qui trouve suffit, personne ne trouve et on se fait rattraper."""
        crew = [r for r in results if self.players[r["id"]].connected] or results
        found = sum(1 for r in crew if r["correct"])
        move = 1 if found * 2 >= len(crew) and found else -1 if found == 0 else 0
        self.crew_gap = max(0, min(CREW_MAX_GAP, self.crew_gap + move))
        if move < 0 and self.crew_gap == 0:
            self.crew_caught += 1
        return {"found": found, "of": len(crew), "move": move, "gap": self.crew_gap}

    def finish(self) -> list[dict[str, Any]]:
        self.status = "finished"
        self.question = None
        if self.coop:  # équipage : pas de classement, tout le monde arrive ensemble
            self.ranking = [{"id": p.profile_id, "pseudo": p.pseudo, "avatar": p.avatar, "score": p.score,
                             "correctCount": p.correct_count, "rank": 1, "winner": False}
                            for p in self.players.values()]
            return self.ranking
        # régate : le bateau le plus avancé (le plus de bonnes réponses) gagne ; à égalité, les points
        # (bonus de rapidité et de série) départagent, comme une photo-finish
        def key(p: Player) -> tuple[int, int]:
            return (p.correct_count, p.score)
        ordered = sorted(self.players.values(), key=key, reverse=True)
        top = key(ordered[0]) if ordered else (0, 0)
        ranking, prev, rank = [], None, 0
        for i, p in enumerate(ordered):
            if key(p) != prev:
                rank, prev = i + 1, key(p)
            ranking.append({"id": p.profile_id, "pseudo": p.pseudo, "avatar": p.avatar, "score": p.score,
                            "correctCount": p.correct_count, "rank": rank,
                            "winner": len(ordered) > 1 and key(p) == top and top[0] > 0})
        self.ranking = ranking
        return ranking

    def reset_for_rematch(self) -> None:
        self.status, self.round_index, self.question = "lobby", 0, None
        self.last_reveal, self.ranking = None, None
        self.crew_rival, self.crew_island, self.crew_gap, self.crew_caught = None, None, CREW_MAX_GAP - 1, 0
        self.game_id += 1
        for pid in [pid for pid, p in self.players.items() if not p.connected]:
            del self.players[pid]
        for p in self.players.values():
            p.score = p.correct_count = p.streak = 0
            p.answer = p.answer_ms = None
            p.wrong_questions = []


def round_question(settings: dict[str, Any], rng: random.Random, recent: deque) -> Question:
    """Une question de partie selon les réglages (notion, thème, difficulté). Sert aussi aux défis entre amis."""
    skill, theme = settings["skill"], settings.get("theme")
    level = int(settings["level"])
    if culture.is_culture(skill):  # Mayotte : les thèmes ne concernent que les maths
        q = culture.pick(skill, rng, recent, lambda _s: level)
    elif theme:  # duel à thème : uniquement des situations de ce thème
        target = skill if skill in SKILLS else REAL_LIFE
        q = pick_question(target, level, rng, recent, theme=theme, mode="bank")
    elif skill == "mental":
        q = pick_question(rng.choice(MENTAL_SKILLS), level, rng, recent, mode="classic")
    elif skill == "all":
        q = pick_question(rng.choice(skills_at(level) or list(SKILLS)), level, rng, recent)
    elif skill == REAL_LIFE:
        q = pick_question(REAL_LIFE, level, rng, recent, mode="bank")
    elif topics.is_topic(skill, settings.get("topic")):  # un sous-thème : des calculs de ce sous-thème seulement
        q = generate_classic(skill, level, rng, settings["topic"])
    else:
        q = pick_question(skill, level, rng, recent)
    if q.template:
        recent.append(q.template)
    q.time_s = time_for(q)  # chaque question a son temps, selon sa longueur et sa difficulté (timing.py)
    return q


def points(remaining: float, streak: int) -> int:
    """Les points d'une bonne réponse : la base, la rapidité (`remaining` : part du temps restant), la série."""
    return BASE_POINTS + int(SPEED_BONUS * max(0.0, min(1.0, remaining))) + (20 if streak >= 3 else 0)


def sanitize_settings(raw: dict[str, Any] | None, base: dict[str, Any] | None = None) -> dict[str, Any]:
    s = dict(base or DEFAULT_SETTINGS)
    raw = raw or {}
    skill = raw.get("skill", s["skill"])
    if skill in ("mental", "all", REAL_LIFE) or skill in SKILLS or culture.is_culture(skill):
        s["skill"] = skill
    if "theme" in raw:
        s["theme"] = raw["theme"] if raw["theme"] in THEMES else None
    try:
        level = int(raw.get("level", s["level"]))
    except (TypeError, ValueError):
        level = s["level"]
    # la culture a 5 niveaux, les maths 10 (CP à expert) ; on ne propose qu'un niveau par cran de difficulté
    topic = raw.get("topic", s.get("topic"))
    s["topic"] = topic if topics.is_topic(s["skill"], topic) and not s.get("theme") else None
    if culture.is_culture(s["skill"]):
        lo, hi = 1, 5
    elif s["skill"] in SKILLS:
        lo, hi = level_bounds(s["skill"])
    else:
        lo, hi = MIN_LEVEL, MAX_LEVEL
    levels = topics.topic_levels(s["skill"]).get(s["topic"]) if s["topic"] else None
    s["level"] = snap_level(lo, hi, level, levels)
    if raw.get("rounds") in ROUND_CHOICES:
        s["rounds"] = raw["rounds"]
    if raw.get("mode") in MODES:
        s["mode"] = raw["mode"]
    if "island" in raw:
        s["island"] = raw["island"] if raw["island"] in METIERS else None
    return s


def screen_settings(raw: dict[str, Any] | None, base: dict[str, Any] | None = None) -> dict[str, Any]:
    """Réglages d'une partie sur grand écran : toujours chacun pour soi."""
    return {**sanitize_settings(raw, base), "mode": "duel", "island": None}


class RoomManager:
    def __init__(self, rng: random.Random | None = None):
        self.rng = rng or random.Random()
        self.lock = threading.RLock()
        self.rooms: dict[str, Room] = {}
        self.sid_index: dict[str, tuple[str, int]] = {}  # sid -> (code, profile_id)
        self.screen_index: dict[str, str] = {}  # sid d'un grand écran -> code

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

    # --------------------------------------------------------- grand écran
    def open_screen(self, sid: str, settings: dict[str, Any] | None) -> Room:
        """Un grand écran ouvre une partie : il en est l'hôte, sans y jouer."""
        with self.lock:
            self.leave(sid)
            room = Room(self._new_code(), SCREEN_HOST, screen_settings(settings),
                        screen_sid=sid, screen_key=secrets.token_urlsafe(16))
            self.rooms[room.code] = room
            self.screen_index[sid] = room.code
            return room

    def attach_screen(self, sid: str, code: str, key: str) -> Room:
        """Le grand écran revient (page rechargée, coupure) : seule sa clé lui rend la main."""
        with self.lock:
            room = self.rooms.get((code or "").strip().upper())
            if not room or not room.screen_key or not secrets.compare_digest(room.screen_key, str(key)):
                raise RoomError("Cette partie n'existe plus.")
            if room.screen_sid != sid:
                self.leave(sid)
                self.screen_index.pop(room.screen_sid or "", None)
                room.screen_sid = sid
                self.screen_index[sid] = room.code
            return room

    def screen_room(self, sid: str) -> Room | None:
        with self.lock:
            return self.rooms.get(self.screen_index.get(sid, ""))

    def close(self, room: Room) -> None:
        with self.lock:
            self.rooms.pop(room.code, None)
            room.game_id += 1  # stoppe la boucle de jeu éventuelle
            self.screen_index.pop(room.screen_sid or "", None)
            for p in room.players.values():
                self.sid_index.pop(p.sid or "", None)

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
            if len(room.players) >= room.max_players:
                raise RoomError(f"La partie est complète ({room.max_players} joueurs max).")
            self.leave(sid)
            room.players[profile["id"]] = Player(profile["id"], profile["pseudo"], profile["avatar"], sid)
            self.sid_index[sid] = (code, profile["id"])
            return room

    def leave(self, sid: str) -> Room | None:
        """Retire (lobby) ou marque déconnecté (partie en cours). Retourne la salle impactée."""
        with self.lock:
            screen_code = self.screen_index.pop(sid, None)
            if screen_code:  # le grand écran est coupé : la partie continue sur les téléphones, il peut revenir
                room = self.rooms.get(screen_code)
                if not room or room.screen_sid != sid:
                    return None
                room.screen_sid = None
                if not room.connected_players():
                    self.close(room)
                    return None
                return room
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
            if room.screen_sid:  # l'écran garde la partie ouverte, même sans joueur, et en reste l'hôte
                return room
            if not room.connected_players():
                del self.rooms[code]
                room.game_id += 1  # stoppe la boucle de jeu éventuelle
                return None
            if room.screen_key:
                return room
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
