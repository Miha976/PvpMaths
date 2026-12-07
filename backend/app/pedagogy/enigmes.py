"""Le secret de l'archipel : les bouteilles à la mer de la Capitaine Odile Brouillon.

Chaque énigme (`enigmes/<métier>.toml`) ne se lit qu'avec le membre d'équipage de ce métier à bord
(son île est terminée) : la culture du métier est la clé. Elle se joue en quelques étapes, chacune une
question de CM2 précédée d'une explication du membre d'équipage. La résoudre rapporte un fragment de
la carte d'Odile, de l'or et une page de son journal.

Deux sortes de bouteilles :
- les 15 bouteilles d'Odile, une par métier : chacune rapporte un morceau de sa carte (`fragment` = la case
  de la carte, quadrillée en CARTE_COLS × CARTE_ROWS) ;
- les bouteilles à deux bouchons (`aide` = un deuxième métier) : il faut les deux membres d'équipage à bord,
  chacun explique ses étapes (`par`). Elles rapportent un des secrets du brouillard (`secret`), ce qu'il faudra
  pour aborder l'Île Oubliée.

L'histoire se lit dans l'ordre, quel que soit l'ordre des îles du voyage : la N-ième bouteille d'Odile
résolue donne toujours la N-ième page de son journal et le même morceau de carte, lue par le membre d'équipage
qui vient de monter à bord. Le message et la récompense d'une bouteille disent « le {rang} morceau » : le rang
est celui de la bouteille dans l'histoire du profil. La bouteille de l'astronome (l'`ordre` le plus grand) reste
la dernière : elle ne se lit qu'une fois les 14 autres résolues, et c'est elle qui montre l'Île Oubliée.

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
from .generators import Question, check_answer, skills_catalog

SKILLS = {s["key"] for s in skills_catalog()}
ENIGMES_DIR = Path(__file__).parent / "enigmes"
# une énigme par membre d'équipage : la carte d'Odile compte autant de fragments
FRAGMENTS_TOTAL = len(CREW)
CARTE_COLS, CARTE_ROWS = 5, 3  # la carte d'Odile, découpée en morceaux : un par case
# là où se cache l'Île Oubliée, au nord-est du phare de l'Île Néon (le dernier morceau la montre)
ILE_OUBLIEE = (4250, 1030)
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
    par: str = ""  # le métier du membre d'équipage qui explique l'étape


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
    aide: str | None = None  # bouteille à deux bouchons : le deuxième métier qu'il faut à bord
    recompense: dict[str, Any] = field(default_factory=dict)
    journal: dict[str, str] = field(default_factory=dict)

    @property
    def gold(self) -> int:
        return int(self.recompense.get("or", 0))

    @property
    def metiers(self) -> list[str]:
        return [self.metier, self.aide] if self.aide else [self.metier]

    @property
    def secret(self) -> dict[str, str] | None:
        return self.recompense.get("secret")


def _text(raw: Any) -> str:
    return str(raw or "").strip()


def _decimals(value: float) -> int:
    s = f"{value:g}"
    return len(s.split(".")[1]) if "." in s else 0


def parse_etape(raw: dict[str, Any], enigme_id: str, par: str = "") -> EnigmeEtape:
    where = f"{enigme_id}/{raw.get('id')}"
    if raw.get("skill", "mesures") not in SKILLS:
        raise ValueError(f"{where} : notion inconnue « {raw.get('skill')} »")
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
    return EnigmeEtape(raw["id"], _text(raw.get("culture")), q, raw.get("tableau"), raw.get("par", par))


def parse_enigme(data: dict[str, Any], source: str) -> Enigme:
    metier = data["metier"]
    if metier not in METIERS or metier not in CREW:
        raise ValueError(f"{source} : métier inconnu « {metier} »")
    aide = data.get("aide")
    if aide is not None and (aide not in CREW or aide == metier):
        raise ValueError(f"{source} : deuxième métier inconnu « {aide} »")
    x, y = int(data["lieu"]["x"]), int(data["lieu"]["y"])
    if not (0 <= x <= MONDE[0] and 0 <= y <= MONDE[1]):
        raise ValueError(f"{source} : bouteille hors de la carte")
    for m in METIERS.values():
        if (m.ile.x - x) ** 2 + (m.ile.y - y) ** 2 < BOTTLE_CLEARANCE ** 2:
            raise ValueError(f"{source} : bouteille trop près de {m.ile.nom} (on ne pourrait pas l'atteindre)")
    if (ILE_OUBLIEE[0] - x) ** 2 + (ILE_OUBLIEE[1] - y) ** 2 < BOTTLE_CLEARANCE ** 2:
        raise ValueError(f"{source} : bouteille trop près de l'Île Oubliée")
    etapes = [parse_etape(e, data["id"], metier) for e in data["etape"]]
    if not etapes:
        raise ValueError(f"{source} : aucune étape")
    for s in etapes:
        if s.par not in (metier, aide):
            raise ValueError(f"{source}/{s.id} : `par` doit être l'un des métiers de la bouteille")
    recompense = data.get("recompense", {})
    if aide:
        secret = recompense.get("secret") or {}
        if not (secret.get("nom") and secret.get("icone")) or "fragment" in recompense:
            raise ValueError(f"{source} : une bouteille à deux bouchons rapporte un secret (nom, icone), pas un fragment")
        if aide not in {s.par for s in etapes} or metier not in {s.par for s in etapes}:
            raise ValueError(f"{source} : les deux membres d'équipage doivent expliquer au moins une étape")
    elif not 1 <= int(recompense.get("fragment", 0)) <= CARTE_COLS * CARTE_ROWS:
        raise ValueError(f"{source} : `fragment` doit être une case de la carte (1 à {CARTE_COLS * CARTE_ROWS})")
    return Enigme(
        id=data["id"], ordre=int(data.get("ordre", 99)), metier=metier, titre=data["titre"], icone=data.get("icone", "🍾"),
        lieu=(x, y), decouverte=_text(data.get("decouverte")), message=_text(data.get("message")),
        coco=_text(data.get("coco")) or None, etapes=etapes, aide=aide,
        recompense={**recompense, "texte": _text(recompense.get("texte"))},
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
    fragments = [e.recompense["fragment"] for e in out.values() if not e.aide]
    if len(set(fragments)) != len(fragments):
        raise ValueError("deux bouteilles rapportent le même morceau de carte")
    return dict(sorted(out.items(), key=lambda kv: kv[1].ordre))


ENIGMES: dict[str, Enigme] = load_enigmes()
# la bouteille qui termine la carte (l'Île Oubliée), puis les autres bouteilles d'Odile dans l'ordre de l'histoire
FINAL = max((e for e in ENIGMES.values() if not e.aide), key=lambda e: e.ordre)
STORY = [e for e in ENIGMES.values() if not e.aide and e is not FINAL]
RANGS = ("premier", "deuxième", "troisième", "quatrième", "cinquième", "sixième", "septième", "huitième", "neuvième",
         "dixième", "onzième", "douzième", "treizième", "quatorzième", "quinzième")


# --------------------------------------------------------------------------- l'histoire, dans l'ordre
def _solved(progress: dict[str, dict[str, Any]], e: Enigme) -> bool:
    return bool(progress.get(e.id, {}).get("solved_at"))


def slots(progress: dict[str, dict[str, Any]]) -> dict[str, int]:
    """Place de chaque bouteille d'Odile résolue dans l'histoire du profil (0 : la première résolue).
    La place est retenue au moment où on la résout (`rang`) ; sinon (bouteille résolue avant que l'histoire
    suive l'ordre de découverte), on range par date puis par ordre de l'histoire."""
    done = [e for e in STORY if _solved(progress, e)]
    known = {e.id: int(progress[e.id]["rang"]) for e in done if progress[e.id].get("rang") is not None}
    rest = sorted((e for e in done if e.id not in known), key=lambda e: (str(progress[e.id]["solved_at"]), e.ordre))
    free = (i for i in range(len(STORY)) if i not in known.values())
    return {**known, **{e.id: next(free) for e in rest}}


def slot_of(e: Enigme, progress: dict[str, dict[str, Any]]) -> int | None:
    """Rang de la bouteille dans l'histoire : sa place si elle est résolue, sinon la prochaine place libre.
    None pour une bouteille à deux bouchons (elle donne un secret, pas une page de l'histoire)."""
    if e.aide:
        return None
    if e is FINAL:
        return len(STORY)
    return slots(progress).get(e.id, len(slots(progress)))


def _fill(text: str, slot: int | None) -> str:
    return text if slot is None else text.replace("{rang}", RANGS[min(slot, len(RANGS) - 1)])


def _page(e: Enigme, slot: int | None) -> dict[str, Any]:
    if slot is None or e is FINAL:
        return {"id": e.id, "titre": e.journal["titre"], "texte": e.journal["texte"], "secret": bool(e.aide)}
    story = STORY[slot]
    return {"id": e.id, "titre": f"{story.journal['titre']}, page {slot + 1}", "texte": story.journal["texte"], "secret": False}


def _fragment(e: Enigme, slot: int | None) -> int | None:
    if slot is None:
        return None
    return int((FINAL if e is FINAL else STORY[slot]).recompense["fragment"])


# --------------------------------------------------------------------------- lecture
def waiting(e: Enigme, progress: dict[str, dict[str, Any]]) -> int:
    """Pour la dernière bouteille : combien de bouteilles d'Odile il faut encore résoudre avant de pouvoir la lire."""
    return sum(1 for x in STORY if not _solved(progress, x)) if e is FINAL else 0


def readable(e: Enigme, aboard: list[str], progress: dict[str, dict[str, Any]] | None = None) -> bool:
    return all(m in aboard for m in e.metiers) and not waiting(e, progress or {})


def missing(e: Enigme, aboard: list[str]) -> list[str]:
    """Les membres d'équipage qui manquent pour lire la bouteille."""
    return [member(m)["nom"].split(",")[0] for m in e.metiers if m not in aboard]


def bottles(aboard: list[str], progress: dict[str, dict[str, Any]]) -> dict[str, Any]:
    """La carte des bouteilles, les morceaux de carte trouvés, les secrets du brouillard et le journal."""
    out, journal, pieces, secrets = [], [], [], []
    placed = slots(progress)
    for e in ENIGMES.values():
        p = progress.get(e.id, {})
        solved = bool(p.get("solved_at"))
        out.append({
            "id": e.id, "titre": e.titre, "icone": e.icone, "x": e.lieu[0], "y": e.lieu[1],
            "membre": member(e.metier), "aide": member(e.aide) if e.aide else None,
            "lisible": readable(e, aboard, progress), "resolue": solved, "derniere": e is FINAL,
            "attente": waiting(e, progress),
            "etape": min(int(p.get("step", 0)), len(e.etapes)), "etapes": len(e.etapes),
        })
        slot = None if e.aide else len(STORY) if e is FINAL else placed.get(e.id)
        if e.aide:
            secrets.append({**e.secret, "id": e.id, "trouve": solved, "membres": [member(m) for m in e.metiers]})
        elif solved:
            pieces.append(_fragment(e, slot))
        if solved:
            journal.append((str(p["solved_at"]), 99 if slot is None else slot, e.ordre, _page(e, slot)))
    return {
        "bouteilles": out,
        "fragments": {"trouves": len(pieces), "total": FRAGMENTS_TOTAL, "pieces": sorted(pieces)},
        "carte": {"cols": CARTE_COLS, "rows": CARTE_ROWS, "monde": list(MONDE),
                  "ile": {"x": ILE_OUBLIEE[0], "y": ILE_OUBLIEE[1]}},
        "secrets": secrets,
        # les pages dans l'ordre où on les a trouvées : l'histoire d'Odile se lit dans l'ordre
        "journal": [page for *_, page in sorted(journal, key=lambda j: j[:3])],
    }


def _etape_public(e: EnigmeEtape) -> dict[str, Any]:
    return {"id": e.id, "culture": e.culture, "tableau": e.tableau, "par": e.par, "question": e.question.public()}


def reward(e: Enigme, progress: dict[str, dict[str, Any]]) -> dict[str, Any]:
    """Ce que rapporte la bouteille, à sa place dans l'histoire du profil."""
    slot = slot_of(e, progress)
    return {"texte": _fill(e.recompense["texte"], slot), "or": e.gold, "xp": XP, "journal": _page(e, slot),
            "fragment": _fragment(e, slot), "secret": e.secret}


def detail(e: Enigme, progress: dict[str, dict[str, Any]]) -> dict[str, Any]:
    """L'énigme à l'écran. `progress` : la progression de toutes les énigmes du profil."""
    p = progress.get(e.id) or {}
    solved = bool(p.get("solved_at"))
    slot = slot_of(e, progress)
    return {
        "id": e.id, "titre": e.titre, "icone": e.icone, "membre": member(e.metier),
        "aide": member(e.aide) if e.aide else None,
        "decouverte": e.decouverte, "message": _fill(e.message, slot), "coco": e.coco,
        "etapes": [_etape_public(s) for s in e.etapes],
        "etape": len(e.etapes) if solved else min(int(p.get("step", 0)), len(e.etapes) - 1),
        "essais": int(p.get("misses", 0)), "resolue": solved,
        "recompense": reward(e, progress) if solved else None,
    }


# --------------------------------------------------------------------------- réponse
def answer(e: Any, progress: dict[str, Any] | None, index: int, raw: Any,
           prize: dict[str, Any] | None = None) -> tuple[dict[str, Any], dict[str, Any]]:
    """Corrige l'étape `index` d'une énigme (ou de la finale : tout objet qui a des `etapes`).
    Renvoie (résultat pour le client, nouvelle progression à enregistrer). `prize` : la récompense à
    donner à la fin (celle de la bouteille à sa place dans l'histoire, ou celle de la finale)."""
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
            result["recompense"] = prize if prize is not None else reward(e, {})
    else:
        # premier essai raté : une piste, et on réessaie
        p["misses"] += 1
        result.update(diagnostic=diagnose(q, raw), hint=q.hints[0] if q.hints else None, next=False)
    return result, p
