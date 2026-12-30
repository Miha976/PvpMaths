"""Campagnes « métiers » : on se met dans la peau d'un métier, mission après mission.

Un fichier `metiers/<metier>.toml` décrit tout un métier, sans code :

    metier = "developpeur"
    titre = "Développeur·se"
    icone = "💻"
    description = "…"
    # île du monde de l'aventure : nom, paysage, météo, position sur la carte, étoiles pour l'atteindre
    ile = { nom = "Île Néon", biome = "neon", climat = "orage", x = 2800, y = 2200, etoiles = 37 }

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
    pnj = { nom = "Mme Diallo, la directrice", icone = "👩‍🏫" }   # facultatif : qui on rencontre sur l'île
    questions = ["dev-comptes-eleves", …]          # dans l'ordre de l'histoire

    [[q]]                                           # les situations, au format de la banque (bank.py)
    id = "dev-comptes-eleves"
    …

Les situations d'un métier ne sont pas ajoutées à la banque « vraie vie » : leurs énoncés supposent
le contexte de la mission. Chaque question est tirée au niveau atteint par l'enfant dans sa notion.
Les étapes se débloquent dans l'ordre. Quelles îles sont ouvertes, et à quelle longueur, dépend du parcours
du profil (parcours.py) : `ile.etoiles` ne sert plus qu'à ranger les îles des profils qui jouaient déjà.
"""
from __future__ import annotations

import tomllib
from dataclasses import dataclass, field
from pathlib import Path
from typing import TYPE_CHECKING, Any

from . import bank
from .bank import BankError, Situation

METIERS_DIR = Path(__file__).parent / "metiers"
# Paysage des rives et de l'arrivée : il va avec le métier (ferme pour l'agriculteur, port pour le marin…).
DECORS = ("lac", "usine", "ville", "chantier", "ferme", "foret", "port", "montagne", "stade", "observatoire")
# Ciel et lumière : ils vont avec l'histoire de la mission et son poursuivant (la nuit, l'orage…).
AMBIANCES = ("jour", "aube", "soir", "nuit", "orage")
# Monde de l'aventure : chaque métier est une île, avec son paysage (biome) et sa météo (climat).
BIOMES = ("marees", "doree", "prairie", "epices", "brumes", "echos", "stade", "jungle", "chantier",
          "cimes", "neon", "soie", "engrenages", "volcan", "nuit")
CLIMATS = ("soleil", "pluie", "orage", "neige", "brouillard", "cendres", "etoiles", "vapeur", "vent",
           "petales", "farine", "chaleur")
# Personne rencontrée sur l'île quand l'étape n'en précise pas.
PNJ_DEFAUT = {"nom": "Un habitant de l'île", "icone": "🧑"}
# Taille de la carte du monde, en pixels du jeu : les îles doivent y tenir.
MONDE = (4400, 2600)

if TYPE_CHECKING:
    from .parcours import Parcours


ADVANCED_LEVEL = bank.ADVANCED_LEVEL  # la 5e


@dataclass
class Ile:
    nom: str
    biome: str
    climat: str
    x: int
    y: int
    etoiles: int           # ancien seuil d'étoiles : range les îles des profils qui jouaient avant le parcours

    def as_dict(self) -> dict[str, Any]:
        return {"nom": self.nom, "biome": self.biome, "climat": self.climat, "x": self.x, "y": self.y,
                "etoiles": self.etoiles}


@dataclass
class Etape:
    key: str               # "metier/mission/etape", identifiant stable en base
    id: str
    titre: str
    contexte: str
    questions: list[str]
    # personne qu'on rencontre sur l'île pour cette étape (elle donne le contexte)
    pnj: dict[str, str] = field(default_factory=lambda: dict(PNJ_DEFAUT))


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
    ile: Ile
    missions: list[Mission]
    situations: dict[str, Situation] = field(default_factory=dict)

    @property
    def avances(self) -> list[Situation]:
        """Situations des niveaux avancés (5e et au-delà) : elles remplacent celles de l'étape pour un joueur
        qui a dépassé la 6e dans la notion de la question."""
        return [s for s in self.situations.values() if min(s.levels) >= ADVANCED_LEVEL]

    def etapes(self) -> list[tuple[Mission, Etape]]:
        return [(m, e) for m in self.missions for e in m.etapes]


