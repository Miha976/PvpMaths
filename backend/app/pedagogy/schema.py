"""Schémas en barres : modéliser un problème, comme le recommandent les programmes (méthode dite « de Singapour »).

Le schéma est déduit de la formule de la réponse, sans rien écrire de plus dans le TOML :

- a + b (+ c…)        → « parties » : une barre faite des morceaux a, b… ; on cherche le tout ;
- a − b               → « parties » : le tout a, un morceau b ; on cherche l'autre morceau ;
- n × a               → « groupes » : n morceaux égaux de a ; on cherche le tout ;
- a ÷ n (juste)       → « groupes » : a partagé en n morceaux égaux ; on cherche un morceau ;
- n × f / d           → « fraction » : la barre de n coupée en d parts, f coloriées ; on cherche les f/d ;
- n − n × f / d       → « fraction » : pareil, mais on cherche ce qui reste.

Sans formule (calculs générés par le code), on retrouve l'opération à partir des nombres de l'énoncé.
Dans le TOML, `schema = false` empêche le schéma quand il serait trompeur.

Le schéma part au client sans la valeur cherchée (`public_schema`) : on peut l'afficher comme un coup de pouce
avant de répondre, puis complet dans la correction.
"""
from __future__ import annotations

import ast
import re
from fractions import Fraction
from typing import Any

from .diagnosis import _close, _operation, prompt_numbers
from .generators import fmt

# notions où un schéma aide à comprendre (pas pour « 7 × 8 » en calcul mental)
SCHEMA_SKILLS = {"problemes", "proportion", "mesures", "fractions"}
MAX_PARTS = 5


def _num(v: Any) -> float:
    return float(v)


class _Tree:
    """La formule de la réponse, où chaque nom calculé (`calc`) est remplacé par sa propre formule."""

    def __init__(self, calc: dict[str, str], env: dict[str, Any]):
        self.calc = calc
        self.env = env

    def resolve(self, node: ast.AST, depth: int = 0) -> ast.AST:
        if isinstance(node, ast.Expression):
            return self.resolve(node.body, depth)
        if isinstance(node, ast.Name) and node.id in self.calc and depth < 6:
            return self.resolve(ast.parse(self.calc[node.id], mode="eval"), depth + 1)
        if isinstance(node, ast.BinOp):
            return ast.BinOp(self.resolve(node.left, depth), node.op, self.resolve(node.right, depth))
        return node

    def leaf(self, node: ast.AST) -> float | None:
        """Valeur d'une feuille (variable tirée au sort ou nombre), sinon None."""
        if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)):
            return float(node.value)
        if isinstance(node, ast.Name) and node.id in self.env and isinstance(self.env[node.id], (int, float, Fraction)):
            return _num(self.env[node.id])
        return None


def _terms(node: ast.AST) -> list[ast.AST]:
    if isinstance(node, ast.BinOp) and isinstance(node.op, ast.Add):
        return _terms(node.left) + _terms(node.right)
    return [node]


def _is_count(v: float) -> bool:
    return v == int(v) and 2 <= v <= 1000


EACH_BEFORE = re.compile(r"(?:\bde|\bd'|\bà|chacune?|contient|coûte|mesure|pèse|vaut)\s*$", re.I)
EACH_AFTER = re.compile(r"^[^.,;!?]{0,25}?\b(?:par|chacune?|l'une?|pièce|le litre|le kilo|chaque)\b", re.I)


def _where(prompt: str, value: float) -> int:
    """Position du nombre dans l'énoncé (-1 s'il n'y est pas)."""
    text = prompt.replace("\u202f", " ").replace("\u00a0", " ")
    m = re.search(r"(?<![\d,])" + re.escape(fmt(value).replace("\u202f", " ").replace("\u00a0", " ")) + r"(?![\d]|,\d)", text)
    return m.start() if m else -1


