"""Autres formes de questions, fabriquées à partir des problèmes existants (sans rien écrire dans les TOML).

Toujours « calcule la réponse » finit par lasser, et ne travaille pas tout. Une question sur trois
(entraînement et missions) prend une autre forme :

- **Quel calcul ?** : choisir l'opération avant de calculer (« 60 − 33 », « 60 + 33 », « 60 × 33 ») ;
- **Ordre de grandeur** : estimer sans poser le calcul (environ 80, 800 ou 8 000 ?) ;
- **Vrai ou faux** : un personnage a trouvé un résultat ; a-t-il raison ?
- **Corrige le calcul** : un personnage s'est trompé d'opération ; trouver la bonne réponse ;
- **Donnée inutile** : une phrase de plus, avec un nombre qui ne sert à rien ;
- **Droite graduée** (décimaux et fractions) : placer un nombre en faisant glisser un curseur.

Les quatre premières formes partent du schéma du problème (schema.py) : elles ne concernent que les problèmes
à une opération, ceux dont on sait dire quel est le bon calcul. Chaque forme garde la correction du problème
de départ et y ajoute une première ligne propre à la forme.
"""
from __future__ import annotations

import math
import random
import re
import uuid
from dataclasses import replace
from fractions import Fraction
from typing import Any

from .diagnosis import prompt_numbers
from .generators import NAMES, Question, fmt

SHARE = 0.33  # part des questions qui changent de forme
FEMININE = {"Léa", "Inès", "Nour", "Jade", "Fatima", "Zaïna", "Chloé", "Maya"}

MEANING = {
    "+": "on réunit des quantités",
    "−": "on enlève une quantité, ou on cherche un écart",
    "×": "on répète plusieurs fois la même quantité",
    "÷": "on partage en parts égales, ou on cherche combien de fois une quantité rentre dans une autre",
}


def _apply(op: str, a: float, b: float) -> float | None:
    if op == "+":
        return a + b
    if op == "−":
        return a - b if a >= b else None
    if op == "×":
        return a * b
    if op == "÷":
        if not b:
            return None
        r = a / b
        return r if abs(r * 100 - round(r * 100)) < 1e-9 else None
    return None


def _n(x: float) -> str:
    """Un nombre comme dans l'énoncé : les années (1969, 2030) sans espace des milliers."""
    return str(int(x)) if x == int(x) and 1000 <= x <= 2100 else fmt(x)


def _expr(op: str, a: float, b: float) -> str:
    return f"{_n(a)} {op} {_n(b)}"


def _v(q: Question, x: float) -> str:
    """Un résultat dans l'unité de la question : un prix s'écrit avec deux décimales (32,50 €)."""
    if q.unit == "€" and x != int(x):
        return f"{x:.2f}".replace(".", ",")
    return fmt(x)


def _de(name: str) -> str:
    return f"d'{name}" if name[0] in "AEIOUYÉÈÎÏaeiouy" else f"de {name}"


# erreurs d'opération les plus courantes, de la plus plausible à la moins plausible
PLAUSIBLE = {"+": ["−", "×"], "−": ["+"], "×": ["+"], "÷": ["×", "−"]}


def operation_of(q: Question) -> tuple[str, float, float] | None:
    """Le bon calcul d'un problème à une opération, avec deux nombres écrits dans l'énoncé : (opération, a, b)."""
    found = _operation_from_schema(q.schema)
    if not found:
        return None
    nums = prompt_numbers(q.prompt)
    if not all(any(abs(x - n) < 1e-9 for n in nums) for x in found[1:]):
        return None  # un nombre calculé en route (proportionnalité…) : ce n'est pas un problème à une opération
    return found


def _operation_from_schema(schema: dict[str, Any] | None) -> tuple[str, float, float] | None:
    if not schema:
        return None
    kind, ask = schema["kind"], schema["ask"]
    if kind == "parties":
        parts = schema["parts"]
        if ask == "total" and len(parts) == 2:
            return "+", parts[0], parts[1]
        if ask == "parts.1" and len(parts) == 2:
            return "−", schema["total"], parts[0]
    if kind == "groupes":
        if ask == "total":
            return "×", schema["n"], schema["each"]
        if ask == "each":
            return "÷", schema["total"], schema["n"]
        if ask == "n":
            return "÷", schema["total"], schema["each"]
    return None


