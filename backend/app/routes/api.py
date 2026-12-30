"""API REST : profils, compétences, métiers, sessions solo, infos serveur."""
from __future__ import annotations

import socket
from typing import Any

from flask import Blueprint, current_app, jsonify, request

from ..pedagogy import campaigns, crew, enigmes, ile_oubliee, shipyard
from ..pedagogy.bank import themes_catalog
from ..pedagogy.generators import skills_catalog
from ..friends import FriendError
from ..puzzles import PuzzleError
from ..repositories import AVATARS, PinError, ValidationError, local_day
from ..sessions import SessionError

api = Blueprint("api", __name__, url_prefix="/api")


def _repo():
    return current_app.extensions["pvpmaths"]["repo"]


def _sessions():
    return current_app.extensions["pvpmaths"]["sessions"]


def _body() -> dict:
    return request.get_json(silent=True) or {}


class Forbidden(Exception):
    pass


class ProfileNotFound(Exception):
    pass


def require_profile(pid: int) -> None:
    """En mode public, seul l'appareil qui possède le jeton du profil peut l'utiliser."""
    if not _repo().profile_exists(pid):
        raise ProfileNotFound()
    if not _repo().check_token(pid, request.headers.get("X-Profile-Token")):
        raise Forbidden()


@api.errorhandler(Forbidden)
def _forbidden(_e):
    return jsonify(error="Code de profil invalide."), 403


@api.errorhandler(ProfileNotFound)
def _not_found(_e):
    return jsonify(error="Profil introuvable sur ce serveur."), 404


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
        name="AnliQuiz", port=port, hostname=socket.gethostname(), public=current_app.config["PUBLIC"],
        urls=[] if current_app.config["PUBLIC"] else [f"http://{ip}:{port}" for ip in lan_addresses()],
    )


@api.get("/skills")
def skills():
    return jsonify(skills_catalog())


@api.get("/themes")
def themes():
    return jsonify(themes_catalog())


@api.get("/metiers")
def metiers():
    """Catalogue des métiers, missions et étapes, sans progression."""
    return jsonify(campaigns.catalog())


@api.get("/avatars")
def avatars():
    return jsonify(AVATARS)


# ------------------------------------------------------------------ profils
@api.get("/profiles")
def list_profiles():
    return jsonify(_repo().list_profiles())


@api.get("/profiles/me")
def whoami():
    """Vérifie un code de profil (transfert vers un nouvel appareil) : X-Profile-Id + X-Profile-Token."""
    try:
        pid = int(request.headers.get("X-Profile-Id", ""))
    except ValueError:
        raise Forbidden()
    require_profile(pid)
    return jsonify(_repo().get_profile(pid))


@api.post("/profiles")
def create_profile():
    data = _body()
    return jsonify(_repo().create_profile(data.get("pseudo", ""), data.get("avatar"))), 201


@api.get("/profiles/<int:pid>")
def get_profile(pid: int):
    require_profile(pid)
    return jsonify(_repo().get_profile(pid))


@api.patch("/profiles/<int:pid>")
def update_profile(pid: int):
    require_profile(pid)
    profile = _repo().update_profile(pid, _body().get("avatar"))
    return (jsonify(profile), 200) if profile else (jsonify(error="Profil introuvable."), 404)


@api.delete("/profiles/<int:pid>")
def delete_profile(pid: int):
    require_profile(pid)
    _repo().delete_profile(pid)
    return "", 204


@api.get("/casse-tetes/jour")
def puzzles_of_day():
    """Les trois grilles du jour (les mêmes pour tout le monde). `day` : la date locale de l'appareil."""
    return jsonify(_repo().puzzles_of_day(None, local_day(request.args.get("day"))))


@api.get("/profiles/<int:pid>/casse-tetes/jour")
def my_puzzles_of_day(pid: int):
    """Les grilles du jour, avec celles que ce profil a déjà réussies, et sa série."""
    require_profile(pid)
    return jsonify(_repo().puzzles_of_day(pid, local_day(request.args.get("day"))))


@api.post("/profiles/<int:pid>/casse-tetes/jour")
def submit_puzzle(pid: int):
    """{day, kind, grille: « 1234… », secondes, verifications} → {correct, result?, streak?}."""
    require_profile(pid)
    d = request.get_json(silent=True) or {}
    try:
        return jsonify(_repo().submit_puzzle(pid, local_day(d.get("day")), d.get("kind"), d.get("grille", ""),
                                             d.get("secondes", 0), d.get("verifications", 0)))
    except PuzzleError as e:
        return jsonify(error=str(e)), 400


