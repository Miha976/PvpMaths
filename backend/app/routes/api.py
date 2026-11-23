"""API REST : profils, compétences, sessions solo, infos serveur."""
from __future__ import annotations

import socket

from flask import Blueprint, current_app, jsonify, request

from ..pedagogy.generators import skills_catalog
from ..repositories import AVATARS, ValidationError
from ..sessions import SessionError

api = Blueprint("api", __name__, url_prefix="/api")


def _repo():
    return current_app.extensions["pvpmaths"]["repo"]


def _sessions():
    return current_app.extensions["pvpmaths"]["sessions"]


def _body() -> dict:
    return request.get_json(silent=True) or {}


def lan_addresses() -> list[str]:
    ips: set[str] = set()
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("10.255.255.255", 1))  # aucun paquet envoyé : sert à trouver l'interface LAN
            ips.add(s.getsockname()[0])
    except OSError:
        pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ips.add(info[4][0])
    except OSError:
        pass
    return sorted(ip for ip in ips if not ip.startswith("127."))


@api.errorhandler(SessionError)
def _session_error(e: SessionError):
    return jsonify(error=str(e)), e.status


@api.errorhandler(ValidationError)
def _validation_error(e: ValidationError):
    return jsonify(error=str(e)), 400


@api.get("/health")
def health():
    # "app" permet à l'application de reconnaître un serveur PvpMaths lors de la recherche automatique
    return jsonify(status="ok", app="pvpmaths", name=socket.gethostname())


@api.get("/server-info")
def server_info():
    port = current_app.config["PORT"]
    return jsonify(
        name="PvpMaths", port=port, hostname=socket.gethostname(),
        urls=[f"http://{ip}:{port}" for ip in lan_addresses()],
    )


@api.get("/skills")
def skills():
    return jsonify(skills_catalog())


@api.get("/avatars")
def avatars():
    return jsonify(AVATARS)


# ------------------------------------------------------------------ profils
@api.get("/profiles")
def list_profiles():
    return jsonify(_repo().list_profiles())


@api.post("/profiles")
def create_profile():
    data = _body()
    return jsonify(_repo().create_profile(data.get("pseudo", ""), data.get("avatar"))), 201


@api.get("/profiles/<int:pid>")
def get_profile(pid: int):
    profile = _repo().get_profile(pid)
    return (jsonify(profile), 200) if profile else (jsonify(error="Profil introuvable."), 404)


@api.patch("/profiles/<int:pid>")
def update_profile(pid: int):
    profile = _repo().update_profile(pid, _body().get("avatar"))
    return (jsonify(profile), 200) if profile else (jsonify(error="Profil introuvable."), 404)


@api.delete("/profiles/<int:pid>")
def delete_profile(pid: int):
    _repo().delete_profile(pid)
    return "", 204


@api.get("/profiles/<int:pid>/mistakes")
def list_mistakes(pid: int):
    items = [{"id": mid, "skill": q.skill, "level": q.level, "prompt": q.prompt}
             for mid, q in _repo().open_mistakes(pid, 100)]
    return jsonify(items)


# ----------------------------------------------------------------- sessions
@api.post("/sessions")
def start_session():
    data = _body()
    try:
        pid = int(data.get("profileId"))
    except (TypeError, ValueError):
        raise SessionError("profileId manquant.")
    return jsonify(_sessions().start(pid, data.get("mode", "training"), data.get("skill"))), 201


@api.post("/sessions/<sid>/next")
def next_question(sid: str):
    return jsonify(_sessions().next_question(sid))


@api.post("/sessions/<sid>/answer")
def answer(sid: str):
    data = _body()
    return jsonify(_sessions().answer(sid, data.get("questionId", ""), data.get("answer"),
                                      data.get("hintsUsed", 0)))


@api.post("/sessions/<sid>/finish")
def finish(sid: str):
    return jsonify(_sessions().finish(sid))