def _is_each(prompt: str, value: float) -> bool:
    """Ce nombre est-il la taille d'un groupe ? « 6 rangées de 4 », « 3 choux par invité », « chacun 3 tartines »."""
    i = _where(prompt, value)
    if i < 0:
        return False
    text = prompt.replace("\u202f", " ").replace("\u00a0", " ")
    end = i + len(fmt(value))
    return bool(EACH_BEFORE.search(text[max(0, i - 14):i])) or bool(EACH_AFTER.match(text[end:]))


def _groups(a: float, b: float, answer: float, prompt: str) -> dict[str, Any] | None:
    """n morceaux égaux de même taille : « 14 sacs de 20 kg » → 14 morceaux de 20."""
    if not (_is_count(a) or _is_count(b)) or re.search(r"\baire\b", prompt, re.I) or "²" in prompt:
        return None  # une aire se dessine en quadrillage, pas en barres
    # « 10 fois plus » : le multiplicateur n'est pas écrit dans l'énoncé, c'est lui le nombre de groupes
    if _is_count(b) and _where(prompt, b) < 0 <= _where(prompt, a):
        a, b = b, a
    elif _is_count(a) and _where(prompt, a) < 0 <= _where(prompt, b):
        pass
    elif not _is_count(a) or (_is_count(b) and _is_each(prompt, a) and not _is_each(prompt, b)):
        a, b = b, a
    elif _is_count(b) and not _is_each(prompt, b) and not _is_each(prompt, a):
        # sans indice, le nombre de groupes vient en premier : « 7 rangées … 4 »
        if 0 <= _where(prompt, b) < _where(prompt, a):
            a, b = b, a
    return {"kind": "groupes", "n": int(a), "each": b, "total": answer, "ask": "total"}


def _division(a: float, b: float, answer: float, prompt: str) -> dict[str, Any] | None:
    """a ÷ b : partage (b parts, on cherche une part) ou groupement (parts de b, on cherche combien)."""
    quotition = "combien de fois" in prompt.lower() or _is_each(prompt, b)
    if quotition and _is_count(answer) and answer <= 50:
        return {"kind": "groupes", "n": int(answer), "each": b, "total": a, "ask": "n"}
    if not quotition and _is_count(b) and b <= 50:
        return {"kind": "groupes", "n": int(b), "each": answer, "total": a, "ask": "each"}
    return None


def _fraction(t: _Tree, node: ast.AST) -> tuple[float, int, int] | None:
    """n × f / d (dans n'importe quel ordre) → (n, f, d)."""
    if not (isinstance(node, ast.BinOp) and isinstance(node.op, (ast.Div, ast.Mult))):
        return None
    leaves: list[tuple[str, float]] = []

    def walk(n: ast.AST, inverse: bool) -> bool:
        if isinstance(n, ast.BinOp) and isinstance(n.op, ast.Mult):
            return walk(n.left, inverse) and walk(n.right, inverse)
        if isinstance(n, ast.BinOp) and isinstance(n.op, ast.Div):
            return walk(n.left, inverse) and walk(n.right, not inverse)
        v = t.leaf(n)
        if v is None:
            return False
        leaves.append(("/" if inverse else "*", v))
        return True

    if not walk(node, False):
        return None
    dens = [v for op, v in leaves if op == "/"]
    nums = [v for op, v in leaves if op == "*"]
    if len(dens) != 1 or len(nums) not in (1, 2):
        return None
    d = dens[0]
    if d != int(d) or d < 2:
        return None
    if len(nums) == 1:
        return nums[0], 1, int(d)
    small = [v for v in nums if v == int(v) and 1 <= v < d]
    if not small:
        return None
    f = min(small)
    n = nums[1] if nums[0] == f else nums[0]
    return n, int(f), int(d)