@api.get("/profiles/<int:pid>/defi")
def daily_status(pid: int):
    """Défi du jour : fait aujourd'hui ?, série, 7 derniers jours. `day` : la date locale de l'appareil."""
    require_profile(pid)
    return jsonify(_repo().daily_status(pid, local_day(request.args.get("day"))))


@api.errorhandler(PinError)
def _pin_error(e: PinError):
    return jsonify(error=str(e), pin=type(e).__name__), e.status


@api.get("/profiles/<int:pid>/parents")
def parent_status(pid: int):
    """L'espace parents a-t-il un code ? et une demande « code oublié » en cours ?"""
    require_profile(pid)
    return jsonify(_repo().parent_status(pid))


@api.post("/profiles/<int:pid>/parents/code")
def parent_set_pin(pid: int):
    """Choisir le code (la première fois), ou le changer (avec l'ancien)."""
    require_profile(pid)
    data = _body()
    _repo().set_parent_pin(pid, data.get("pin"), data.get("current"))
    return jsonify(_repo().parent_status(pid))


@api.post("/profiles/<int:pid>/parents/oubli")
def parent_forget_pin(pid: int):
    require_profile(pid)
    return jsonify(_repo().forget_parent_pin(pid))


@api.post("/profiles/<int:pid>/suivi")
def parent_report(pid: int):
    """Suivi des parents, avec le code : la semaine (7 jours glissants jusqu'au jour local de l'enfant), les notions…"""
    require_profile(pid)
    data = _body()
    opened = _repo().check_parent_pin(pid, data.get("pin"))
    return jsonify({**_repo().parent_report(pid, local_day(data.get("day"))), **opened})


@api.get("/profiles/<int:pid>/equipage")
def crew_roster(pid: int):
    """L'équipage : les 15 membres possibles, qui est à bord, et où en est chaque île."""
    require_profile(pid)
    repo = _repo()
    world = repo.get_world(pid)
    return jsonify(crew.roster(repo.parcours(pid), world["visited"] if world else []))


@api.get("/profiles/<int:pid>/enigmes")
def enigma_map(pid: int):
    """Les bouteilles à la mer (lisibles si leur membre d'équipage est à bord), les fragments et le journal."""
    require_profile(pid)
    repo = _repo()
    progress = repo.enigma_progress(pid)
    data = enigmes.bottles(crew.recruited(repo.parcours(pid)), progress)
    finale = ile_oubliee.conditions(progress)
    if finale["resolue"]:
        # la dernière page du journal, écrite par tout l'équipage sous le grand arbre
        data["journal"].append(ile_oubliee.reward()["journal"])
    return jsonify({**data, "ileOubliee": finale})


def _readable_enigme(pid: int, eid: str) -> enigmes.Enigme:
    e = enigmes.ENIGMES.get(eid)
    if not e:
        raise ValidationError("Cette bouteille n'existe pas.")
    repo = _repo()
    aboard = crew.recruited(repo.parcours(pid))
    progress = repo.enigma_progress(pid)
    left = enigmes.waiting(e, progress)
    if left and all(m in aboard for m in e.metiers):
        raise ValidationError(f"Ce papier ne se lit qu'avec tous les autres morceaux de la carte d'Odile : il en manque encore {left}.")
    if not enigmes.readable(e, aboard, progress):
        noms = enigmes.missing(e, aboard)
        qui = f"{noms[0]} saurait" if len(noms) == 1 else f"{noms[0]} et {noms[1]} sauraient, ensemble"
        raise ValidationError(f"Personne à bord ne sait lire ce message. {qui}, peut-être…")
    return e


@api.get("/profiles/<int:pid>/enigmes/<eid>")
def enigma_detail(pid: int, eid: str):
    require_profile(pid)
    e = _readable_enigme(pid, eid)
    return jsonify(enigmes.detail(e, _repo().enigma_progress(pid)))


@api.post("/profiles/<int:pid>/enigmes/<eid>")
def enigma_answer(pid: int, eid: str):
    """Réponse à l'étape en cours : {etape, reponse}."""
    require_profile(pid)
    e = _readable_enigme(pid, eid)
    repo = _repo()
    data = _body()
    try:
        progress = repo.enigma_progress(pid)
        result, p = enigmes.answer(e, progress.get(eid), int(data.get("etape", -1)), data.get("reponse"),
                                   enigmes.reward(e, progress))
    except (TypeError, ValueError) as err:
        raise ValidationError(str(err) or "Réponse invalide.") from err
    repo.save_enigma_progress(pid, eid, p["step"], p["misses"], bool(p["solved_at"]),
                              enigmes.slot_of(e, progress) if e in enigmes.STORY else None)
    if "recompense" in result:
        repo.add_gold(pid, e.gold)
        repo.add_xp(pid, enigmes.XP)
    return jsonify(result)