def _wrong_operations(op: str, a: float, b: float, answer: float) -> list[tuple[str, float, float, float]]:
    """Les autres opérations avec les mêmes nombres (plus grand d'abord pour − et ÷), et leur résultat."""
    out = []
    big, small = max(a, b), min(a, b)
    for other in ("+", "−", "×", "÷"):
        if other == op:
            continue
        x, y = (big, small) if other in "−÷" else (a, b)
        v = _apply(other, x, y)
        if v is not None and v > 0 and abs(v - answer) > 1e-9:
            out.append((other, x, y, v))
    return out


def _unit(q: Question) -> str:
    return f" {q.unit}" if q.unit else ""


def _character(prompt: str, rng: random.Random) -> tuple[str, str, str]:
    """Un personnage absent de l'énoncé : (prénom, « il »/« elle », « »/« e »)."""
    name = rng.choice([n for n in NAMES if n not in prompt] or NAMES)
    return (name, "elle", "e") if name in FEMININE else (name, "il", "")


def _variant(q: Question, **changes: Any) -> Question:
    """Copie de la question avec un nouvel identifiant (le cahier d'erreurs la repose telle quelle)."""
    return replace(q, **changes, id=uuid.uuid4().hex[:12])


# --------------------------------------------------------------------------- #
# Formes
# --------------------------------------------------------------------------- #
def which_operation(q: Question, rng: random.Random) -> Question | None:
    found = operation_of(q)
    if not found:
        return None
    op, a, b = found
    answer = float(q.answer)
    wrong = _wrong_operations(op, a, b, answer)
    if q.level <= 0:  # au CP, on ne connaît que + et −
        wrong = [w for w in wrong if w[0] in ("+", "−")]
    rng.shuffle(wrong)
    wrong = wrong[: 3 if q.level >= 3 else 2]
    if len(wrong) < (1 if q.level <= 0 else 2):
        return None
    right = _expr(op, a, b)
    options = [(right, None)] + [(_expr(o, x, y), (o, v)) for o, x, y, v in wrong]
    rng.shuffle(options)
    traps = [[i, f"Avec {label}, on trouverait {_v(q, info[1])}{_unit(q)}. Ici, {MEANING[op]} : c'est {right}."]
             for i, (label, info) in enumerate(options) if info]
    return _variant(
        q, choices=[label for label, _ in options], answer=[label for label, _ in options].index(right),
        ask="Sans calculer : quel calcul permet de répondre ?", unit=None, decimals=0, traps=traps,
        explanation=[f"Ici, {MEANING[op]} : le bon calcul est {right} = {_v(q, answer)}{_unit(q)}."] + q.explanation,
    )


def _round1(x: float) -> float:
    """Arrondi à un seul chiffre significatif : 783 → 800, 16 → 20."""
    if x <= 0:
        return x
    mag = 10 ** math.floor(math.log10(x))
    return round(x / mag) * mag


def estimation(q: Question, rng: random.Random) -> Question | None:
    answer = float(q.answer)
    if answer < 100 or not q.schema:
        return None
    r = _round1(answer)
    pos = rng.randint(0, 2)  # place de la bonne réponse parmi trois ordres de grandeur, rangés dans l'ordre
    values = [r * 10 ** (i - pos) for i in range(3)]
    if values[0] < 1:
        values = [r * 10 ** i for i in range(3)]
        pos = 0
    labels = [f"environ {fmt(v)}{_unit(q)}" for v in values]
    traps = [[i, f"C'est {fmt(10 ** abs(i - pos))} fois trop {'petit' if i < pos else 'grand'}. "
                 "Arrondis les nombres de l'énoncé, puis calcule de tête."]
             for i in range(3) if i != pos]
    lines = []
    found = operation_of(q)
    if found:
        op, a, b = found
        ra, rb = _round1(a), _round1(b)
        approx = _apply(op, ra, rb) if op != "−" or ra >= rb else None
        if approx and approx > 0 and abs(math.log10(approx / r)) < 0.5:
            lines.append(f"Pour estimer, on arrondit : {_expr(op, ra, rb)} = {fmt(approx)}. "
                         f"C'est environ {fmt(r)}{_unit(q)}.")
    lines.append(f"Le calcul exact donne {_v(q, answer)}{_unit(q)}.")
    return _variant(
        q, choices=labels, answer=pos, unit=None, decimals=0, traps=traps,
        ask="Sans poser le calcul : quel est l'ordre de grandeur du résultat ?",
        hints=["Arrondis les nombres de l'énoncé (à la dizaine, à la centaine…).", "Fais le calcul de tête avec les nombres arrondis."],
        explanation=lines + q.explanation,
    )


