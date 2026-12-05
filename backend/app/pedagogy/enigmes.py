"""Le secret de l'archipel : les bouteilles à la mer de la Capitaine Odile Brouillon.

Chaque énigme (`enigmes/<métier>.toml`) ne se lit qu'avec le membre d'équipage de ce métier à bord
(son île est terminée) : la culture du métier est la clé. Elle se joue en quelques étapes, chacune une
question de CM2 précédée d'une explication du membre d'équipage. La résoudre rapporte un fragment de
la carte d'Odile, de l'or et une page de son journal.

Jamais bloqué : après deux essais ratés sur une étape, la correction est donnée et on passe à la suite.
"""
from __future__ import annotations

import tomllib
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from .campaigns import METIERS, MONDE
from .crew import CREW, member
from .diagnosis import diagnose
from .generators import Question, check_answer

ENIGMES_DIR = Path(__file__).parent / "enigmes"
# une énigme par membre d'équipage : la carte d'Odile compte autant de fragments
FRAGMENTS_TOTAL = len(CREW)
TRIES = 2  # essais par étape avant qu'on donne la correction
XP = 20
# distance minimale entre une bouteille et le centre d'une île (rayon 150 sur la carte, plus la côte)
BOTTLE_CLEARANCE = 230


@dataclass
class EnigmeEtape:
    id: str
    culture: str
    question: Question
    tableau: dict[str, Any] | None = None


@dataclass
class Enigme:
    id: str
    ordre: int
    metier: str
    titre: str
    icone: str
    lieu: tuple[int, int]
    decouverte: str
    message: str
    coco: str | None
    etapes: list[EnigmeEtape]
    recompense: dict[str, Any] = field(default_factory=dict)
    journal: dict[str, str] = field(default_factory=dict)

    @property
    def gold(self) -> int:
        return int(self.recompense.get("or", 0))


def _text(raw: Any) -> str:
    return str(raw or "").strip()


def _decimals(value: float) -> int:
    s = f"{value:g}"
    return len(s.split(".")[1]) if "." in s else 0


def parse_etape(raw: dict[str, Any], enigme_id: str) -> EnigmeEtape:
    where = f"{enigme_id}/{raw.get('id')}"
    choices = raw.get("choices")
    diagnostics = raw.get("diagnostics", {})
    if choices:
        answer: float = int(raw["correct"])
        if not 0 <= answer < len(choices):
            raise ValueError(f"{where} : `correct` hors des choix")
        traps = [[choices.index(k), v] for k, v in diagnostics.items()]
    else:
        answer = float(raw["answer"])
        traps = [[float(str(k).replace(",", ".")), v] for k, v in diagnostics.items()]
    q = Question(
        skill=raw.get("skill", "mesures"), level=3, prompt=_text(raw["text"]), answer=answer,
        explanation=list(raw.get("steps", [])), hints=list(raw.get("hints", [])), unit=raw.get("unit"),
        decimals=0 if choices else _decimals(answer), choices=list(choices) if choices else None,
        template=f"enigme:{where}", traps=traps,
    )
    return EnigmeEtape(raw["id"], _text(raw.get("culture")), q, raw.get("tableau"))


def parse_enigme(data: dict[str, Any], source: str) -> Enigme:
    metier = data["metier"]
    if metier not in METIERS or metier not in CREW:
        raise ValueError(f"{source} : métier inconnu « {metier} »")
    x, y = int(data["lieu"]["x"]), int(data["lieu"]["y"])
    if not (0 <= x <= MONDE[0] and 0 <= y <= MONDE[1]):
        raise ValueError(f"{source} : bouteille hors de la carte")
    for m in METIERS.values():
        if (m.ile.x - x) ** 2 + (m.ile.y - y) ** 2 < BOTTLE_CLEARANCE ** 2:
            raise ValueError(f"{source} : bouteille trop près de {m.ile.nom} (on ne pourrait pas l'atteindre)")
    etapes = [parse_etape(e, data["id"]) for e in data["etape"]]
    if not etapes:
        raise ValueError(f"{source} : aucune étape")
    return Enigme(
        id=data["id"], ordre=int(data.get("ordre", 99)), metier=metier, titre=data["titre"], icone=data.get("icone", "🍾"),
        lieu=(x, y), decouverte=_text(data.get("decouverte")), message=_text(data.get("message")),
        coco=_text(data.get("coco")) or None, etapes=etapes,
        recompense={**data.get("recompense", {}), "texte": _text(data.get("recompense", {}).get("texte"))},
        journal={"titre": data.get("journal", {}).get("titre", ""), "texte": _text(data.get("journal", {}).get("texte"))},
    )


