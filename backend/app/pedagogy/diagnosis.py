"""Diagnostic d'une réponse fausse : dire à l'enfant ce qui s'est sans doute passé.

« Pas tout à fait » n'aide pas beaucoup. Beaucoup d'erreurs de CM2 se reconnaissent pourtant :
- une erreur décrite par l'auteur de la question (`erreurs` dans le TOML) ;
- une fraction d'une quantité à moitié calculée (1/3 au lieu des 2/3, la part faite au lieu du reste) ;
- la réponse est 10, 100 ou 1 000 fois trop grande ou trop petite (virgule, zéros, conversion) ;
- l'enfant a fait une autre opération avec les nombres de l'énoncé (14 + 20 au lieu de 14 × 20) ;
- il a recopié un nombre de l'énoncé ;
- une heure comptée comme 100 minutes ;
- il y est presque (1 d'écart, un seul chiffre faux).

Le diagnostic est une phrase courte et bienveillante. On ne dit rien quand on ne sait pas : mieux vaut
se taire que se tromper de raison.
"""
from __future__ import annotations

import re
from typing import Any

from .generators import Question, fmt, parse_answer

# familles d'unités : un facteur 10, 100 ou 1 000 vient d'une conversion si l'énoncé parle d'une autre unité de la famille
UNIT_FAMILIES = [
    {"mm", "cm", "dm", "m", "dam", "hm", "km"},
    {"mg", "g", "kg", "t"},
    {"mL", "cL", "dL", "L", "l"},
    {"mm²", "cm²", "dm²", "m²", "km²", "ha", "a"},
]


def _other_unit(prompt: str, unit: str | None) -> str | None:
    """Une autre unité de la même famille, écrite après un nombre dans l'énoncé (« 500 g » quand on répond en kg)."""
    family = next((f for f in UNIT_FAMILIES if unit in f), None)
    if not family:
        return None
    for m in re.finditer(r"\d\s*([a-zA-Z]+²?)(?![a-zA-Zéè])", prompt):
        if m.group(1) in family and m.group(1) != unit:
            return m.group(1)
    return None

# nombres écrits à la française dans un énoncé : 12 345,6 · 2,5 · 40
NUMBER_RE = re.compile(r"(?<![\d,])\d{1,3}(?:[   ]\d{3})+(?:,\d+)?|(?<![\d,])\d+(?:,\d+)?")

# « les 2/3 », « 1/4 », « 75 % » dans un énoncé
FRACTION_RE = re.compile(r"(\d+)\s*/\s*(\d+)")
PERCENT_RE = re.compile(r"(\d+(?:,\d+)?)\s*%")

PLACES = ["des unités", "des dizaines", "des centaines", "des milliers", "des dizaines de milliers",
          "des centaines de milliers"]


def _close(a: float, b: float) -> bool:
    return abs(a - b) < 1e-6 * max(1.0, abs(a), abs(b))


def prompt_numbers(prompt: str) -> list[float]:
    """Les nombres de l'énoncé, dans l'ordre, sans doublons (au plus 8)."""
    out: list[float] = []
    for m in NUMBER_RE.finditer(prompt):
        v = parse_answer(m.group(0))
        if v is not None and not any(_close(v, x) for x in out):
            out.append(v)
    return out[:8]


OPS = {
    "+": (lambda a, b: a + b, "additionné {a} et {b}", "additionner"),
    "−": (lambda a, b: a - b, "soustrait {b} de {a}", "soustraire"),
    "×": (lambda a, b: a * b, "multiplié {a} par {b}", "multiplier"),
    "÷": (lambda a, b: a / b if b else None, "divisé {a} par {b}", "diviser"),
}


def _operation(nums: list[float], value: float) -> tuple[str, float, float] | None:
    """Une opération entre deux nombres de l'énoncé qui donne `value` (la plus simple d'abord)."""
    for sym in OPS:
        f = OPS[sym][0]
        for i, a in enumerate(nums):
            for j, b in enumerate(nums):
                # + et × : les nombres dans l'ordre de l'énoncé ; − et ÷ : dans les deux sens
                if i == j or (sym in "+×" and j < i):
                    continue
                r = f(a, b)
                # une division qui ne tombe pas juste n'est pas une erreur d'enfant plausible
                if r is None or r < 0 or (sym == "÷" and abs(r * 100 - round(r * 100)) > 1e-6):
                    continue
                if _close(r, value):
                    return sym, a, b
    return None


