"""Événements Socket.IO du mode duel.

Client → serveur (avec accusé de réception {ok, error?, ...}) :
  room:create {profileId, settings}   room:join {code, profileId}   room:leave
  room:settings {settings}            room:start                    room:rematch
  round:answer {answer}               room:cheer {emoji}   (encouragement, un emoji de CHEERS)
  screen:open {settings}              screen:attach {code, key}   (grand écran : hôte qui ne joue pas)

Serveur → clients de la salle :
  room:state       état complet de la salle (joueurs, scores, statut)
  game:countdown   {seconds}
  round:question   {index, total, question, durationMs}
  round:reveal     {expected, explanation, results[]}
  game:over        {ranking[], crew?}
  room:cheer       {id, emoji}
  room:closed      {}   (le grand écran a fermé la partie)
"""
from __future__ import annotations

import logging
import time
from typing import Any, Callable

from flask import request
from flask_socketio import SocketIO, join_room, leave_room

from ..repositories import Repository
from .rooms import CHEER_COOLDOWN_S, CHEERS, Room, RoomError, RoomManager, sanitize_settings, screen_settings

log = logging.getLogger(__name__)

COUNTDOWN_S = 3
REVEAL_S = 4.5
REVEAL_SCREEN_S = 8  # grand écran : le temps de lire l'explication et le classement ensemble
TICK_S = 0.1