def _open_finale(pid: int) -> dict[str, Any]:
    """La progression de la finale ; refusée tant que l'île est dans le brouillard."""
    progress = _repo().enigma_progress(pid)
    c = ile_oubliee.conditions(progress)
    if not c["ouverte"]:
        raise ValidationError("L'Île Oubliée est encore cachée dans le brouillard : il faut toute la carte d'Odile "
                              "et les cinq secrets du brouillard.")
    return progress.get(ile_oubliee.FINALE_ID) or {}


@api.get("/profiles/<int:pid>/ile-oubliee")
def finale_detail(pid: int):
    """La grande énigme finale (si l'île est sortie du brouillard)."""
    require_profile(pid)
    return jsonify(ile_oubliee.detail(_open_finale(pid)))


@api.post("/profiles/<int:pid>/ile-oubliee")
def finale_answer(pid: int):
    """Réponse à l'étape en cours de la finale : {etape, reponse}."""
    require_profile(pid)
    progress = _open_finale(pid)
    data = _body()
    try:
        result, p = ile_oubliee.answer(progress, int(data.get("etape", -1)), data.get("reponse"))
    except (TypeError, ValueError) as err:
        raise ValidationError(str(err) or "Réponse invalide.") from err
    repo = _repo()
    repo.save_enigma_progress(pid, ile_oubliee.FINALE_ID, p["step"], p["misses"], bool(p["solved_at"]))
    if "recompense" in result:
        repo.add_gold(pid, ile_oubliee.FINALE.gold)
        repo.add_xp(pid, ile_oubliee.FINALE.xp)
    return jsonify(result)


@api.errorhandler(FriendError)
def _friend_error(e: FriendError):
    return jsonify(error=str(e)), 400


@api.get("/profiles/<int:pid>/amis")
def friends(pid: int):
    """Mon code d'ami, mes amis, les demandes reçues et envoyées."""
    require_profile(pid)
    return jsonify(_repo().friends(pid))


@api.post("/profiles/<int:pid>/amis")
def add_friend(pid: int):
    """Ajouter un ami avec son code : {code}. La demande doit être acceptée (sauf s'il m'avait déjà demandé)."""
    require_profile(pid)
    result = _repo().add_friend(pid, _body().get("code"))
    return jsonify({**result, **_repo().friends(pid)})


@api.post("/profiles/<int:pid>/amis/<int:fid>/accepter")
def accept_friend(pid: int, fid: int):
    require_profile(pid)
    _repo().accept_friend(pid, fid)
    return jsonify(_repo().friends(pid))


@api.delete("/profiles/<int:pid>/amis/<int:fid>")
def remove_friend(pid: int, fid: int):
    """Refuser une demande, l'annuler, ou retirer un ami."""
    require_profile(pid)
    _repo().remove_friend(pid, fid)
    return jsonify(_repo().friends(pid))


@api.get("/profiles/<int:pid>/amis/<int:fid>")
def friend_stats(pid: int, fid: int):
    """Les stats d'un ami, à côté des miennes."""
    require_profile(pid)
    return jsonify(_repo().friend_stats(pid, fid))


@api.get("/profiles/<int:pid>/defis")
def challenges(pid: int):
    """Mes défis entre amis : à relever, à terminer, en attente, derniers résultats."""
    require_profile(pid)
    return jsonify(_repo().challenges(pid))


@api.post("/profiles/<int:pid>/defis")
def create_challenge(pid: int):
    """Défier un ami : {ami, reglages: {skill, theme, level, rounds, roundTime}}."""
    require_profile(pid)
    data = _body()
    try:
        friend = int(data.get("ami"))
    except (TypeError, ValueError):
        raise FriendError("Choisis un ami à défier.")
    return jsonify(_repo().create_challenge(pid, friend, data.get("reglages"))), 201


@api.get("/profiles/<int:pid>/defis/<int:cid>")
def challenge(pid: int, cid: int):
    require_profile(pid)
    return jsonify(_repo().challenge(pid, cid))


