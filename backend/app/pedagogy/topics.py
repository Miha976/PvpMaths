"""Sous-thèmes des notions de maths, pour régler un duel, un défi ou une partie sur grand écran.

Chaque calcul « nu » reçoit un sous-thème (`Question.topic`) au moment où il est généré : `classify` le déduit de
l'énoncé (opération, unité), sauf pour les sciences et la logique, dont les générateurs le donnent eux-mêmes.
Les sous-thèmes ne suivent pas tous la même étendue de difficulté : `topic_levels` dit à quels niveaux chacun existe,
et les réglages ne proposent que ceux-là.
"""
from __future__ import annotations

import random
import re
from functools import lru_cache
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from .generators import Question

# notion → [(clé, libellé)] ; les notions absentes n'ont pas de sous-thème (une seule sorte de question)
TOPICS: dict[str, list[tuple[str, str]]] = {
    "addition": [("plus", "Additions"), ("moins", "Soustractions"), ("complement", "Compléments")],
    "tables": [("doubles", "Doubles et moitiés"), ("produits", "Multiplications"), ("quotients", "Divisions")],
    "mult10": [("dizaines", "Dizaines et unités"), ("par10", "× et ÷ par 10, 100, 1 000"),
               ("scientifique", "Puissances de 10")],
    "posees": [("plus", "Addition posée"), ("moins", "Soustraction posée"), ("fois", "Multiplication posée"),
               ("division", "Division posée")],
    "decimaux": [("calcul", "Calculer"), ("comparer", "Comparer et arrondir")],
    "fractions": [("quantite", "Fraction d'une quantité"), ("decimal", "Écritures d'une fraction"),
                  ("calcul", "Calculer avec des fractions"), ("ranger", "Comparer et ranger")],
    "problemes": [("quantites", "Ajouts, retraits et partages"), ("argent", "Argent"),
                  ("temps", "Durées, distances et vitesses"), ("nombre", "Nombre mystère")],
    "relatifs": [("somme", "Additions et soustractions"), ("produit", "Multiplications et divisions"),
                 ("priorites", "Calculs avec priorités"), ("ranger", "Comparer et ranger")],
    "litteral": [("valeur", "Calculer une expression"), ("developper", "Réduire et développer"),
                 ("factoriser", "Factoriser et identités")],
    "puissances": [("calcul", "Calculer une puissance"), ("regles", "Règles de calcul")],
    "logique": [("suites", "Suites de nombres"), ("enigmes", "Énigmes"), ("carres", "Carrés magiques"),
                ("pyramides", "Pyramides d'additions"), ("balances", "Balances de fruits")],
    "sciences": [("son", "Son, lumière et ondes"), ("mouvement", "Vitesse et mouvement"),
                 ("matiere", "Masse, poids et pression"), ("electricite", "Électricité"), ("energie", "Énergie")],
}

_SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹⁻ⁿ"


def classify(q: Question) -> str | None:
    """Le sous-thème d'un calcul « nu », d'après son énoncé (None si la notion n'en a pas)."""
    if q.topic or q.skill not in TOPICS:
        return q.topic
    p, unit = q.prompt, q.unit
    s = q.skill
    if q.order:  # « range… » : comparer et ranger
        return "comparer" if s == "decimaux" else "ranger"
    if s == "addition":
        if "ajouter" in p:
            return "complement"
        return "moins" if "−" in p else "plus"
    if s == "tables":
        if "double" in p or "moitié" in p:
            return "doubles"
        return "quotients" if "÷" in p else "produits"
    if s == "mult10":
        if "dizaine" in p or "unité" in p or "×" not in p and "÷" not in p:
            return "dizaines"
        return "scientifique" if any(c in p for c in _SUP) else "par10"
    if s == "posees":
        if "÷" in p or "division" in p:
            return "division"
        return "fois" if "×" in p else "moins" if "−" in p else "plus"
    if s == "decimaux":
        return "comparer" if re.search(r"Arrondis|plus grand|plus petit|Range|encadr", p) else "calcul"
    if s == "fractions":
        if "décimal" in p or "Combien y a-t-il de" in p:
            return "decimal"
        if re.search(r"\d+/\d+ [+×÷−] \d+/\d+", p) or "?/" in p:
            return "calcul"
        return "quantite"
    if s == "problemes":
        if unit == "€":
            return "argent"
        if unit in ("min", "h", "km", "km/h", "m"):
            return "temps"
        return "nombre" if "Je pense à un nombre" in p else "quantites"
    if s == "relatifs":
        bare = p.replace("(−", "(").lstrip("−")  # les signes des nombres ne sont pas des opérations
        if re.search(r"[+−].*[×÷]|[×÷].*[+−]", bare):
            return "priorites"
        return "produit" if "×" in bare or "÷" in bare else "somme"
    if s == "litteral":
        if "Factorise" in p or ")²" in p:
            return "factoriser"
        return "valeur" if "Calcule" in p else "developper"
    if s == "puissances":
        return "regles" if "ⁿ" in p or "?²" in p or "⁰" in p else "calcul"
    return None


def is_topic(skill: str, topic: str | None) -> bool:
    return topic is not None and any(k == topic for k, _ in TOPICS.get(skill, []))


@lru_cache(maxsize=None)
def topic_levels(skill: str) -> dict[str, tuple[int, ...]]:
    """Pour chaque sous-thème d'une notion, les niveaux où il existe (essais tirés une fois, à graine fixe)."""
    from .generators import can_generate, generate_classic, level_bounds
    found: dict[str, set[int]] = {k: set() for k, _ in TOPICS.get(skill, [])}
    if not found:
        return {}
    lo, hi = level_bounds(skill)
    rng = random.Random(20261230)
    for lv in range(lo, hi + 1):
        if not can_generate(skill, lv):
            continue
        for _ in range(120):
            q = generate_classic(skill, lv, rng)
            if q is not None and q.topic in found:
                found[q.topic].add(lv)
    return {k: tuple(sorted(v)) for k, v in found.items() if v}


def topics_catalog(skill: str) -> list[dict]:
    levels = topic_levels(skill)
    return [{"key": k, "label": label, "levels": list(levels[k])} for k, label in TOPICS.get(skill, []) if k in levels]
