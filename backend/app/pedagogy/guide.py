"""« On le fait ensemble ? » : après une erreur, refaire le problème étape par étape.

Chaque ligne de calcul de la correction (« Étape 1 – prix total : 3 × 1,20 = 3,60 € ») devient une petite
question (« Étape 1 – prix total : 3 × 1,20 = ? »). Les autres lignes sont des explications, montrées entre
les étapes. Rien à écrire dans les TOML : il suffit que les `steps` contiennent leurs calculs.

On ne le propose que pour un problème en plusieurs calculs : pour un seul calcul, la correction suffit.
"""
from __future__ import annotations

import re
from typing import Any

from .generators import Question, parse_answer

# … calcul = résultat [unité]. — le résultat est le dernier nombre de la ligne, après le dernier « = »
STEP_RE = re.compile(r"^(?P<before>.*[+−×÷\-*/].*?=\s*)(?P<value>\d{1,3}(?:[\s  ]\d{3})*(?:,\d+)?|\d+(?:,\d+)?)"
                     r"(?P<unit>\s*[^\d=:;]{0,20}?)\s*[.!]?$")
MIN_STEPS = 2


def guide_steps(q: Question) -> list[dict[str, Any]] | None:
    if q.choices or q.visual or not (q.theme or q.skill == "problemes"):
        return None
    out: list[dict[str, Any]] = []
    for line in q.explanation:
        m = STEP_RE.match(line.strip())
        value = parse_answer(m.group("value")) if m else None
        if m and value is not None and "=" in m.group("before"):
            out.append({"text": m.group("before").rstrip() + " ?", "answer": value,
                        "unit": m.group("unit").strip() or None, "line": line})
        else:
            out.append({"text": line})
    if sum(1 for s in out if "answer" in s) < MIN_STEPS:
        return None
    return out