@api.post("/profiles/<int:pid>/defis/<int:cid>/question")
def challenge_question(pid: int, cid: int):
    """La question en cours de ma course (le chrono part au premier envoi)."""
    require_profile(pid)
    return jsonify(_repo().challenge_question(pid, cid))


@api.post("/profiles/<int:pid>/defis/<int:cid>/reponse")
def challenge_answer(pid: int, cid: int):
    """{index, reponse} ; reponse null : le temps est écoulé."""
    require_profile(pid)
    data = _body()
    return jsonify(_repo().challenge_answer(pid, cid, data.get("index"), data.get("reponse")))


@api.get("/profiles/<int:pid>/expeditions")
def expeditions(pid: int):
    """Mes expéditions vers l'Île Oubliée en cours (et les invitations reçues)."""
    require_profile(pid)
    return jsonify(_repo().expeditions(pid))


@api.post("/profiles/<int:pid>/expeditions")
def create_expedition(pid: int):
    """Partir à l'Île Oubliée avec un ami : {ami}."""
    require_profile(pid)
    try:
        friend = int(_body().get("ami"))
    except (TypeError, ValueError):
        raise FriendError("Choisis un ami à emmener.")
    return jsonify(_repo().create_expedition(pid, friend)), 201


@api.get("/profiles/<int:pid>/expeditions/<int:xid>")
def expedition(pid: int, xid: int):
    require_profile(pid)
    return jsonify(_repo().expedition(pid, xid))


@api.post("/profiles/<int:pid>/expeditions/<int:xid>")
def expedition_answer(pid: int, xid: int):
    """Réponse à l'étape en cours, si c'est mon tour : {etape, reponse}."""
    require_profile(pid)
    data = _body()
    return jsonify(_repo().expedition_answer(pid, xid, data.get("etape"), data.get("reponse")))


@api.delete("/profiles/<int:pid>/expeditions/<int:xid>")
def cancel_expedition(pid: int, xid: int):
    require_profile(pid)
    _repo().cancel_expedition(pid, xid)
    return jsonify(_repo().expeditions(pid))


@api.get("/chantier")
def shipyard_catalog():
    """Le catalogue du chantier naval : décorations du bateau, prix en pièces d'or et couleurs."""
    return jsonify({"categories": shipyard.CATEGORIES, "items": shipyard.catalog()})


@api.post("/profiles/<int:pid>/chantier/achat")
def buy(pid: int):
    require_profile(pid)
    return jsonify(_repo().buy(pid, str(_body().get("item", ""))))


@api.put("/profiles/<int:pid>/bateau")
def set_boat(pid: int):
    require_profile(pid)
    return jsonify(_repo().set_look(pid, _body()))


@api.get("/profiles/<int:pid>/epaves")
def list_wrecks(pid: int):
    """Les épaves de l'archipel : une par erreur à revoir (les plus anciennes), avec sa position sur la carte."""
    require_profile(pid)
    return jsonify(_repo().wrecks(pid))


@api.get("/profiles/<int:pid>/mistakes")
def list_mistakes(pid: int):
    require_profile(pid)
    return jsonify(_repo().all_mistakes(pid, 100))


@api.get("/profiles/<int:pid>/metiers")
def profile_metiers(pid: int):
    """Métiers avec la progression du profil : étoiles par étape et étapes débloquées."""
    require_profile(pid)
    repo = _repo()
    world = repo.get_world(pid)
    return jsonify(campaigns.catalog(repo.parcours(pid), world["visited"] if world else []))


@api.get("/profiles/<int:pid>/monde")
def get_world(pid: int):
    """Le bateau du profil dans l'archipel (null s'il n'a jamais navigué)."""
    require_profile(pid)
    return jsonify(_repo().get_world(pid))


@api.put("/profiles/<int:pid>/monde")
def save_world(pid: int):
    require_profile(pid)
    try:
        x, y, dock, visited, explored = campaigns.clean_world(_body(), _repo().parcours(pid))
    except ValueError as e:
        raise ValidationError(str(e))
    return jsonify(_repo().save_world(pid, x, y, dock, visited, explored))


# ----------------------------------------------------------------- sessions
@api.post("/sessions")
def start_session():
    data = _body()
    try:
        pid = int(data.get("profileId"))
    except (TypeError, ValueError):
        raise SessionError("profileId manquant.")
    require_profile(pid)
    return jsonify(_sessions().start(pid, data.get("mode", "training"), data.get("skill"), data.get("etape"),
                                     data.get("day"))), 201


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