def load_enigmes(directory: Path = ENIGMES_DIR) -> dict[str, Enigme]:
    out: dict[str, Enigme] = {}
    for path in sorted(directory.glob("*.toml")):
        with path.open("rb") as f:
            e = parse_enigme(tomllib.load(f), path.name)
        if e.id in out:
            raise ValueError(f"{path.name} : énigme « {e.id} » en double")
        out[e.id] = e
    return dict(sorted(out.items(), key=lambda kv: kv[1].ordre))


ENIGMES: dict[str, Enigme] = load_enigmes()


# --------------------------------------------------------------------------- lecture
def readable(e: Enigme, aboard: list[str]) -> bool:
    return e.metier in aboard


def bottles(aboard: list[str], progress: dict[str, dict[str, Any]]) -> dict[str, Any]:
    """La carte des bouteilles, les fragments trouvés et les pages du journal."""
    out, journal = [], []
    for e in ENIGMES.values():
        p = progress.get(e.id, {})
        solved = bool(p.get("solved_at"))
        out.append({
            "id": e.id, "titre": e.titre, "icone": e.icone, "x": e.lieu[0], "y": e.lieu[1],
            "membre": member(e.metier), "lisible": readable(e, aboard), "resolue": solved,
            "etape": min(int(p.get("step", 0)), len(e.etapes)), "etapes": len(e.etapes),
        })
        if solved:
            journal.append({"id": e.id, "titre": e.journal["titre"], "texte": e.journal["texte"]})
    return {"bouteilles": out, "fragments": {"trouves": len(journal), "total": FRAGMENTS_TOTAL}, "journal": journal}


def _etape_public(e: EnigmeEtape) -> dict[str, Any]:
    return {"id": e.id, "culture": e.culture, "tableau": e.tableau, "question": e.question.public()}


def _reward(e: Enigme) -> dict[str, Any]:
    return {"texte": e.recompense["texte"], "or": e.gold, "xp": XP,
            "journal": {"id": e.id, "titre": e.journal["titre"], "texte": e.journal["texte"]}}


def detail(e: Enigme, progress: dict[str, Any] | None) -> dict[str, Any]:
    p = progress or {}
    solved = bool(p.get("solved_at"))
    return {
        "id": e.id, "titre": e.titre, "icone": e.icone, "membre": member(e.metier),
        "decouverte": e.decouverte, "message": e.message, "coco": e.coco,
        "etapes": [_etape_public(s) for s in e.etapes],
        "etape": len(e.etapes) if solved else min(int(p.get("step", 0)), len(e.etapes) - 1),
        "essais": int(p.get("misses", 0)), "resolue": solved,
        "recompense": _reward(e) if solved else None,
    }


# --------------------------------------------------------------------------- réponse
def answer(e: Enigme, progress: dict[str, Any] | None, index: int, raw: Any) -> tuple[dict[str, Any], dict[str, Any]]:
    """Corrige l'étape `index`. Renvoie (résultat pour le client, nouvelle progression à enregistrer)."""
    p = {"step": 0, "misses": 0, "solved_at": None, **(progress or {})}
    if p["solved_at"]:
        raise ValueError("Cette énigme est déjà résolue.")
    if index != p["step"]:
        raise ValueError("Ce n'est pas l'étape en cours.")
    q = e.etapes[index].question
    ok = check_answer(q, raw)
    result: dict[str, Any] = {"correct": ok, "etape": index}
    if ok or p["misses"] + 1 >= TRIES:
        # juste, ou deuxième essai raté : on montre la correction et on passe à la suite
        result.update(expected=q.expected_label(), unit=None if q.choices else q.unit, explanation=q.explanation,
                      diagnostic=None if ok else diagnose(q, raw), next=True)
        p["step"], p["misses"] = index + 1, 0
        if p["step"] >= len(e.etapes):
            p["solved_at"] = True
            result["recompense"] = _reward(e)
    else:
        # premier essai raté : une piste, et on réessaie
        p["misses"] += 1
        result.update(diagnostic=diagnose(q, raw), hint=q.hints[0] if q.hints else None, next=False)
    return result, p
