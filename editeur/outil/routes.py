"""Les adresses de l'API. Chaque demande vérifie qui la fait, puis travaille dans une seule transaction."""
from __future__ import annotations

from contextlib import contextmanager

from flask import Blueprint, current_app, jsonify, request

from . import depot
from .auth import membre_courant
from .base import connexion
from .erreurs import Refus

api = Blueprint("api", __name__, url_prefix="/api")


@contextmanager
def session(role: str = "auteur"):
    cfg = current_app.extensions["editeur"]
    with connexion(cfg.base) as c:
        yield c, membre_courant(c, cfg, role)


def corps() -> dict:
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise Refus("Demande illisible.")
    return data


@api.after_request
def sans_cache(r):
    r.headers["Cache-Control"] = "no-store"
    return r


@api.get("/connexion")
def mode_connexion():
    """Comment se connecter. La liste des comptes n'existe qu'en local, avec EDITEUR_DEV=1."""
    cfg = current_app.extensions["editeur"]
    if not cfg.dev:
        return jsonify(mode="neon", url=cfg.auth_url)
    with connexion(cfg.base) as c:
        return jsonify(mode="dev", comptes=[m for m in depot.membres(c) if m["actif"]])


@api.get("/moi")
def moi():
    with session() as (_, m):
        return jsonify(m)


@api.get("/questions")
def questions():
    with session() as (c, _):
        return jsonify(depot.liste(c))


@api.post("/questions")
def creer():
    data = corps()
    with session() as (c, m):
        return jsonify(depot.fiche(c, depot.creer(c, data.get("matiere"), depot.champs(data), m))), 201


@api.get("/questions/<qid>")
def fiche(qid: str):
    with session() as (c, _):
        return jsonify(depot.fiche(c, qid))


@api.put("/questions/<qid>/brouillon")
def enregistrer(qid: str):
    data = corps()
    with session() as (c, m):
        depot.enregistrer(c, qid, depot.champs(data), data.get("revision"), m)
        return jsonify(depot.fiche(c, qid))


@api.post("/questions/<qid>/abandonner")
def abandonner(qid: str):
    with session() as (c, m):
        return jsonify(reste=depot.abandonner(c, qid, corps().get("revision"), m))


@api.post("/questions/<qid>/soumettre")
def soumettre(qid: str):
    with session() as (c, m):
        depot.soumettre(c, qid, corps().get("revision"), m)
        return jsonify(depot.fiche(c, qid))


@api.post("/controle")
def controle():
    data = corps()
    with session() as (c, _):
        return jsonify(problemes=depot.controle(c, str(data.get("id") or ""), str(data.get("matiere") or ""), depot.champs(data)))


@api.get("/sources")
def sources():
    with session() as (c, _):
        return jsonify(depot.sources(c))


@api.post("/sources")
def creer_source():
    with session() as (c, _):
        return jsonify(cle=depot.enregistrer_source(c, corps())), 201


@api.put("/sources/<cle>")
def modifier_source(cle: str):
    # une source sert à plusieurs questions, dont certaines sont en jeu
    with session("relecteur") as (c, _):
        return jsonify(cle=depot.enregistrer_source(c, corps(), cle))


@api.get("/membres")
def membres():
    with session("admin") as (c, _):
        return jsonify(depot.membres(c))


@api.post("/membres")
def inviter():
    with session("admin") as (c, _):
        depot.enregistrer_membre(c, corps())
        return jsonify(depot.membres(c)), 201


@api.put("/membres/<int:mid>")
def modifier_membre(mid: int):
    with session("admin") as (c, _):
        depot.enregistrer_membre(c, corps(), mid)
        return jsonify(depot.membres(c))
