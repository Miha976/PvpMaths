"""Les règles qu'une question doit respecter pour entrer dans le jeu."""
from __future__ import annotations

import re
from collections.abc import Mapping
from datetime import date
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from .format import Banque, Question, Source

MATIERES = ("geographie", "lieux", "histoire")
NIVEAUX = (1, 2, 3)
CHOIX_MIN = 4
MAX_ENONCE, MAX_CHOIX = 140, 60   # pour tenir sur un téléphone et sur le grand écran


class ContenuError(ValueError):
    """Banque de questions mal remplie."""


def _texte(v: object) -> bool:
    return isinstance(v, str) and bool(v.strip())


def problemes_source(s: Source) -> list[str]:
    return [message for faux, message in (
        (not isinstance(s.cle, str) or not re.fullmatch(r"[A-Za-z0-9_-]+", s.cle), "clé attendue : lettres sans accent, chiffres, - ou _"),
        (not _texte(s.titre), "titre vide"),
        (not isinstance(s.url, str) or not re.fullmatch(r"https://\S+", s.url), "adresse attendue : https://…"),
        (type(s.verifie) is not date, "`verifie` doit être une date"),
    ) if faux]


def problemes(q: Question, sources: Mapping[str, Source]) -> list[str]:
    """Tout ce qui empêche de publier cette question (liste vide : elle est bonne)."""
    out = []
    # les accents sont permis : des identifiants déjà en service en ont (vil-handréma)
    if not isinstance(q.id, str) or not re.fullmatch(r"[^\s:]+", q.id):
        out.append("identifiant vide, ou avec une espace ou « : »")
    if q.matiere not in MATIERES:
        out.append(f"matière inconnue : {q.matiere}")
    if type(q.niveau) is not int or q.niveau not in NIVEAUX:
        out.append("niveau attendu : 1, 2 ou 3")
    if not _texte(q.question):
        out.append("énoncé vide")
    elif len(q.question) > MAX_ENONCE:
        out.append(f"énoncé trop long : {len(q.question)} caractères, {MAX_ENONCE} au plus")
    if not all(map(_texte, q.choix)):
        out.append("choix vide")
    else:
        if len({c.strip().lower() for c in q.choix}) != len(q.choix):
            out.append("deux choix identiques")
        if any(len(c) > MAX_CHOIX for c in q.choix):
            out.append(f"choix trop long : {MAX_CHOIX} caractères au plus")
    if len(q.choix) < CHOIX_MIN:
        out.append(f"il faut au moins {CHOIX_MIN} choix")
    if not _texte(q.explication):
        out.append("explication vide")
    if q.source not in sources:
        out.append(f"source inconnue : {q.source}")
    if q.jusqu_au is not None and type(q.jusqu_au) is not date:
        out.append("`jusqu_au` doit être une date")
    return out


def controler(banque: Banque) -> None:
    """Refuse la banque entière au moindre problème, en les citant tous."""
    out = [f"source {cle} : {p}" for cle, s in banque.sources.items() for p in problemes_source(s)]
    ids: set[str] = set()
    enonces: set[str] = set()
    for q in banque.questions:
        mine = problemes(q, banque.sources)
        if q.id in ids:
            mine.append("identifiant en double")
        if q.question in enonces:
            mine.append("question en double")
        ids.add(q.id)
        enonces.add(q.question)
        out += [f"{q.id} : {p}" for p in mine]
    if out:
        raise ContenuError("\n".join(out))
