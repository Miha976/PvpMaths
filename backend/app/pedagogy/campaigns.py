"""Campagnes « métiers » : on se met dans la peau d'un métier, mission après mission.

Un fichier `metiers/<metier>.toml` décrit tout un métier, sans code :

    metier = "developpeur"
    titre = "Développeur·se"
    icone = "💻"
    description = "…"

    [[mission]]
    id = "appli-ecole"
    titre = "Coder une application pour une école"
    decor = "ville"                                 # paysage autour du lac (voir DECORS)
    ambiance = "soir"                               # moment de la journée, météo (voir AMBIANCES)
    poursuivant = { nom = "…", icone = "🚤", texte = "…" }   # concurrent, orage… adapté au métier
    relance = ["dev-relance-lignes", …]            # questions plus faciles quand on est rattrapé

    [[mission.etape]]
    id = "demande-client"
    titre = "Répondre à la demande du client"
    contexte = "La directrice veut…"
    questions = ["dev-comptes-eleves", …]          # dans l'ordre de l'histoire

    [[q]]                                           # les situations, au format de la banque (bank.py)
    id = "dev-comptes-eleves"
    …

Les situations d'un métier ne sont pas ajoutées à la banque « vraie vie » : leurs énoncés supposent
le contexte de la mission. Chaque question est tirée au niveau atteint par l'enfant dans sa notion.
Les étapes se débloquent dans l'ordre, sur l'ensemble du métier.
"""
from __future__ import annotations

import tomllib
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from . import bank
from .bank import BankError, Situation

METIERS_DIR = Path(__file__).parent / "metiers"
# Paysage des rives et de l'arrivée : il va avec le métier (ferme pour l'agriculteur, port pour le marin…).
DECORS = ("lac", "usine", "ville", "chantier", "ferme", "foret", "port", "montagne", "stade", "observatoire")
# Ciel et lumière : ils vont avec l'histoire de la mission et son poursuivant (la nuit, l'orage…).
AMBIANCES = ("jour", "aube", "soir", "nuit", "orage")


@dataclass
class Etape:
    key: str               # "metier/mission/etape", identifiant stable en base
    id: str
    titre: str
    contexte: str
    questions: list[str]


@dataclass
class Mission:
    id: str
    titre: str
    decor: str
    ambiance: str
    poursuivant: dict[str, str]
    relance: list[str]
    etapes: list[Etape]


@dataclass
class Metier:
    key: str
    titre: str
    icone: str
    description: str
    missions: list[Mission]
    situations: dict[str, Situation] = field(default_factory=dict)

    def etapes(self) -> list[tuple[Mission, Etape]]:
        return [(m, e) for m in self.missions for e in m.etapes]


def _require(data: dict[str, Any], key: str, where: str) -> Any:
    if not data.get(key):
        raise BankError(f"{where} : champ `{key}` manquant")
    return data[key]


def parse_metier(data: dict[str, Any], source: str, seen_ids: set[str]) -> Metier:
    key = _require(data, "metier", source)
    situations = {s.id: s for s in bank.parse_situations(data.get("q", []), key, source, [key], seen_ids)}
    missions: list[Mission] = []
    mission_ids: set[str] = set()

    def check_refs(ids: list[str], where: str) -> list[str]:
        if not ids:
            raise BankError(f"{where} : aucune question")
        for qid in ids:
            if qid not in situations:
                raise BankError(f"{where} : question inconnue {qid}")
        return list(ids)

    for raw_m in _require(data, "mission", source):
        mid = _require(raw_m, "id", source)
        where = f"{key}/{mid}"
        if mid in mission_ids:
            raise BankError(f"mission en double : {where}")
        mission_ids.add(mid)
        decor = raw_m.get("decor", "lac")
        if decor not in DECORS:
            raise BankError(f"{where} : décor inconnu {decor}")
        ambiance = raw_m.get("ambiance", "jour")
        if ambiance not in AMBIANCES:
            raise BankError(f"{where} : ambiance inconnue {ambiance}")
        poursuivant = _require(raw_m, "poursuivant", where)
        for champ in ("nom", "icone", "texte"):
            _require(poursuivant, champ, f"{where}.poursuivant")
        etapes: list[Etape] = []
        for raw_e in _require(raw_m, "etape", where):
            eid = _require(raw_e, "id", where)
            ewhere = f"{where}/{eid}"
            if any(e.id == eid for e in etapes):
                raise BankError(f"étape en double : {ewhere}")
            etapes.append(Etape(ewhere, eid, _require(raw_e, "titre", ewhere), _require(raw_e, "contexte", ewhere),
                                check_refs(raw_e.get("questions", []), ewhere)))
        relance = check_refs(raw_m.get("relance", []), f"{where}.relance")
        missions.append(Mission(mid, _require(raw_m, "titre", where), decor, ambiance, dict(poursuivant), relance, etapes))

    return Metier(key, _require(data, "titre", source), data.get("icone", "🧭"), data.get("description", ""),
                  missions, situations)


def load_metiers(directory: Path = METIERS_DIR) -> dict[str, Metier]:
    metiers: dict[str, Metier] = {}
    # les identifiants de situations restent uniques avec la banque : le cahier d'erreurs les mélange
    seen_ids = {s.id for s in bank.BANK}
    for path in sorted(directory.glob("*.toml")):
        m = parse_metier(tomllib.loads(path.read_text(encoding="utf-8")), path.name, seen_ids)
        if m.key in metiers or m.key in bank.THEMES:
            raise BankError(f"métier en double ou confondu avec un thème : {m.key}")
        metiers[m.key] = m
    return metiers


METIERS: dict[str, Metier] = load_metiers()


def find_etape(key: str) -> tuple[Metier, Mission, Etape] | None:
    metier = METIERS.get(key.split("/", 1)[0])
    if not metier:
        return None
    for mission, etape in metier.etapes():
        if etape.key == key:
            return metier, mission, etape
    return None


def is_unlocked(key: str, stars: dict[str, int]) -> bool:
    """Une étape est ouverte si c'est la première du métier ou si la précédente est réussie."""
    found = find_etape(key)
    if not found:
        return False
    order = [e.key for _, e in found[0].etapes()]
    i = order.index(key)
    return i == 0 or stars.get(order[i - 1], 0) > 0


def catalog(stars: dict[str, int] | None = None) -> list[dict[str, Any]]:
    """Métiers, missions et étapes, avec la progression du profil si elle est fournie."""
    stars = stars or {}
    out = []
    for metier in METIERS.values():
        missions = []
        for m in metier.missions:
            etapes = [{"key": e.key, "id": e.id, "titre": e.titre, "questions": len(e.questions),
                       "stars": stars.get(e.key, 0), "unlocked": is_unlocked(e.key, stars)} for e in m.etapes]
            missions.append({
                "id": m.id, "titre": m.titre, "decor": m.decor, "ambiance": m.ambiance, "poursuivant": m.poursuivant, "etapes": etapes,
                "unlocked": etapes[0]["unlocked"], "completed": all(e["stars"] > 0 for e in etapes),
                "stars": sum(e["stars"] for e in etapes), "maxStars": 3 * len(etapes),
            })
        out.append({"key": metier.key, "titre": metier.titre, "icone": metier.icone,
                    "description": metier.description, "missions": missions})
    return out