def _claimed_mistake(q: Question, rng: random.Random) -> tuple[str, str, float] | None:
    """Un calcul faux plausible : (calcul du personnage, bon calcul, résultat faux)."""
    found = operation_of(q)
    if not found:
        return None
    op, a, b = found
    wrong = {o: (o, x, y, v) for o, x, y, v in _wrong_operations(op, a, b, float(q.answer))}
    likely = [wrong[o] for o in PLAUSIBLE[op] if o in wrong]
    if not likely:
        return None
    o, x, y, v = likely[0] if rng.random() < 0.7 else rng.choice(likely)
    return _expr(o, x, y), _expr(op, a, b), v


def true_or_false(q: Question, rng: random.Random) -> Question | None:
    mistake = _claimed_mistake(q, rng)
    if not mistake:
        return None
    wrong_expr, right_expr, wrong_value = mistake
    name, il, e = _character(q.prompt, rng)
    answer = float(q.answer)
    is_right = rng.random() < 0.5
    claim = answer if is_right else wrong_value
    unit = _unit(q)
    if is_right:
        first = f"Oui, {name} a raison : {right_expr} = {_v(q, answer)}{unit}."
        trap = [1, f"Refais le calcul : {right_expr} = {_v(q, answer)}. {name} avait raison !"]
    else:
        first = (f"Non : {name} a calculé {wrong_expr} = {_v(q, wrong_value)}. "
                 f"Ici, il fallait {right_expr} = {_v(q, answer)}{unit}.")
        trap = [0, f"Vérifie le calcul de {name} : {il} a fait {wrong_expr}. Est-ce la bonne opération ?"]
    return _variant(
        q, choices=["Oui, c'est juste", "Non, c'est faux"], answer=0 if is_right else 1, unit=None, decimals=0,
        ask=f"{name} a trouvé {_v(q, claim)}{unit}. A-t-{il} raison ?", traps=[trap],
        hints=q.hints + ["Fais le calcul toi-même, puis compare."], explanation=[first] + q.explanation,
    )


def fix_mistake(q: Question, rng: random.Random) -> Question | None:
    mistake = _claimed_mistake(q, rng)
    if not mistake:
        return None
    wrong_expr, right_expr, wrong_value = mistake
    name, il, e = _character(q.prompt, rng)
    return _variant(
        q, ask=f"{name} a calculé {wrong_expr} = {_v(q, wrong_value)}. {il.capitalize()} s'est trompé{e} ! Trouve la bonne réponse.",
        traps=q.traps + [[wrong_value, f"C'est le résultat {_de(name)}, et {il} s'est trompé{e} : ce n'est pas la bonne opération."]],
        explanation=[f"{name} a fait {wrong_expr}. Il fallait {right_expr}."] + q.explanation,
    )


MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "septembre", "octobre", "novembre", "décembre"]
SENTENCE_RE = re.compile(r"(?<=[.!])\s+")
NUMBER_RE = re.compile(r"\d+")


def useless_data(q: Question, rng: random.Random) -> Question | None:
    if q.unit in ("min", "h", "s", "ans", "°C") or q.theme == "temps" or not q.schema:
        return None
    parts = SENTENCE_RE.split(q.prompt)
    if len(parts) < 2 or not parts[-1].rstrip().endswith("?"):
        return None
    used = {int(n) for n in NUMBER_RE.findall(q.prompt)} | {int(float(q.answer))}
    name, _, _ = _character(q.prompt, rng)
    for _ in range(10):
        kind = rng.randint(0, 2)
        if kind == 0:
            n = rng.randint(2, 28)
            sentence = f"Nous sommes le {n} {rng.choice(MONTHS)}."
        elif kind == 1:
            n = rng.randint(12, 29)
            sentence = f"Dehors, il fait {n} °C."
        else:
            n = rng.randint(8, 11)
            sentence = f"{name} a {n} ans."
        if n not in used:
            break
    else:
        return None
    prompt = " ".join(parts[:-1] + [sentence, parts[-1]])
    return _variant(
        q, prompt=prompt, ask="Attention : une information ne sert à rien !" if q.level <= 3 else q.ask,
        hints=["Une phrase de l'énoncé ne sert pas à répondre : laquelle ?"] + q.hints,
        explanation=[f"« {sentence} » : cette information ne sert pas à répondre."] + q.explanation,
    )