def _require(data: dict[str, Any], key: str, where: str) -> Any:
    if not data.get(key):
        raise BankError(f"{where} : champ `{key}` manquant")
    return data[key]


def parse_ile(raw: Any, where: str) -> Ile:
    if not isinstance(raw, dict):
        raise BankError(f"{where} : champ `ile` manquant")
    nom = _require(raw, "nom", f"{where}.ile")
    biome, climat = raw.get("biome"), raw.get("climat")
    if biome not in BIOMES:
        raise BankError(f"{where}.ile : biome inconnu {biome}")
    if climat not in CLIMATS:
        raise BankError(f"{where}.ile : climat inconnu {climat}")
    x, y, etoiles = raw.get("x"), raw.get("y"), raw.get("etoiles", 0)
    if not all(isinstance(v, int) for v in (x, y, etoiles)) or etoiles < 0:
        raise BankError(f"{where}.ile : x, y et etoiles doivent être des entiers positifs")
    if not (0 < x < MONDE[0] and 0 < y < MONDE[1]):
        raise BankError(f"{where}.ile : position hors de la carte {MONDE}")
    return Ile(nom, biome, climat, x, y, etoiles)


def parse_metier(data: dict[str, Any], source: str, seen_ids: set[str]) -> Metier:
    key = _require(data, "metier", source)
    situations = {s.id: s for s in bank.parse_situations([q for q in data.get("q", []) if not bank.is_advanced(q)],
                                                         key, source, [key], seen_ids)}
    situations.update({s.id: s for s in bank.ADVANCED_BY_METIER.get(key, [])})  # déjà dans la banque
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
            pnj = raw_e.get("pnj", PNJ_DEFAUT)
            if not isinstance(pnj, dict):
                raise BankError(f"{ewhere} : pnj doit être {{ nom = …, icone = … }}")
            for champ in ("nom", "icone"):
                _require(pnj, champ, f"{ewhere}.pnj")
            etapes.append(Etape(ewhere, eid, _require(raw_e, "titre", ewhere), _require(raw_e, "contexte", ewhere),
                                check_refs(raw_e.get("questions", []), ewhere), {"nom": pnj["nom"], "icone": pnj["icone"]}))
        relance = check_refs(raw_m.get("relance", []), f"{where}.relance")
        missions.append(Mission(mid, _require(raw_m, "titre", where), decor, ambiance, dict(poursuivant), relance, etapes))

    return Metier(key, _require(data, "titre", source), data.get("icone", "🧭"), data.get("description", ""),
                  parse_ile(data.get("ile"), key), missions, situations)


def load_metiers(directory: Path = METIERS_DIR) -> dict[str, Metier]:
    metiers: dict[str, Metier] = {}
    # les identifiants de situations restent uniques avec la banque : le cahier d'erreurs les mélange
    seen_ids = {s.id for s in bank.BANK}
    for path in sorted(directory.glob("*.toml")):
        m = parse_metier(tomllib.loads(path.read_text(encoding="utf-8")), path.name, seen_ids)
        if m.key in metiers or m.key in bank.THEMES:
            raise BankError(f"métier en double ou confondu avec un thème : {m.key}")
        metiers[m.key] = m
    noms = [m.ile.nom for m in metiers.values()]
    if len(set(noms)) != len(noms):
        raise BankError("deux îles portent le même nom")
    return metiers


METIERS: dict[str, Metier] = load_metiers()
_ETAPES: dict[str, tuple[Metier, Mission, Etape]] = {
    e.key: (metier, m, e) for metier in METIERS.values() for m, e in metier.etapes()
}