def _fraction(prompt: str, nums: list[float], value: float, expected: float) -> str | None:
    """Erreurs classiques avec une fraction (ou un pourcentage) d'une quantité N."""
    parts = [(int(a), int(b), f"{a}/{b}") for a, b in FRACTION_RE.findall(prompt) if int(b)]
    parts += [(parse_answer(p), 100, f"{p} %") for p in PERCENT_RE.findall(prompt)]
    for a, b, label in parts:
        for n in nums:
            if n in (a, b):
                continue
            unit, part = n / b, n * a / b
            rest = n - part
            if a != 1 and b != 100 and _close(value, unit) and (_close(expected, part) or _close(expected, rest)):
                text = (f"Tu as trouvé 1/{b} de {fmt(n)}, c'est {fmt(unit)}. Pour les {label}, "
                        f"il faut encore multiplier par {a} : {fmt(unit)} × {a} = {fmt(part)}.")
                if _close(expected, rest):
                    text += f" Puis la question demande ce qui reste : {fmt(n)} − {fmt(part)}."
                return text
            if _close(value, part) and _close(expected, rest):
                return (f"Tu as calculé les {label} de {fmt(n)} ({fmt(part)}). "
                        f"Mais la question demande ce qui reste : {fmt(n)} − {fmt(part)}.")
            if _close(value, rest) and _close(expected, part):
                return f"Tu as calculé ce qui reste ({fmt(rest)}). La question demande les {label} de {fmt(n)}."
    return None


def _one_digit_off(given: float, expected: float) -> int | None:
    """Rang du seul chiffre qui diffère (0 = unités), si les deux nombres entiers ne diffèrent que d'un chiffre."""
    if given != int(given) or expected != int(expected):
        return None
    g, e = str(int(given)), str(int(expected))
    if len(g) != len(e):
        return None
    diff = [i for i in range(len(g)) if g[i] != e[i]]
    return len(g) - 1 - diff[0] if len(diff) == 1 else None


def _number_line(q: Question, value: float, expected: float) -> str:
    v = q.visual or {}
    step = v["step"]
    if abs(abs(value - expected) - 1) < step / 2:
        return "Tu es à 1 unité près : regarde bien les nombres écrits sous la droite."
    label = f"1/{round(1 / step)}" if v.get("fractions") else fmt(step)
    if abs(abs(value - expected) - step) < step / 2:
        return f"Presque : tu es à un trait près. Chaque petit trait vaut {label}."
    return f"Chaque petit trait vaut {label}. Compte les traits à partir de {fmt(v['min'])}."


def diagnose(q: Question, raw: Any) -> str | None:
    """Phrase qui explique l'erreur probable, ou None si on ne la reconnaît pas."""
    value = parse_answer(raw)
    if value is None:
        return None
    if q.choices:
        for trap, text in q.traps:
            if _close(trap, value):
                return text
        return None
    expected = float(q.answer)
    if _close(value, expected):
        return None
    if q.visual and q.visual.get("kind") == "droite":
        return _number_line(q, value, expected)

    # 1. erreurs prévues par l'auteur de la question
    for trap, text in q.traps:
        if _close(trap, value):
            return text

    nums = prompt_numbers(q.prompt)

    # 2. une fraction ou un pourcentage d'une quantité
    text = _fraction(q.prompt, nums, value, expected)
    if text:
        return text

    # 3. dix, cent ou mille fois trop grand ou trop petit
    if expected and value:
        ratio = value / expected
        for k in (10, 100, 1000):
            for r, big in ((k, True), (1 / k, False)):
                if _close(ratio, r):
                    trop = f"{fmt(k)} fois trop {'grande' if big else 'petite'}"
                    other = _other_unit(q.prompt, q.unit)
                    if other:
                        return f"Ta réponse est {trop}. As-tu bien converti les {other} en {q.unit} ?"
                    return f"Ta réponse est {trop} : vérifie la place de la virgule et le nombre de zéros."

    # 4. une autre opération avec les nombres de l'énoncé
    done = _operation(nums, value)
    if done:
        sym, a, b = done
        did = OPS[sym][1].format(a=fmt(a), b=fmt(b))
        right = _operation(nums, expected)
        text = f"On dirait que tu as {did} ({fmt(value)})."
        if right and right[0] != sym:
            rs, ra, rb = right
            return f"{text} Ici, il fallait {OPS[rs][2]} : {fmt(ra)} {rs} {fmt(rb)}."
        if right:
            return f"{text} C'est la bonne opération, mais vérifie quels nombres de l'énoncé utiliser."
        return f"{text} Relis la question : est-ce le bon calcul ?"

    # 5. un nombre recopié
    if any(_close(value, n) for n in nums):
        return "C'est un nombre de l'énoncé : il faut faire un calcul avec les nombres de l'énoncé."

    # 6. une heure comptée comme 100 minutes
    if q.unit == "min" and value != expected and abs(value - expected) % 40 == 0 and abs(value - expected) <= 160:
        return "Attention : une heure, c'est 60 minutes, pas 100."

    # 7. presque
    if value == int(value) and expected == int(expected):
        if abs(value - expected) == 1:
            return "Tu y es presque : il y a 1 d'écart. Recompte, et vérifie le dernier calcul."
        rank = _one_digit_off(value, expected)
        if rank is not None and rank < len(PLACES):
            if q.skill == "posees" or abs(value - expected) == 10 ** rank:
                return f"Un seul chiffre est faux, celui {PLACES[rank]} : vérifie la retenue."
            return f"Un seul chiffre est faux, celui {PLACES[rank]}. Le reste est juste !"
    return None