def register_duel_events(socketio: SocketIO, rooms: RoomManager, repo: Repository,
                         timings: dict[str, float] | None = None) -> None:
    t = {"countdown": COUNTDOWN_S, "reveal": REVEAL_S, "tick": TICK_S, **(timings or {})}
    t.setdefault("reveal_screen", REVEAL_SCREEN_S if "reveal" not in (timings or {}) else t["reveal"])

    def broadcast(room: Room) -> None:
        socketio.emit("room:state", room.public(), to=room.code)

    def guarded(fn: Callable[..., dict[str, Any]]):
        def wrapper(data: dict[str, Any] | None = None):
            try:
                return {"ok": True, **(fn(data or {}) or {})}
            except RoomError as e:
                return {"ok": False, "error": str(e)}
            except (KeyError, TypeError, ValueError):
                return {"ok": False, "error": "Requête invalide."}
        wrapper.__name__ = fn.__name__
        return wrapper

    def load_profile(data: dict[str, Any]) -> dict[str, Any]:
        pid = int(data["profileId"])
        if not repo.check_token(pid, data.get("token")):
            raise RoomError("Profil introuvable sur ce serveur.")
        profile = repo.get_basic(pid)
        if not profile:
            raise RoomError("Profil introuvable.")
        return profile

    def require_host() -> tuple[Room, Any]:
        if screen := rooms.screen_room(request.sid):
            return screen, None
        found = rooms.by_sid(request.sid)
        if not found:
            raise RoomError("Tu n'es dans aucune partie.")
        room, player = found
        if room.host_id != player.profile_id:
            raise RoomError("Seul l'hôte peut faire ça.")
        return room, player

    def catch_up(room: Room) -> None:
        """Un appareil qui arrive en pleine partie récupère la question (ou la correction) en cours."""
        if room.status == "question" and room.question:
            socketio.emit("round:question", {
                "index": room.round_index, "total": room.settings["rounds"],
                "question": room.question.public(with_hints=False), "durationMs": room.round_duration_ms(),
                "remainingMs": room.remaining_ms(),
            }, to=request.sid)
        elif room.status == "reveal" and room.last_reveal:
            socketio.emit("round:reveal", room.last_reveal, to=request.sid)

    # ----------------------------------------------------------- boucle de jeu
    def game_loop(code: str, game_id: int) -> None:
        def alive() -> Room | None:
            room = rooms.rooms.get(code)
            return room if room and room.game_id == game_id else None

        socketio.emit("game:countdown", {"seconds": t["countdown"]}, to=code)
        socketio.sleep(t["countdown"])

        room = alive()
        while room and room.round_index < room.settings["rounds"]:
            with rooms.lock:
                q = room.next_question(rooms.rng)
                payload = {"index": room.round_index, "total": room.settings["rounds"],
                           "question": q.public(with_hints=False), "durationMs": room.round_duration_ms()}
            socketio.emit("round:question", payload, to=code)
            broadcast(room)

            waited = 0.0
            limit = room.round_duration_ms() / 1000 + 0.3
            while waited < limit:
                socketio.sleep(t["tick"])
                waited += t["tick"]
                room = alive()
                if not room or room.all_answered():
                    break
            if not room:
                return
            with rooms.lock:
                reveal = room.reveal()
            socketio.emit("round:reveal", reveal, to=code)
            broadcast(room)
            socketio.sleep(t["reveal_screen"] if room.screen_key else t["reveal"])
            room = alive()

        if not room:
            return
        with rooms.lock:
            ranking = room.finish()
            players = list(room.players.values())
            coop = room.coop
            crew = room.crew_public() if coop else None
        for p in players:
            won = any(r["id"] == p.profile_id and r["winner"] for r in ranking)
            try:
                if coop:
                    # équipage : chacun gagne ses bonnes réponses, et tout le monde le bonus d'arrivée
                    repo.add_xp(p.profile_id, 5 * p.correct_count + (15 if crew["gap"] > 0 else 10))
                else:
                    repo.record_duel(p.profile_id, won)
                    repo.add_xp(p.profile_id, 5 * p.correct_count + (20 if won else 0))
                repo.add_activity(p.profile_id, "coop" if coop else "duel", room.settings["skill"],
                                  room.settings["rounds"], p.correct_count, p.score)
                for q, given in p.wrong_questions[:10]:
                    repo.add_mistake(p.profile_id, q, given)
            except Exception:  # base momentanément injoignable : le classement est quand même annoncé
                log.exception("Enregistrement du duel impossible pour le profil %s", p.profile_id)
        socketio.emit("game:over", {"ranking": ranking, "crew": crew}, to=code)
        broadcast(room)

    # ------------------------------------------------------------- handlers
    @socketio.on("room:create")
    @guarded
    def on_create(data):
        profile = load_profile(data)
        room = rooms.create(request.sid, profile, data.get("settings"))
        join_room(room.code)
        broadcast(room)
        return {"code": room.code}

    @socketio.on("room:join")
    @guarded
    def on_join(data):
        profile = load_profile(data)
        room = rooms.join(request.sid, data.get("code", ""), profile)
        join_room(room.code)
        broadcast(room)
        catch_up(room)
        return {"code": room.code}

    @socketio.on("screen:open")
    @guarded
    def on_screen_open(data):
        room = rooms.open_screen(request.sid, data.get("settings"))
        join_room(room.code)
        broadcast(room)
        return {"code": room.code, "key": room.screen_key}

    @socketio.on("screen:attach")
    @guarded
    def on_screen_attach(data):
        room = rooms.attach_screen(request.sid, data.get("code", ""), data.get("key", ""))
        join_room(room.code)
        broadcast(room)
        catch_up(room)
        return {"code": room.code, "key": room.screen_key}

    @socketio.on("room:leave")
    @guarded
    def on_leave(_data):
        if screen := rooms.screen_room(request.sid):  # l'écran quitte exprès : la partie s'arrête pour tous
            rooms.close(screen)
            leave_room(screen.code)
            socketio.emit("room:closed", {}, to=screen.code)
            socketio.close_room(screen.code)
            return {}
        found = rooms.by_sid(request.sid)
        room = rooms.leave(request.sid)
        if found:
            leave_room(found[0].code)
        if room:
            broadcast(room)
        return {}

    @socketio.on("room:settings")
    @guarded
    def on_settings(data):
        room, _ = require_host()
        if room.status != "lobby":
            raise RoomError("Impossible de changer les réglages pendant la partie.")
        clean = screen_settings if room.screen_key else sanitize_settings
        room.settings = clean(data.get("settings"), room.settings)
        broadcast(room)
        return {}

    @socketio.on("room:start")
    @guarded
    def on_start(_data):
        room, _ = require_host()
        with rooms.lock:
            if room.status != "lobby":
                raise RoomError("La partie a déjà commencé.")
            if len(room.connected_players()) < 2:
                raise RoomError("Il faut au moins 2 joueurs pour lancer un duel."
                                if not room.coop else "Il faut au moins 2 matelots pour partir en équipage.")
            room.status = "countdown"
            if room.coop:
                room.start_crew(rooms.rng)
            room.game_id += 1
            game_id = room.game_id
        broadcast(room)
        socketio.start_background_task(game_loop, room.code, game_id)
        return {}

    @socketio.on("room:rematch")
    @guarded
    def on_rematch(_data):
        room, _ = require_host()
        if room.status != "finished":
            raise RoomError("La partie n'est pas terminée.")
        with rooms.lock:
            room.reset_for_rematch()
        broadcast(room)
        return {}

    @socketio.on("round:answer")
    @guarded
    def on_answer(data):
        found = rooms.by_sid(request.sid)
        if not found:
            raise RoomError("Tu n'es dans aucune partie.")
        room, player = found
        with rooms.lock:
            room.submit(player.profile_id, data.get("answer"))
        broadcast(room)
        return {}

    @socketio.on("room:cheer")
    @guarded
    def on_cheer(data):
        found = rooms.by_sid(request.sid)
        if not found:
            raise RoomError("Tu n'es dans aucune partie.")
        room, player = found
        emoji = data.get("emoji")
        if emoji not in CHEERS:
            raise RoomError("Encouragement inconnu.")
        now = time.monotonic()
        if now - player.last_cheer < CHEER_COOLDOWN_S:
            return {}  # trop vite : ignoré sans bruit
        player.last_cheer = now
        socketio.emit("room:cheer", {"id": player.profile_id, "emoji": emoji}, to=room.code)
        return {}

    @socketio.on("disconnect")
    def on_disconnect(*_args):
        room = rooms.leave(request.sid)
        if room:
            broadcast(room)
