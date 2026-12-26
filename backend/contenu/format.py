"""Lecture et écriture de la banque : fichiers TOML du jeu, et JSON pour les publications de l'outil d'édition."""
from __future__ import annotations

import json
import tomllib
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Any

from .regles import MATIERES, ContenuError, controler

OBLIGATOIRES = {"id", "niveau", "question", "choix", "explication", "source"}
FORMAT = 1   # version du JSON d'une publication
ENTETE = """# Une question = un bloc [[q]].
#   id : ne change jamais (il sert à retrouver les questions déjà vues et les erreurs à revoir)
#   niveau : 1 facile, 2 moyen, 3 difficile
#   choix : la PREMIÈRE réponse est la bonne ; l'ordre est mélangé à l'affichage
#   source : une clé de sources.toml (obligatoire)
#   jusqu_au : facultatif, pour un fait qui peut changer. Passé ce jour, la question n'est plus posée.
"""


@dataclass(frozen=True)
class Source:
    cle: str
    titre: str
    url: str
    verifie: date


@dataclass(frozen=True)
class Question:
    id: str                    # sans le préfixe « mayotte: », ajouté par le jeu
    matiere: str
    niveau: int
    question: str
    choix: tuple[str, ...]     # le premier est le bon
    explication: str
    source: str
    jusqu_au: date | None = None


@dataclass(frozen=True)
class Banque:
    questions: tuple[Question, ...]
    sources: dict[str, Source]


def _question(raw: Any, matiere: Any, where: str) -> Question:
    if not isinstance(raw, dict):
        raise ContenuError(f"{where} : une question doit être un bloc de champs")
    where = f"{where}, {raw.get('id', '?')}"
    inconnus, manquants = set(raw) - OBLIGATOIRES - {"jusqu_au"}, OBLIGATOIRES - set(raw)
    if inconnus or manquants:
        raise ContenuError(f"{where} : champs inconnus {sorted(inconnus)}, manquants {sorted(manquants)}")
    if not isinstance(raw["choix"], list) or not all(isinstance(raw[k], str) for k in ("id", "question", "source")):
        raise ContenuError(f"{where} : `choix` doit être une liste ; `id`, `question` et `source` du texte")
    return Question(raw["id"], matiere, raw["niveau"], raw["question"], tuple(raw["choix"]), raw["explication"],
                    raw["source"], raw.get("jusqu_au"))


def _source(cle: str, raw: Any) -> Source:
    if not isinstance(raw, dict) or set(raw) != {"titre", "url", "verifie"}:
        raise ContenuError(f"source {cle} : il faut `titre`, `url` et `verifie`, et rien d'autre")
    return Source(cle, raw["titre"], raw["url"], raw["verifie"])


def _villages(data: dict[str, Any]) -> list[Question]:
    """Une question par village : retrouver sa commune."""
    communes: dict[str, list[str]] = data["communes"]
    return [Question(f"vil-{village.lower().replace(' ', '-')}", "lieux", 3 if len(villages) == 1 else 2,
                     f"Dans quelle commune se trouve le village de {village} ?",
                     (commune, *(c for c in communes if c != commune)),
                     f"{village} est un village de la commune de {commune}.", data["source"])
            for commune, villages in communes.items() for village in villages]


def lire_toml(dossier: Path) -> Banque:
    def lire(nom: str) -> dict[str, Any]:
        return tomllib.loads((dossier / f"{nom}.toml").read_text(encoding="utf-8"))

    sources = {cle: _source(cle, raw) for cle, raw in lire("sources").items()}
    questions: list[Question] = []
    for matiere in MATIERES:
        data = lire(matiere)
        questions += [_question(raw, matiere, f"{matiere}.toml") for raw in data.get("q", [])]
        if "villages" in data:
            questions += _villages(data["villages"])
    banque = Banque(tuple(questions), sources)
    controler(banque)
    return banque


def _t(texte: str) -> str:
    # une chaîne JSON est aussi une chaîne TOML, sauf le caractère de code 127
    return json.dumps(texte, ensure_ascii=False).replace("\x7f", "\\u007f")


def ecrire_toml(banque: Banque, dossier: Path) -> None:
    """Les mêmes fichiers que ceux du jeu. Les villages deviennent des questions ordinaires, avec les mêmes identifiants."""
    controler(banque)
    dossier.mkdir(parents=True, exist_ok=True)
    blocs = [f"[{s.cle}]\ntitre = {_t(s.titre)}\nurl = {_t(s.url)}\nverifie = {s.verifie}\n" for s in banque.sources.values()]
    (dossier / "sources.toml").write_text("# Les sources citées par les questions.\n" + "".join(blocs), encoding="utf-8")
    for matiere in MATIERES:
        texte = ENTETE
        for q in (q for q in banque.questions if q.matiere == matiere):
            texte += (f"\n[[q]]\nid = {_t(q.id)}\nniveau = {q.niveau}\nquestion = {_t(q.question)}\n"
                      f"choix = [{', '.join(map(_t, q.choix))}]\nexplication = {_t(q.explication)}\nsource = {_t(q.source)}\n")
            if q.jusqu_au:
                texte += f"jusqu_au = {q.jusqu_au}\n"
        (dossier / f"{matiere}.toml").write_text(texte, encoding="utf-8")


def vers_json(banque: Banque) -> dict[str, Any]:
    """Le contenu complet d'une publication (dates en texte ISO)."""
    controler(banque)
    return {
        "format": FORMAT,
        "sources": {s.cle: {"titre": s.titre, "url": s.url, "verifie": s.verifie.isoformat()} for s in banque.sources.values()},
        "questions": [{"id": q.id, "matiere": q.matiere, "niveau": q.niveau, "question": q.question, "choix": list(q.choix),
                       "explication": q.explication, "source": q.source,
                       "jusqu_au": q.jusqu_au.isoformat() if q.jusqu_au else None} for q in banque.questions],
    }


def depuis_json(data: Any) -> Banque:
    """Relit une publication ; ContenuError si quoi que ce soit ne va pas."""
    if not isinstance(data, dict) or data.get("format") != FORMAT:
        raise ContenuError("publication d'un format inconnu")
    if not isinstance(data.get("sources"), dict) or not isinstance(data.get("questions"), list):
        raise ContenuError("publication incomplète : il faut `sources` et `questions`")

    def jour(raw: Any, champ: str) -> Any:
        if not isinstance(raw, dict) or raw.get(champ) is None:
            return raw
        try:
            return raw | {champ: date.fromisoformat(raw[champ])}
        except (TypeError, ValueError):
            raise ContenuError(f"{raw.get('id', champ)} : date illisible, {raw[champ]}") from None

    sources = {cle: _source(cle, jour(raw, "verifie")) for cle, raw in data["sources"].items()}
    questions = []
    for raw in data["questions"]:
        raw = jour(raw, "jusqu_au")
        matiere = raw.get("matiere") if isinstance(raw, dict) else None
        champs = {k: v for k, v in raw.items() if k != "matiere"} if isinstance(raw, dict) else raw
        questions.append(_question(champs, matiere, "publication"))
    banque = Banque(tuple(questions), sources)
    controler(banque)
    return banque