def _written(prompt: str, f: int, d: int) -> bool:
    """La fraction (ou le pourcentage) est-elle écrite dans l'énoncé ? Sinon ce n'est pas une fraction d'une quantité
    (« 5 L pour 100 km » n'est pas « les 5/100 »)."""
    text = prompt.replace(" ", " ").replace("\u202f", " ")
    return f"{f}/{d}" in text.replace(" ", "") or (d == 100 and (f"{f} %" in text or f"{f}%" in text))


def _conversion(node: ast.AST) -> bool:
    """× ou ÷ par 10, 100, 1 000, 60… écrit dans la formule : un changement d'unité, pas des groupes."""
    return isinstance(node, ast.BinOp) and any(
        isinstance(x, ast.Constant) and x.value in (10, 100, 1000, 60, 24, 3600) for x in (node.left, node.right))


def from_formula(expr: str, calc: dict[str, str], env: dict[str, Any], answer: float, prompt: str = "") -> dict[str, Any] | None:
    t = _Tree(calc, env)
    try:
        node = t.resolve(ast.parse(expr, mode="eval"))
    except SyntaxError:
        return None

    terms = _terms(node)
    if len(terms) >= 2:
        values = [t.leaf(x) for x in terms]
        if all(v is not None for v in values) and len(values) <= MAX_PARTS:
            return {"kind": "parties", "parts": values, "total": answer, "ask": "total"}
        return None

    if isinstance(node, ast.BinOp) and isinstance(node.op, ast.Sub):
        whole = t.leaf(node.left)
        frac = _fraction(t, node.right)
        if whole is not None and frac and _close(frac[0], whole) and _written(prompt, frac[1], frac[2]):
            n, f, d = frac
            return {"kind": "fraction", "num": f, "den": d, "total": n, "part": n * f / d, "rest": answer, "ask": "rest"}
        part = t.leaf(node.right)
        if whole is not None and part is not None:
            return {"kind": "parties", "parts": [part, answer], "total": whole, "ask": "parts.1"}
        return None

    frac = _fraction(t, node)
    if frac and _written(prompt, frac[1], frac[2]) and frac[2] <= 100 and frac[1] < frac[2] and _close(frac[0] * frac[1] / frac[2], answer) and frac[0] != frac[2]:
        n, f, d = frac
        if not (f == 1 and isinstance(node, ast.BinOp) and isinstance(node.op, ast.Div)):
            return {"kind": "fraction", "num": f, "den": d, "total": n, "part": answer, "rest": n - answer, "ask": "part"}

    if _conversion(node):
        return None
    if isinstance(node, ast.BinOp) and isinstance(node.op, (ast.Mult, ast.Div)):
        a, b = t.leaf(node.left), t.leaf(node.right)
        if a is not None and b is not None:
            return (_groups if isinstance(node.op, ast.Mult) else _division)(a, b, answer, prompt)
    return None


def from_prompt(prompt: str, answer: float) -> dict[str, Any] | None:
    """Sans formule : une seule opération entre deux nombres de l'énoncé donne la réponse."""
    found = _operation(prompt_numbers(prompt), answer)
    if not found:
        return None
    sym, a, b = found
    if sym == "+":
        return {"kind": "parties", "parts": [a, b], "total": answer, "ask": "total"}
    if sym == "−":
        return {"kind": "parties", "parts": [b, answer], "total": a, "ask": "parts.1"}
    if sym == "×":
        return _groups(a, b, answer, prompt)
    if sym == "÷":
        return _division(a, b, answer, prompt)
    return None


def public_schema(schema: dict[str, Any] | None) -> dict[str, Any] | None:
    """Le schéma sans la valeur cherchée (avant la réponse)."""
    if not schema:
        return None
    out = {**schema, "parts": list(schema["parts"])} if "parts" in schema else dict(schema)
    ask = schema["ask"]
    if ask.startswith("parts."):
        out["parts"][int(ask.split(".")[1])] = None
    else:
        out[ask] = None
    if schema["kind"] == "fraction" and ask in ("part", "rest"):
        out["part" if ask == "rest" else "rest"] = None  # sinon on déduirait la réponse par soustraction
    return out