def find_etape(key: str) -> tuple[Metier, Mission, Etape] | None:
    return _ETAPES.get(key)


def total_stars(stars: dict[str, int]) -> int:
    """Étoiles gagnées dans toutes les étapes de tous les métiers (meilleur score de chaque étape)."""
    return sum(n for k, n in stars.items() if find_etape(k))


# Brouillard de la carte : cases de BROUILLARD px, 1 bit par case, ligne par ligne, en hexadécimal
BROUILLARD = 100
BROUILLARD_HEX = -(-(MONDE[0] // BROUILLARD) * (MONDE[1] // BROUILLARD) // 4)


def clean_world(data: dict[str, Any], parcours: "Parcours") -> tuple[int, int, str | None, list[str], str]:
    """Valide l'état du bateau envoyé par un appareil : position dans la carte, île connue et ouverte."""
    try:
        x, y = round(float(data["x"])), round(float(data["y"]))
    except (KeyError, TypeError, ValueError):
        raise ValueError("Position du bateau invalide.")
    x, y = min(max(x, 0), MONDE[0]), min(max(y, 0), MONDE[1])
    dock = data.get("dock")
    if dock not in METIERS or not parcours.unlocked(dock):
        dock = None
    raw = data.get("visited") or []
    visited = list(dict.fromkeys(k for k in raw if isinstance(k, str) and k in METIERS)) if isinstance(raw, list) else []
    if dock and dock not in visited:
        visited.append(dock)
    explored = data.get("explored") or ""
    if not isinstance(explored, str) or len(explored) > BROUILLARD_HEX or any(c not in "0123456789abcdef" for c in explored):
        raise ValueError("Carte explorée invalide.")
    return x, y, dock, visited, explored


def catalog(parcours: "Parcours | None" = None, visited: list[str] | None = None) -> list[dict[str, Any]]:
    """Métiers, missions et étapes. Avec le parcours d'un profil : seulement les étapes de chaque île à sa
    longueur (les premières îles du voyage sont plus courtes), sa progression, et les îles dans l'ordre du voyage."""
    stars = parcours.stars if parcours else {}
    keys = parcours.order if parcours else list(METIERS)
    out = []
    for key in keys:
        metier = METIERS[key]
        n_questions = parcours.questions(key) if parcours else None
        missions = []
        for m in (parcours.missions(key) if parcours else metier.missions):
            etapes = [{"key": e.key, "id": e.id, "titre": e.titre, "contexte": e.contexte, "pnj": e.pnj,
                       "questions": n_questions or len(e.questions),
                       "stars": stars.get(e.key, 0),
                       "unlocked": parcours.etape_unlocked(e.key) if parcours else False} for e in m.etapes]
            missions.append({
                "id": m.id, "titre": m.titre, "decor": m.decor, "ambiance": m.ambiance, "poursuivant": m.poursuivant, "etapes": etapes,
                "unlocked": etapes[0]["unlocked"], "completed": all(e["stars"] > 0 for e in etapes),
                "stars": sum(e["stars"] for e in etapes), "maxStars": 3 * len(etapes),
            })
        ile = metier.ile.as_dict() | {"unlocked": parcours.unlocked(key) if parcours else False}
        entry = {"key": metier.key, "titre": metier.titre, "icone": metier.icone,
                 "description": metier.description, "ile": ile, "missions": missions}
        if parcours:
            # trouvée : on y a accosté (ou commencé ses étapes) ; une île ouverte mais pas encore trouvée se cherche
            found = parcours.unlocked(key) and (key == parcours.start or parcours.started(key) or key in (visited or []))
            ile.update(rang=parcours.rank(key), terminee=parcours.done(key), courante=parcours.current == key,
                       depart=parcours.start == key, trouvee=found)
        out.append(entry)
    return out