# --------------------------------------------------------------------------- #
# Droite graduée
# --------------------------------------------------------------------------- #
def _droite(skill: str, level: int, prompt: str, value: Fraction, lo: Fraction, hi: Fraction, step: Fraction,
            labels: list[Fraction], explanation: list[str], answer_label: str | None, decimals: int) -> Question:
    return Question(
        skill, level, prompt, float(value), explanation,
        hints=["Combien de petits traits entre deux nombres écrits ?", "Que vaut un petit trait ?"],
        visual={"kind": "droite", "min": float(lo), "max": float(hi), "step": float(step),
                "labels": [float(x) for x in labels], "fractions": answer_label is not None},
        decimals=decimals, answer_label=answer_label, template=f"droite-{skill}",
    )


def number_line_decimal(level: int, rng: random.Random) -> Question:
    if level <= 2:  # dixièmes entre deux entiers
        lo = Fraction(rng.randint(0, 9))
        step, span = Fraction(1, 10), Fraction(1)
    elif level <= 3:  # dixièmes sur deux unités
        lo = Fraction(rng.randint(0, 8))
        step, span = Fraction(1, 10), Fraction(2)
    else:  # centièmes entre deux dixièmes
        lo = Fraction(rng.randint(0, 99), 10)
        step, span = Fraction(1, 100), Fraction(1, 10)
    hi = lo + span
    count = int(span / step)
    k = rng.randint(1, count - 1)
    while (lo + k * step) == int(lo + k * step) and count > 2:
        k = rng.randint(1, count - 1)  # pas sur un nombre déjà écrit
    value = lo + k * step
    labels = [lo, hi] if span != 2 else [lo, lo + 1, hi]
    decimals = 1 if step == Fraction(1, 10) else 2
    return _droite(
        "decimaux", level, f"Place {fmt(value)} sur la droite graduée.", value, lo, hi, step, labels,
        [f"Entre {fmt(lo)} et {fmt(lo + (1 if span == 2 else span))}, il y a {int((1 if span == 2 else span) / step)} petits espaces : "
         f"chaque trait vaut {fmt(step)}.",
         f"{fmt(value)} = {fmt(lo)} + {k} × {fmt(step)} : c'est le {k}{'er' if k == 1 else 'e'} trait après {fmt(lo)}."],
        None, decimals,
    )


def number_line_fraction(level: int, rng: random.Random) -> Question:
    den = rng.choice([2, 4] if level <= 1 else [3, 4, 5] if level == 2 else [3, 4, 5, 6, 8, 10])
    units = 1 if level <= 2 else rng.choice([2, 3])
    num = rng.randint(1, den * units - 1)
    while num % den == 0:
        num = rng.randint(1, den * units - 1)
    value = Fraction(num, den)
    label = f"{num}/{den}"
    lines = [f"Chaque unité est coupée en {den} parts égales : chaque trait vaut 1/{den}.",
             f"{label}, c'est {num} trait{'s' if num > 1 else ''} à partir de 0."]
    if num > den:
        lines.append(f"{label} = {num // den} + {num % den}/{den} : c'est après {num // den}.")
    return _droite(
        "fractions", level, f"Place {label} sur la droite graduée.", value, Fraction(0), Fraction(units),
        Fraction(1, den), [Fraction(i) for i in range(units + 1)], lines, label, 0,
    )


# --------------------------------------------------------------------------- #
# Choix de la forme
# --------------------------------------------------------------------------- #
WORD_FORMS = [which_operation, estimation, true_or_false, fix_mistake, useless_data]
CP_FORMS = [which_operation, true_or_false]


def vary(q: Question, rng: random.Random, share: float = SHARE) -> Question:
    """La question telle quelle, ou (une fois sur trois) sous une autre forme quand c'est possible."""
    if rng.random() >= share or q.order:  # un « remettre dans l'ordre » garde sa forme
        return q
    if q.skill == "decimaux" and not q.choices and not q.theme and q.level <= 5:
        return number_line_decimal(q.level, rng)
    if q.skill == "fractions" and not q.choices and not q.theme and q.level <= 5:
        return number_line_fraction(q.level, rng)
    if q.choices or q.visual or q.ask:
        return q
    forms = WORD_FORMS[:] if q.level > 0 else CP_FORMS[:]  # au CP : pas d'estimation ni de donnée inutile
    rng.shuffle(forms)
    for form in forms:
        out = form(q, rng)
        if out is not None:
            return out
    return q
