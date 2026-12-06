"""Le secret de l'archipel, dernier chapitre : l'Île Oubliée.

Elle sort du brouillard quand la carte d'Odile est complète (ses 15 morceaux) et que les 5 secrets du
brouillard sont trouvés. On y navigue alors pour la grande énigme finale (`ile_oubliee.toml`) : six étapes,
chacune expliquée par un membre d'équipage et reprenant un des secrets. Mêmes règles que les bouteilles :
une piste après la première erreur, la correction après la deuxième, jamais bloqué.

La finale se joue seul, ou à deux avec un ami (`expeditions.py`) : chacun répond à son tour.
Sa progression est rangée avec celle des bouteilles, sous l'identifiant `FINALE_ID`.
"""
from __future__ import annotations

import tomllib
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from .crew import CREW, member
from .enigmes import ENIGMES, ILE_OUBLIEE, EnigmeEtape, answer as answer_step, parse_etape

FINALE_ID = "ile-oubliee"
SOURCE = Path(__file__).parent / "ile_oubliee.toml"


@dataclass
class Finale:
    titre: str
    icone: str
    arrivee: str
    coco: str
    etapes: list[EnigmeEtape]
    secrets: list[str]  # l'icône du secret repris à chaque étape ("" : aucun)
    nom: str
    gold: int
    xp: int
    texte: str
    journal: dict[str, str]


def load_finale(path: Path = SOURCE) -> Finale:
    with path.open("rb") as f:
        data = tomllib.load(f)
    etapes, secrets = [], []
    for raw in data["etape"]:
        if raw.get("par") not in CREW:
            raise ValueError(f"{path.name}/{raw.get('id')} : `par` doit être un membre d'équipage")
        etapes.append(parse_etape(raw, FINALE_ID))
        secrets.append(raw.get("secret", ""))
    known = {e.secret["icone"] for e in ENIGMES.values() if e.secret}
    if set(secrets) - {""} != known:
        raise ValueError(f"{path.name} : la traversée doit reprendre chacun des secrets du brouillard")
    r = data["recompense"]
    return Finale(
        titre=data["titre"], icone=data.get("icone", "🏝️"), arrivee=data["arrivee"].strip(),
        coco=data.get("coco", "").strip(), etapes=etapes, secrets=secrets, nom=r["nom"], gold=int(r["or"]),
        xp=int(r["xp"]), texte=r["texte"].strip(),
        journal={"titre": data["journal"]["titre"], "texte": data["journal"]["texte"].strip()},
    )


FINALE = load_finale()


def conditions(progress: dict[str, dict[str, Any]]) -> dict[str, Any]:
    """Ce qu'il faut pour que l'île sorte du brouillard : toute la carte d'Odile et les 5 secrets."""
    solved = {k for k, v in progress.items() if v.get("solved_at")}
    cartes = [e for e in ENIGMES.values() if not e.aide]
    duos = [e for e in ENIGMES.values() if e.aide]
    carte = sum(1 for e in cartes if e.id in solved)
    secrets = sum(1 for e in duos if e.id in solved)
    done = FINALE_ID in solved
    return {
        "x": ILE_OUBLIEE[0], "y": ILE_OUBLIEE[1],
        "carte": {"trouves": carte, "total": len(cartes)},
        "secrets": {"trouves": secrets, "total": len(duos)},
        "ouverte": carte == len(cartes) and secrets == len(duos),
        "resolue": done,
        "nom": FINALE.nom if done else None,
    }


def reward() -> dict[str, Any]:
    return {"texte": FINALE.texte, "or": FINALE.gold, "xp": FINALE.xp, "nom": FINALE.nom,
            "journal": {"id": FINALE_ID, "titre": FINALE.journal["titre"], "texte": FINALE.journal["texte"], "secret": False},
            "fragment": None, "secret": None}


def public_steps() -> list[dict[str, Any]]:
    return [{"id": s.id, "culture": s.culture, "tableau": s.tableau, "par": s.par, "secret": sec,
             "membre": member(s.par), "question": s.question.public()}
            for s, sec in zip(FINALE.etapes, FINALE.secrets)]


def detail(progress: dict[str, Any] | None) -> dict[str, Any]:
    p = progress or {}
    solved = bool(p.get("solved_at"))
    n = len(FINALE.etapes)
    return {
        "titre": FINALE.titre, "icone": FINALE.icone, "arrivee": FINALE.arrivee, "coco": FINALE.coco,
        "etapes": public_steps(),
        "etape": n if solved else min(int(p.get("step", 0)), n - 1),
        "essais": int(p.get("misses", 0)), "resolue": solved,
        "recompense": reward() if solved else None,
    }


def answer(progress: dict[str, Any] | None, index: int, raw: Any) -> tuple[dict[str, Any], dict[str, Any]]:
    return answer_step(FINALE, progress, index, raw, reward())
