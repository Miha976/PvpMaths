"""Générateurs de questions alignés sur le programme de maths de CM2.

Chaque compétence (skill) propose 5 niveaux de difficulté. Une question contient :
- l'énoncé (prompt) et la réponse attendue (jamais envoyée au client avant la correction),
- des indices progressifs (hints) que l'enfant peut débloquer,
- une correction détaillée (explanation) pas à pas,
- éventuellement un support visuel (opération posée, fraction).

Les calculs demandent une réponse saisie : l'enfant doit *produire* le résultat.
Les situations de la vie courante (pedagogy/bank.py) ajoutent d'autres formes :
choix entre plusieurs offres, estimation, vrai/faux, heures… (champ `choices`).
"""
from __future__ import annotations

import random
import re
import uuid
from dataclasses import dataclass, field, asdict
from decimal import Decimal
from fractions import Fraction
from math import gcd
from typing import Any, Callable

# Échelle des maths, du CP à l'adulte. Chaque notion n'ouvre qu'une partie de l'échelle (Skill.min_level, max_level) :
# les niveaux 1 à 5 sont ceux d'avant (du CE1 au début du collège), 0 et 6 à 9 s'ouvrent notion par notion.
MIN_LEVEL, MAX_LEVEL = 0, 9
GRADES = ["CP", "CE1", "CE2", "CM1", "CM2", "6e", "5e", "4e", "3e", "Expert"]


# --------------------------------------------------------------------------- #
# Modèle
# --------------------------------------------------------------------------- #
# « de » / « que » devant une voyelle (pas devant « onze », ni devant un h : aspiré ou non, on laisse l'auteur décider)
_ELISION = re.compile(r"\b([Dd]e|[Qq]ue) (?!onze\b)(?=[AEIOUYÉÈÊËÂÀÎÏÔÛŒaeiouéèêëâàîïôûœ])(?![Yy][aeiouéèê])")


def elide(text: str) -> str:
    """« de Inès » → « d'Inès », « que Anli » → « qu'Anli », « de élèves » → « d'élèves »."""
    return _ELISION.sub(lambda m: m.group(1)[:-1] + "'", text)


@dataclass
class Question:
    skill: str
    level: int
    prompt: str
    answer: float
    explanation: list[str]
    hints: list[str] = field(default_factory=list)
    visual: dict[str, Any] | None = None
    unit: str | None = None
    decimals: int = 0
    choices: list[str] | None = None   # question à choix : `answer` est l'indice de la bonne réponse
    theme: str | None = None           # thème de la situation (cuisine, sport…), None pour un calcul « nu »
    template: str | None = None        # identifiant de la situation, pour éviter les répétitions
    decor: str | None = None           # île dont le décor raconte la question (modèles de `modeles/`)
    # erreurs prévues par l'auteur : [valeur fausse (ou indice du choix), explication] — jamais envoyées avant la réponse
    traps: list[list[Any]] = field(default_factory=list)
    # schéma en barres du problème (voir schema.py) ; envoyé sans la valeur cherchée avant la réponse
    schema: dict[str, Any] | None = None
    ask: str | None = None             # consigne sous l'énoncé (« Quel calcul permet de répondre ? »), voir forms.py
    answer_label: str | None = None    # réponse écrite autrement qu'en décimal (« 3/4 » sur une droite graduée)
    topic: str | None = None           # sous-thème de la notion (voir topics.py), pour régler un duel
    time_s: int | None = None          # temps pour répondre en partie à plusieurs, s'il est fixé (voir timing.py)
    # « remettre dans l'ordre » : les éléments, dans l'ordre affiché (mélangé). On répond en les touchant dans le bon
    # ordre ; la réponse est le nombre formé par leurs positions affichées (1 à 9) : « 3142 » (voir order_question).
    order: list[str] | None = None
    id: str = field(default_factory=lambda: uuid.uuid4().hex[:12])

    def __post_init__(self) -> None:
        # « de Inès », « de élèves » : les prénoms et les mots insérés au hasard peuvent commencer par une voyelle
        self.prompt = elide(self.prompt)
        self.ask = elide(self.ask) if self.ask else self.ask
        self.explanation = [elide(t) for t in self.explanation]
        self.hints = [elide(t) for t in self.hints]
        self.traps = [[v, elide(t) if isinstance(t, str) else t] for v, t in self.traps]
        if self.choices:
            self.choices = [elide(c) for c in self.choices]

    def expected_label(self) -> str:
        if self.order:
            return " → ".join(self.order[int(d) - 1] for d in str(int(self.answer)))
        if self.choices:
            return self.choices[int(self.answer)]
        if self.answer_label:
            return self.answer_label
        if self.unit == "€" and self.answer != int(self.answer):
            return f"{self.answer:.2f}".replace(".", ",")  # 6,10 et non 6,1 pour un prix
        return fmt(self.answer)

    def public(self, with_hints: bool = True) -> dict[str, Any]:
        """Version envoyée au client : sans la réponse ni la correction."""
        from .schema import public_schema
        return {
            "id": self.id,
            "skill": self.skill,
            "level": self.level,
            "prompt": self.prompt,
            "hints": self.hints if with_hints else [],
            "visual": self.visual,
            "unit": self.unit,
            "decimals": self.decimals,
            "choices": self.choices,
            "theme": self.theme,
            "schema": public_schema(self.schema),
            "ask": self.ask,
            "order": self.order,
        }

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "Question":
        known = cls.__dataclass_fields__
        fields = {k: v for k, v in data.items() if k in known}
        # les questions de culture enregistrées avant 2026-12-30 (cahier d'erreurs) gardaient leur source en dernière ligne
        if fields.get("choices") and fields.get("explanation"):
            fields["explanation"] = [line for line in fields["explanation"] if not str(line).startswith("Source : ")]
        return cls(**fields)


# --------------------------------------------------------------------------- #
# Outils
# --------------------------------------------------------------------------- #
def fmt(value: float | int | Decimal | Fraction) -> str:
    """Formate un nombre à la française : 12 345,6"""
    if isinstance(value, Fraction):
        value = Decimal(value.numerator) / Decimal(value.denominator)
    v = Decimal(str(value)).quantize(Decimal("0.000001"))
    negative = v < 0
    v = abs(v)
    integer = int(v)
    frac = v - integer
    int_str = f"{integer:,}".replace(",", " ")
    if frac == 0:
        out = int_str
    else:
        out = int_str + "," + f"{frac:.6f}"[2:].rstrip("0")
    return ("-" if negative else "") + out


def parse_answer(raw: Any) -> float | None:
    if raw is None:
        return None
    if isinstance(raw, (int, float)):
        return float(raw)
    text = str(raw).strip().replace(" ", "").replace(" ", "").replace(",", ".")
    if not text:
        return None
    try:
        return float(text)
    except ValueError:
        return None


# familles d'unités : une réponse écrite dans une autre unité de la famille n'est pas juste (500 g pour 0,5 kg)
UNIT_FAMILIES = [
    {"mm", "cm", "dm", "m", "dam", "hm", "km"},
    {"mg", "g", "kg", "t"},
    {"ml", "cl", "dl", "l"},
    {"mm²", "cm²", "dm²", "m²", "km²", "ha", "a"},
]

_FRACTION = re.compile(r"^(\d+)/(\d+)$")
_DURATION = re.compile(r"^(\d+)h(?:(\d{1,2})(?:min|mn)?)?$")
_WITH_UNIT = re.compile(r"^([-+]?[\d.,]+)([^\d.,].*)$")


@dataclass
class Reading:
    """Ce que l'enfant a répondu : la valeur, une remarque si on l'accepte sous une autre écriture,
    ou la raison pour laquelle cette écriture ne convient pas ici."""
    value: float | None
    note: str | None = None
    refusal: str | None = None


def _family(unit: str) -> int | None:
    u = unit.lower()
    return next((i for i, f in enumerate(UNIT_FAMILIES) if u in f), None)


def read_answer(q: Question, raw: Any) -> Reading:
    """Lit une réponse avec indulgence : « 3/4 », « 1 h 30 » (en minutes), « 28 kg », « 0.5 », « 12 000 ».

    Une écriture qui recopie l'énoncé n'est pas acceptée : « 3/4 » quand on demande d'écrire 3/4 en décimal,
    « 1 h 35 » quand on demande combien de minutes font 1 h 35."""
    if raw is None or isinstance(raw, (int, float)) or q.choices:
        return Reading(parse_answer(raw))
    text = re.sub(r"[\s\u00a0\u202f]", "", str(raw))
    prompt = re.sub(r"[\u00a0\u202f]", " ", q.prompt)

    m = _FRACTION.match(text)
    if m:
        num, den = int(m.group(1)), int(m.group(2))
        if not den:
            return Reading(None)
        value = Fraction(num, den)
        for a, b in re.findall(r"(\d+)\s*/\s*(\d+)", prompt):
            if int(b) and Fraction(int(a), int(b)) == value and abs(float(value) - float(q.answer)) < 1e-6:
                return Reading(None, refusal=f"{num}/{den} est déjà dans l'énoncé : on demande de l'écrire autrement.")
        return Reading(float(value))

    m = _DURATION.match(text.lower())
    if m and q.unit == "min":
        h, mins = int(m.group(1)), int(m.group(2) or 0)
        if mins >= 60:
            return Reading(None)
        pattern = rf"\b{h}\s*h\s*0?{mins}\b" if mins else rf"\b{h}\s*h\b"
        if re.search(pattern, prompt):
            return Reading(None, refusal=f"{h} h {mins:02d}, c'est l'énoncé : on demande combien de minutes cela fait.")
        total = h * 60 + mins
        return Reading(float(total), note=f"{h} h {mins:02d}, c'est bien {total} min.")

    m = _WITH_UNIT.match(text)
    if m:
        value, unit = parse_answer(m.group(1)), m.group(2)
        expected = (q.unit or "").lower()
        u = unit.lower()
        if value is None:
            return Reading(None)
        if not expected or u in (expected, expected + "s", expected.rstrip("s")) or (u == "€" and expected == "€"):
            return Reading(value)
        if _family(u) is not None and _family(u) == _family(expected):
            return Reading(value, refusal=f"Ta réponse est en {unit}, mais on la demande en {q.unit}.")
        return Reading(None)
    return Reading(parse_answer(text))


def order_question(skill: str, level: int, prompt: str, items: list[str], rng: random.Random,
                   explanation: list[str], hints: list[str] | None = None) -> Question:
    """Une question « remettre dans l'ordre » : `items` dans le BON ordre, affichés mélangés (jamais déjà rangés).
    Réponse : les positions affichées des éléments, dans le bon ordre, écrites comme un nombre (« 3142 »)."""
    if not 2 <= len(items) <= 9 or len(set(items)) != len(items):
        raise ValueError("de 2 à 9 éléments, tous différents")
    shown = items[:]
    while shown == items:
        rng.shuffle(shown)
    answer = int("".join(str(shown.index(item) + 1) for item in items))
    return Question(skill, level, prompt, answer, explanation, hints or [], order=shown)


def check_answer(question: Question, raw: Any) -> bool:
    if question.order:
        # « 3142 » (les positions touchées), espaces tolérés ; ou l'ordre écrit en toutes lettres (« a → b → c »)
        text = str(raw).strip()
        if text == question.expected_label():
            return True
        digits = text.replace(" ", "").replace("\u00a0", "").replace("\u202f", "")
        return digits.isdigit() and digits == str(int(question.answer))
    if question.choices:
        value = parse_answer(raw)
        return value is not None and value == int(value) and int(value) == int(question.answer)
    reading = read_answer(question, raw)
    if reading.value is None or reading.refusal:
        return False
    value = reading.value
    if question.visual and question.visual.get("kind") == "droite":
        # curseur sur une droite graduée : la graduation la plus proche
        return abs(value - float(question.answer)) < question.visual["step"] / 2
    return abs(value - float(question.answer)) < 1e-6


PLACES = ["unités", "dizaines", "centaines", "milliers", "dizaines de milliers"]

NAMES = [
    "Léa", "Hugo", "Inès", "Malik", "Nour", "Sami", "Jade", "Yanis",
    "Anli", "Fatima", "Soumaïla", "Zaïna", "Tom", "Chloé", "Ibrahim", "Maya",
]


def _name(rng: random.Random) -> str:
    return rng.choice(NAMES)


def _elle_il(name: str) -> str:
    feminine = {"Léa", "Inès", "Nour", "Jade", "Fatima", "Zaïna", "Chloé", "Maya"}
    return "Elle" if name in feminine else "Il"


def _digits(n: int) -> list[int]:
    """Chiffres de droite à gauche."""
    return [int(c) for c in reversed(str(n))]


# --------------------------------------------------------------------------- #
# Explications des opérations posées
# --------------------------------------------------------------------------- #
def explain_addition(a: int, b: int) -> list[str]:
    da, db = _digits(a), _digits(b)
    steps, carry = [], 0
    for i in range(max(len(da), len(db))):
        x = da[i] if i < len(da) else 0
        y = db[i] if i < len(db) else 0
        total = x + y + carry
        expr = f"{x} + {y}" + (f" + {carry} (retenue)" if carry else "")
        new_carry = total // 10
        line = f"Colonne des {PLACES[i]} : {expr} = {total}"
        if new_carry:
            line += f" → j'écris {total % 10}, je retiens {new_carry}"
        steps.append(line)
        carry = new_carry
    if carry:
        steps.append(f"J'écris la dernière retenue {carry} à gauche.")
    steps.append(f"Résultat : {fmt(a)} + {fmt(b)} = {fmt(a + b)}")
    return steps


def explain_subtraction(a: int, b: int) -> list[str]:
    """Méthode par compensation (la plus enseignée en France)."""
    da, db = _digits(a), _digits(b)
    steps, carry = [], 0
    for i in range(len(da)):
        x = da[i]
        y = (db[i] if i < len(db) else 0) + carry
        if x < y:
            steps.append(
                f"Colonne des {PLACES[i]} : {x} − {y} impossible, j'ajoute 10 en haut : "
                f"{x + 10} − {y} = {x + 10 - y}, et je retiens 1 en bas sur la colonne suivante"
            )
            carry = 1
        else:
            steps.append(f"Colonne des {PLACES[i]} : {x} − {y} = {x - y}")
            carry = 0
    steps.append(f"Résultat : {fmt(a)} − {fmt(b)} = {fmt(a - b)}")
    return steps


def explain_mult_1digit(a: int, m: int) -> list[str]:
    steps, carry = [], 0
    for i, d in enumerate(_digits(a)):
        prod = d * m + carry
        expr = f"{d} × {m}" + (f" + {carry}" if carry else "")
        line = f"{PLACES[i].capitalize()} : {expr} = {prod}"
        if prod >= 10 and i < len(_digits(a)) - 1:
            line += f" → j'écris {prod % 10}, je retiens {prod // 10}"
            carry = prod // 10
        else:
            carry = 0 if i < len(_digits(a)) - 1 else 0
        steps.append(line)
    steps.append(f"Résultat : {fmt(a)} × {m} = {fmt(a * m)}")
    return steps


def explain_mult_2digits(a: int, b: int) -> list[str]:
    u, t = b % 10, b // 10
    p1, p2 = a * u, a * t * 10
    return [
        f"Je multiplie {fmt(a)} par les unités : {fmt(a)} × {u} = {fmt(p1)}",
        f"Je multiplie {fmt(a)} par les dizaines : je pose un 0, puis {fmt(a)} × {t} → {fmt(p2)}",
        f"J'additionne les deux lignes : {fmt(p1)} + {fmt(p2)} = {fmt(a * b)}",
        f"Résultat : {fmt(a)} × {b} = {fmt(a * b)}",
    ]


def explain_division(n: int, d: int) -> list[str]:
    steps, rest, started = [], 0, False
    quotient_digits = ""
    for ch in str(n):
        rest = rest * 10 + int(ch)
        if not started and rest < d:
            continue
        started = True
        q = rest // d
        steps.append(
            f"Dans {rest}, combien de fois {d} ? {q} fois ({q} × {d} = {q * d}), il reste {rest - q * d}"
        )
        quotient_digits += str(q)
        rest -= q * d
    steps.append(f"Quotient : {quotient_digits or '0'}, reste : {rest}")
    steps.append(f"Vérification : {d} × {quotient_digits or '0'} + {rest} = {n}")
    return steps


# --------------------------------------------------------------------------- #
# Compétences
# --------------------------------------------------------------------------- #
def gen_addition(level: int, rng: random.Random) -> Question:
    """Calcul mental : additions et soustractions."""
    if level == 1:
        ta, tb = rng.randint(1, 4), rng.randint(1, 4)
        ua = rng.randint(0, 8)
        ub = rng.randint(0, 9 - ua)
        a, b = ta * 10 + ua, tb * 10 + ub
        op = "+"
    elif level == 2:
        ua = rng.randint(3, 9)
        ub = rng.randint(10 - ua, 9)
        a, b = rng.randint(1, 6) * 10 + ua, rng.randint(1, 3) * 10 + ub
        op = "+"
    elif level == 3:
        a = rng.randint(40, 99)
        b = rng.randint(12, a - 10)
        op = "−"
    elif level == 4:
        a, b = rng.randint(120, 899), rng.randint(12, 99)
        op = rng.choice(["+", "−"])
    else:
        if rng.random() < 0.5:
            target = rng.choice([100, 1000])
            x = rng.randint(11, 89) if target == 100 else rng.randint(11, 99) * 10 + rng.choice([0, 5])
            return Question(
                "addition", level,
                f"Combien faut-il ajouter à {fmt(x)} pour obtenir {fmt(target)} ?",
                target - x,
                [
                    f"On cherche le complément : {fmt(x)} + ? = {fmt(target)}",
                    f"{fmt(target)} − {fmt(x)} = {fmt(target - x)}",
                ],
                hints=[
                    "Avance d'abord jusqu'à la dizaine (ou la centaine) suivante.",
                    f"Puis compte ce qu'il manque pour arriver à {fmt(target)}.",
                ],
            )
        a, b = rng.randint(4, 39) * 25, rng.randint(4, 39) * 25
        op = "+"

    if op == "+":
        result = a + b
        tens_b, units_b = (b // 10) * 10, b % 10
        explanation = [
            f"Je décompose {b} = {tens_b} + {units_b}",
            f"{fmt(a)} + {tens_b} = {fmt(a + tens_b)}",
            f"{fmt(a + tens_b)} + {units_b} = {fmt(result)}",
        ]
        hints = [f"Décompose {b} en dizaines et unités.", f"Commence par {fmt(a)} + {tens_b}."]
    else:
        result = a - b
        tens_b, units_b = (b // 10) * 10, b % 10
        explanation = [
            f"Je décompose {b} = {tens_b} + {units_b}",
            f"{fmt(a)} − {tens_b} = {fmt(a - tens_b)}",
            f"{fmt(a - tens_b)} − {units_b} = {fmt(result)}",
        ]
        hints = [f"Enlève d'abord les dizaines de {b}.", f"Commence par {fmt(a)} − {tens_b}."]
    return Question("addition", level, f"{fmt(a)} {op} {fmt(b)}", result, explanation, hints)


NINE_TRICK = "Astuce : 9 × n = 10 × n − n"


def gen_tables(level: int, rng: random.Random) -> Question:
    pools = {1: [2, 5, 10], 2: [2, 3, 4, 5], 3: list(range(2, 10)), 4: [6, 7, 8, 9]}
    if level <= 4:
        a = rng.choice(pools[level])
        b = rng.randint(6, 9) if level == 4 else rng.randint(1, 10)
        if rng.random() < 0.5:
            a, b = b, a
        hints = [f"Récite la table de {max(a, b) if level < 4 else a}.",
                 f"{a} × {b - 1} = {a * (b - 1)}, il reste à ajouter {a}." if b > 1 else "Multiplier par 1 ne change rien."]
        explanation = [f"{a} × {b} = {a * b}"]
        if 9 in (a, b):
            n = b if a == 9 else a
            explanation.append(f"{NINE_TRICK} → 10 × {n} − {n} = {10 * n - n}")
        elif a == b:
            explanation.append("C'est un carré, à connaître par cœur !")
        return Question("tables", level, f"{a} × {b}", a * b, explanation, hints)

    a, b = rng.randint(3, 9), rng.randint(3, 9)
    if rng.random() < 0.5:
        return Question(
            "tables", level, f"{a} × ? = {a * b}", b,
            [f"Dans la table de {a}, on cherche le résultat {a * b}", f"{a} × {b} = {a * b}, donc ? = {b}"],
            [f"Récite la table de {a} jusqu'à {a * b}."],
        )
    return Question(
        "tables", level, f"{a * b} ÷ {a}", b,
        [f"La division est l'opération inverse : {a} × ? = {a * b}", f"{a} × {b} = {a * b}, donc {a * b} ÷ {a} = {b}"],
        [f"Pense à la table de {a} : combien de fois {a} dans {a * b} ?"],
    )


def gen_mult10(level: int, rng: random.Random) -> Question:
    rule_mult = {10: "1 rang", 100: "2 rangs", 1000: "3 rangs"}
    if level == 1:
        n, k = rng.randint(2, 99), rng.choice([10, 100])
        op, res, dec = "×", n * k, 0
    elif level == 2:
        if rng.random() < 0.5:
            n, k = rng.randint(2, 99), 1000
            op, res, dec = "×", n * k, 0
        else:
            n, k = rng.randint(2, 99) * 10, 10
            op, res, dec = "÷", n // 10, 0
    elif level == 3:
        k = rng.choice([100, 1000])
        n = rng.randint(2, 99) * k
        op, res, dec = "÷", n // k, 0
    elif level == 4:
        n = Decimal(rng.randint(11, 999)) / Decimal(100)
        k = rng.choice([10, 100])
        op, res, dec = "×", n * k, 2
    else:
        n = Decimal(rng.randint(11, 9999)) / Decimal(10)
        k = rng.choice([10, 100, 1000])
        op, res, dec = "÷", n / k, 4
    if op == "×":
        expl = [f"Multiplier par {fmt(k)}, c'est rendre le nombre {fmt(k)} fois plus grand :",
                f"chaque chiffre se décale de {rule_mult[k]} vers la gauche.",
                f"{fmt(n)} × {fmt(k)} = {fmt(res)}"]
    else:
        expl = [f"Diviser par {fmt(k)}, c'est rendre le nombre {fmt(k)} fois plus petit :",
                f"chaque chiffre se décale de {rule_mult[k]} vers la droite.",
                f"{fmt(n)} ÷ {fmt(k)} = {fmt(res)}"]
    hints = [f"De combien de rangs les chiffres se déplacent-ils avec {fmt(k)} ?",
             "Utilise un tableau de numération : milliers, centaines, dizaines, unités, dixièmes…"]
    return Question("mult10", level, f"{fmt(n)} {op} {fmt(k)}", float(res), expl, hints, decimals=dec)


def gen_posees(level: int, rng: random.Random) -> Question:
    if level == 1:
        a, b = rng.randint(156, 899), rng.randint(156, 899)
        return Question(
            "posees", level, f"Pose et calcule : {fmt(a)} + {fmt(b)}", a + b, explain_addition(a, b),
            ["Aligne bien les unités sous les unités.", "Commence par la colonne des unités, à droite."],
            {"kind": "posed", "op": "+", "operands": [a, b]},
        )
    if level == 2:
        a = rng.randint(1200, 9800)
        b = rng.randint(300, a - 100)
        return Question(
            "posees", level, f"Pose et calcule : {fmt(a)} − {fmt(b)}", a - b, explain_subtraction(a, b),
            ["Le plus grand nombre se place en haut.",
             "Si le chiffre du haut est trop petit, ajoute 10 en haut et 1 en bas dans la colonne suivante."],
            {"kind": "posed", "op": "−", "operands": [a, b]},
        )
    if level == 3:
        a, m = rng.randint(123, 987), rng.randint(3, 9)
        return Question(
            "posees", level, f"Pose et calcule : {fmt(a)} × {m}", a * m, explain_mult_1digit(a, m),
            [f"Multiplie chaque chiffre de {a} par {m}, en commençant par les unités.",
             "N'oublie pas d'ajouter les retenues."],
            {"kind": "posed", "op": "×", "operands": [a, m]},
        )
    if level == 4:
        a, b = rng.randint(112, 789), rng.randint(12, 49)
        return Question(
            "posees", level, f"Pose et calcule : {fmt(a)} × {b}", a * b, explain_mult_2digits(a, b),
            [f"Calcule d'abord {a} × {b % 10}.", f"Puis {a} × {b // 10} dizaines : pense au 0 décalé !"],
            {"kind": "posed", "op": "×", "operands": [a, b]},
        )
    d = rng.randint(3, 9)
    n = rng.randint(120, 999)
    q, r = divmod(n, d)
    return Question(
        "posees", level, f"Pose la division : {fmt(n)} ÷ {d}. Quel est le quotient ?", q,
        explain_division(n, d),
        [f"Combien de fois {d} dans les premiers chiffres de {n} ?",
         "Vérifie toujours que le reste est plus petit que le diviseur."],
        {"kind": "division", "dividend": n, "divisor": d},
    )


def _dec(units: int, scale: int = 100) -> Decimal:
    return Decimal(units) / Decimal(scale)


def gen_decimaux(level: int, rng: random.Random) -> Question:
    hints_align = ["Aligne les virgules les unes sous les autres.",
                   "Tu peux compléter avec des zéros : 1,5 = 1,50"]
    if level == 1:
        a, b = (_dec(rng.choice([x for x in range(11, 50) if x % 10]), 10) for _ in range(2))
        res, prompt, op = a + b, f"{fmt(a)} + {fmt(b)}", "+"
    elif level == 2:
        a, b = _dec(rng.randint(101, 899)), _dec(rng.randint(11, 99), 10)
        res, prompt, op = a + b, f"{fmt(a)} + {fmt(b)}", "+"
    elif level == 3:
        a = _dec(rng.randint(300, 999))
        b = _dec(rng.randint(101, int(a * 100) - 50))
        if rng.random() < 0.5:
            b = Decimal(int(b * 10)) / 10
        res, prompt, op = a - b, f"{fmt(a)} − {fmt(b)}", "−"
    elif level == 4:
        if rng.random() < 0.5:
            x = _dec(rng.randint(101, 999))
            while x % 1 == 0 or x % 1 == Decimal("0.5"):
                x = _dec(rng.randint(101, 999))
            tenths = int((x * 10) % 10)
            res = int(x) + (1 if tenths >= 5 else 0)
            return Question(
                "decimaux", level, f"Arrondis {fmt(x)} à l'unité la plus proche.", res,
                [f"{fmt(x)} est entre {int(x)} et {int(x) + 1}.",
                 f"Je regarde le chiffre des dixièmes : {tenths}.",
                 ("5 ou plus → on arrondit à l'unité du dessus" if tenths >= 5
                  else "moins de 5 → on garde l'unité du dessous") + f" : {res}"],
                ["Regarde le chiffre juste après la virgule (les dixièmes).",
                 "S'il vaut 5 ou plus, on prend l'entier du dessus."],
            )
        whole = rng.randint(1, 9)
        a = Decimal(whole) + _dec(rng.randint(1, 9), 10)
        b = Decimal(whole) + _dec(rng.randint(11, 99))
        while b == a:
            b = Decimal(whole) + _dec(rng.randint(11, 99))
        res = max(a, b)
        return Question(
            "decimaux", level, f"Quel est le plus grand nombre : {fmt(a)} ou {fmt(b)} ? (écris-le)", float(res),
            [f"Même partie entière ({whole}) : je compare les dixièmes, puis les centièmes.",
             f"J'écris les deux nombres avec 2 chiffres après la virgule : {fmt(a)}0 et {fmt(b)}"
             if len(fmt(a).split(",")[1]) == 1 else f"{fmt(a)} et {fmt(b)}",
             f"Le plus grand est {fmt(res)}"],
            ["Écris les deux nombres avec le même nombre de chiffres après la virgule.",
             "Un nombre plus long n'est pas forcément plus grand !"],
            decimals=2,
        )
    else:
        a = _dec(rng.choice([25, 75, 125, 150, 250, 120, 15, 35, 45, 225, 350]))
        m = rng.randint(2, 9)
        res = a * m
        cents = int(a * 100)
        return Question(
            "decimaux", level, f"{fmt(a)} × {m}", float(res),
            [f"Je calcule sans la virgule : {cents} × {m} = {cents * m}",
             f"{fmt(a)} a des centièmes, donc je divise par 100 : {fmt(res)}"],
            ["Calcule comme si la virgule n'existait pas.", "Puis replace la virgule au bon endroit."],
            decimals=2,
        )
    return Question(
        "decimaux", level, prompt, float(res),
        [f"J'aligne les virgules et je calcule colonne par colonne.", f"{prompt} = {fmt(res)}"],
        hints_align,
        {"kind": "posed", "op": op, "operands": [float(a), float(b)]},
        decimals=2,
    )


def gen_fractions(level: int, rng: random.Random) -> Question:
    if level == 1:
        den, word = rng.choice([(2, "La moitié"), (4, "Le quart"), (3, "Le tiers")])
        n = den * rng.randint(2, 15)
        return Question(
            "fractions", level, f"{word} de {n}", n // den,
            [f"{word} de {n}, c'est {n} ÷ {den}", f"{n} ÷ {den} = {n // den}"],
            [f"Partage {n} en {den} parts égales."],
        )
    if level in (2, 5):
        dens = [3, 4, 5] if level == 2 else [5, 6, 8, 10]
        den = rng.choice(dens)
        num = rng.randint(2, den - 1)
        if gcd(num, den) != 1:
            num = 1 if den == 2 else den - 1
        q = den * rng.randint(2, 6 if level == 2 else 12)
        res = q // den * num
        return Question(
            "fractions", level, f"Calcule {num}/{den} de {q}", res,
            [f"1/{den} de {q} = {q} ÷ {den} = {q // den}",
             f"{num}/{den} de {q} = {num} × {q // den} = {res}"],
            [f"Cherche d'abord 1/{den} de {q}.", f"Puis multiplie par {num}."],
            {"kind": "fraction", "num": num, "den": den},
        )
    if level == 3:
        num, den, val = rng.choice([(1, 2, 0.5), (1, 4, 0.25), (3, 4, 0.75), (1, 10, 0.1), (7, 10, 0.7),
                                    (3, 10, 0.3), (1, 5, 0.2), (2, 5, 0.4), (23, 100, 0.23), (3, 2, 1.5)])
        return Question(
            "fractions", level, f"Écris {num}/{den} sous forme de nombre décimal", val,
            [f"{num}/{den} = {num} ÷ {den} = {fmt(val)}"] +
            ([f"Astuce : {num}/{den} = {int(val * 100)}/100"] if den in (2, 4, 5) else []),
            ["1/10 = 0,1 et 1/100 = 0,01", "Essaie d'écrire la fraction avec 10 ou 100 en dessous."],
            {"kind": "fraction", "num": num, "den": den}, decimals=2,
        )
    # niveau 4
    if rng.random() < 0.5:
        den = rng.choice([2, 3, 4, 5, 10])
        units = rng.randint(2, 6)
        name = {2: "demis", 3: "tiers", 4: "quarts", 5: "cinquièmes", 10: "dixièmes"}[den]
        return Question(
            "fractions", level, f"Combien y a-t-il de {name} dans {units} unités ?", den * units,
            [f"Dans 1 unité, il y a {den} {name}.", f"Dans {units} unités : {units} × {den} = {den * units}"],
            [f"Combien de {name} dans 1 unité ?"],
        )
    den = rng.choice([4, 5, 6, 8, 10])
    a = rng.randint(1, den - 2)
    b = rng.randint(1, den - a)
    return Question(
        "fractions", level, f"{a}/{den} + {b}/{den} = ?/{den}  (donne le nombre du haut)", a + b,
        [f"Les dénominateurs sont identiques ({den}) : on additionne seulement les numérateurs.",
         f"{a} + {b} = {a + b}, donc {a}/{den} + {b}/{den} = {a + b}/{den}"],
        ["Quand le nombre du bas est le même, il ne change pas !"],
    )


def gen_problemes(level: int, rng: random.Random) -> Question:
    n = _name(rng)
    p = _elle_il(n)
    hints_base = ["Relis l'énoncé : que cherche-t-on exactement ?"]

    if level == 1:
        if rng.random() < 0.5:
            a, b = rng.randint(15, 60), rng.randint(8, 35)
            obj = rng.choice(["billes", "cartes Pokémon", "autocollants", "coquillages"])
            return Question(
                "problemes", level,
                f"{n} a {a} {obj}. À la récré, {p.lower()} en gagne {b}. Combien en a-t-{p.lower()} maintenant ?",
                a + b,
                ["On cherche combien il y en a en tout après avoir gagné : c'est une addition.",
                 f"{a} + {b} = {a + b}", f"{n} a maintenant {a + b} {obj}."],
                hints_base + ["Gagner, ça fait augmenter ou diminuer ?"], unit=obj,
            )
        a = rng.randint(40, 95)
        b = rng.randint(10, a - 10)
        obj = rng.choice(["mangues", "bonbons", "images", "perles"])
        return Question(
            "problemes", level,
            f"{n} avait {a} {obj}. {p} en donne {b} à sa sœur. Combien lui en reste-t-il ?",
            a - b,
            ["Donner fait diminuer la quantité : c'est une soustraction.",
             f"{a} − {b} = {a - b}", f"Il reste {a - b} {obj} à {n}."],
            hints_base + ["Donner, ça fait augmenter ou diminuer ?"], unit=obj,
        )

    if level == 2:
        k, per = rng.randint(4, 12), rng.randint(6, 25)
        item, container, plural = rng.choice([("biscuits", "Un paquet", "paquets"), ("crayons", "Une boîte", "boîtes"),
                                              ("œufs", "Un carton", "cartons"), ("élèves", "Un minibus", "minibus")])
        return Question(
            "problemes", level,
            f"{container} contient {per} {item}. Combien y a-t-il de {item} dans {k} {plural} ?",
            k * per,
            [f"On a {k} fois la même quantité ({per}) : c'est une multiplication.",
             f"{k} × {per} = {k * per}", f"Il y a {k * per} {item}."],
            hints_base + ["Quand on répète plusieurs fois la même quantité, quelle opération utilise-t-on ?"],
            unit=item,
        )

    if level == 3:
        parts, per = rng.randint(3, 9), rng.randint(6, 24)
        total = parts * per
        if rng.random() < 0.5:
            return Question(
                "problemes", level,
                f"On partage équitablement {total} mangues dans {parts} paniers. Combien de mangues par panier ?",
                per,
                ["On partage en parts égales : c'est une division.",
                 f"{total} ÷ {parts} = {per}  (vérification : {parts} × {per} = {total})",
                 f"Il y a {per} mangues par panier."],
                hints_base + ["Partager équitablement, c'est quelle opération ?"], unit="mangues",
            )
        pages = rng.randint(5, 14)
        size = rng.choice([6, 8, 9, 12])
        photos = pages * size - rng.randint(1, size - 1)
        needed = -(-photos // size)
        q, r = divmod(photos, size)
        return Question(
            "problemes", level,
            f"{n} range {photos} photos dans un album. Chaque page contient {size} photos. "
            f"Combien de pages faut-il au minimum pour ranger toutes les photos ?",
            needed,
            [f"{photos} ÷ {size} : quotient {q}, reste {r}.",
             f"{q} pages pleines ne suffisent pas : il reste {r} photos à ranger.",
             f"Il faut donc une page de plus : {q} + 1 = {needed} pages."],
            hints_base + ["Fais la division, puis réfléchis : que fait-on des photos qui restent ?"],
            unit="pages",
        )

    if level == 4:
        kind = rng.randint(0, 2)
        if kind == 0:
            c, pc, s = rng.randint(2, 6), rng.randint(2, 7), rng.randint(1, 5)
            total = c * pc + s
            return Question(
                "problemes", level,
                f"{n} achète {c} cahiers à {pc} € l'un et un stylo à {s} €. Combien paie-t-{p.lower()} en tout ?",
                total,
                [f"Étape 1 – prix des cahiers : {c} × {pc} = {c * pc} €",
                 f"Étape 2 – on ajoute le stylo : {c * pc} + {s} = {total} €",
                 f"{n} paie {total} €."],
                hints_base + ["Calcule d'abord le prix de tous les cahiers.", "Puis ajoute le prix du stylo."],
                unit="€",
            )
        if kind == 1:
            budget = rng.choice([20, 30, 50, 100])
            c = rng.randint(2, 4)
            price = rng.randint(3, budget // c - 1)
            return Question(
                "problemes", level,
                f"{n} a {budget} €. {p} achète {c} livres à {price} € chacun. Combien d'argent lui reste-t-il ?",
                budget - c * price,
                [f"Étape 1 – prix des livres : {c} × {price} = {c * price} €",
                 f"Étape 2 – ce qui reste : {budget} − {c * price} = {budget - c * price} €"],
                hints_base + ["Combien coûtent tous les livres ?", f"Enlève ce prix aux {budget} €."], unit="€",
            )
        groups, per = rng.randint(4, 6), rng.randint(4, 8)
        girls = rng.randint(6, groups * per - 6)
        boys = groups * per - girls
        return Question(
            "problemes", level,
            f"Dans une classe, il y a {girls} filles et {boys} garçons. La maîtresse fait des équipes de {per}. "
            f"Combien d'équipes forme-t-elle ?",
            groups,
            [f"Étape 1 – nombre d'élèves : {girls} + {boys} = {girls + boys}",
             f"Étape 2 – nombre d'équipes : {girls + boys} ÷ {per} = {groups}"],
            hints_base + ["Combien y a-t-il d'élèves en tout ?", f"Combien de groupes de {per} dans ce total ?"],
            unit="équipes",
        )

    # niveau 5 : décimaux et durées
    kind = rng.randint(0, 2)
    if kind == 0:
        unit_price = _dec(rng.choice([85, 95, 110, 120, 125, 135, 150, 175]))
        k = rng.randint(2, 4)
        paid = Decimal(5) if unit_price * k < 5 else Decimal(10)
        change = paid - unit_price * k
        return Question(
            "problemes", level,
            f"{n} achète {k} croissants à {fmt(unit_price)} € pièce et paie avec un billet de {fmt(paid)} €. "
            f"Combien lui rend-on ?",
            float(change),
            [f"Étape 1 – prix total : {k} × {fmt(unit_price)} = {fmt(unit_price * k)} €",
             f"Étape 2 – monnaie rendue : {fmt(paid)} − {fmt(unit_price * k)} = {fmt(change)} €"],
            hints_base + ["Combien coûtent tous les croissants ?", "La monnaie, c'est ce que l'on donne moins le prix."],
            unit="€", decimals=2,
        )
    if kind == 1:
        h, m = rng.randint(1, 3), rng.choice([5, 10, 15, 20, 25, 35, 40, 45, 50])
        return Question(
            "problemes", level,
            f"Le trajet en barge dure {h} h {m} min. Combien cela fait-il de minutes ?",
            h * 60 + m,
            ["1 heure = 60 minutes.", f"{h} h = {h} × 60 = {h * 60} min",
             f"{h * 60} + {m} = {h * 60 + m} minutes"],
            hints_base + ["Combien de minutes dans une heure ?"], unit="min",
        )
    km = _dec(rng.randint(12, 48), 10)
    days = rng.randint(3, 5)
    return Question(
        "problemes", level,
        f"{n} court {fmt(km)} km chaque jour pendant {days} jours. Quelle distance parcourt-{p.lower()} en tout ?",
        float(km * days),
        [f"La même distance est répétée {days} fois : {fmt(km)} × {days}",
         f"{int(km * 10)} × {days} = {int(km * 10) * days} dixièmes, soit {fmt(km * days)} km"],
        hints_base + ["Même distance chaque jour : quelle opération ?"], unit="km", decimals=1,
    )



# --------------------------------------------------------------------------- #
# Niveau 0 : CP (nombres jusqu'à 20, dizaines et unités, doubles et moitiés)
# --------------------------------------------------------------------------- #
def cp_addition(rng: random.Random) -> Question:
    kind = rng.choice(["plus", "plus", "plus10", "moins", "complement"])
    if kind == "complement":
        x = rng.randint(1, 9)
        return Question(
            "addition", 0, f"Combien faut-il ajouter à {x} pour avoir 10 ?", 10 - x,
            [f"{x} + {10 - x} = 10", f"Il faut ajouter {10 - x}."],
            ["Compte sur tes doigts à partir de " f"{x} jusqu'à 10."],
        )
    if kind == "moins":
        if rng.random() < 0.6:
            a = rng.randint(5, 10)
            b = rng.randint(2, a - 1)
        else:  # sans passer sous la dizaine : 17 − 4
            a = rng.randint(1, 8) + 11
            b = rng.randint(2, a - 10)
        expl = [f"J'enlève {b} à {a} : je recule de {b}.", f"{a} − {b} = {a - b}"]
        return Question("addition", 0, f"{a} − {b}", a - b, expl,
                        [f"Pars de {a} et recule de {b}.", "Tu peux aussi compter ce qu'il faut ajouter à " f"{b} pour arriver à {a}."])
    if kind == "plus10":  # on passe la dizaine : on complète d'abord à 10
        a = rng.randint(6, 9)
        b = rng.randint(11 - a, 9)
        fill = 10 - a
        return Question(
            "addition", 0, f"{a} + {b}", a + b,
            [f"Je complète {a} jusqu'à 10 : il faut {fill}.", f"{b} = {fill} + {b - fill}",
             f"10 + {b - fill} = {a + b}"],
            [f"Combien faut-il ajouter à {a} pour faire 10 ?", f"Il te reste ensuite {b - fill} à ajouter."],
        )
    a = rng.randint(1, 9)
    b = rng.randint(1, 9 - a) if a < 9 and rng.random() < 0.5 else rng.randint(1, 9)
    if a + b > 10:
        a, b = rng.randint(10, 15), rng.randint(1, 4)
    expl = [f"{a} + {b} = {a + b}"]
    if a == b:
        expl.append(f"C'est un double : 2 fois {a}.")
    return Question("addition", 0, f"{a} + {b}", a + b, expl,
                    [f"Pars de {max(a, b)} et avance de {min(a, b)}."])


def cp_doubles(rng: random.Random) -> Question:
    n = rng.randint(1, 10)
    if rng.random() < 0.5:
        return Question(
            "tables", 0, f"Quel est le double de {n} ?", 2 * n,
            ["Le double, c'est deux fois le même nombre.", f"{n} + {n} = {2 * n}"],
            [f"Calcule {n} + {n}."],
        )
    return Question(
        "tables", 0, f"Quelle est la moitié de {2 * n} ?", n,
        ["La moitié, c'est partager en deux parts égales.", f"{n} + {n} = {2 * n}, donc la moitié de {2 * n} est {n}."],
        [f"Quel nombre, ajouté à lui-même, donne {2 * n} ?"],
    )


def cp_dizaines(rng: random.Random) -> Question:
    tens, units = rng.randint(1, 9), rng.randint(0, 9)
    n = tens * 10 + units
    kind = rng.choice(["compose", "somme", "dizaines"])
    d = "dizaine" if tens == 1 else "dizaines"
    u = "unité" if units == 1 else "unités"
    if kind == "dizaines":
        return Question(
            "mult10", 0, f"Combien y a-t-il de dizaines dans {tens * 10} ?", tens,
            ["Une dizaine, c'est 10.", f"{tens * 10}, c'est {tens} fois 10 : {tens} {d}."],
            ["Compte de 10 en 10 : 10, 20, 30…"],
        )
    if kind == "somme" and units:
        return Question(
            "mult10", 0, f"{tens * 10} + {units}", n,
            [f"{tens * 10}, ce sont {tens} {d} ; {units}, ce sont {units} {u}.", f"{tens * 10} + {units} = {n}"],
            ["Le chiffre des dizaines ne change pas : il suffit d'écrire les unités."],
        )
    return Question(
        "mult10", 0, f"Quel nombre fait {tens} {d} et {units} {u} ?" if units else f"Quel nombre fait {tens} {d} ?", n,
        [f"{tens} {d}, c'est {tens * 10}.", f"{tens * 10} + {units} = {n}"],
        ["Écris d'abord le chiffre des dizaines, puis celui des unités."],
    )


def cp_probleme(rng: random.Random) -> Question:
    n = _name(rng)
    p = _elle_il(n).lower()
    obj = rng.choice(["billes", "images", "bonbons", "coquillages", "mangues"])
    hints = ["Relis l'histoire : y en a-t-il plus ou moins à la fin ?"]
    kind = rng.choice(["gagne", "donne", "plus"])
    if kind == "gagne":
        a, b = rng.randint(2, 12), rng.randint(2, 8)
        return Question(
            "problemes", 0, f"{n} a {a} {obj}. {p.capitalize()} en reçoit {b}. Combien en a-t-{p} maintenant ?",
            a + b, ["Recevoir fait augmenter : c'est une addition.", f"{a} + {b} = {a + b}",
                    f"{n} a maintenant {a + b} {obj}."], hints, unit=obj,
        )
    if kind == "donne":
        a = rng.randint(6, 18)
        b = rng.randint(2, min(a - 1, 9))
        return Question(
            "problemes", 0, f"{n} a {a} {obj}. {p.capitalize()} en donne {b}. Combien lui en reste-t-il ?",
            a - b, ["Donner fait diminuer : c'est une soustraction.", f"{a} − {b} = {a - b}",
                    f"Il reste {a - b} {obj} à {n}."], hints, unit=obj,
        )
    a, b = rng.randint(2, 10), rng.randint(2, 6)
    m = _name(rng)
    while m == n:
        m = _name(rng)
    q = _elle_il(m).lower()
    return Question(
        "problemes", 0, f"{n} a {a} {obj}. {m} en a {b} de plus. Combien de {obj} {m} a-t-{q} ?",
        a + b, [f"« {b} de plus », c'est {a} et encore {b}.", f"{a} + {b} = {a + b}",
                f"{m} a {a + b} {obj}."], hints, unit=obj,
    )


CP_GENERATORS: dict[str, Callable[[random.Random], Question]] = {
    "addition": cp_addition, "tables": cp_doubles, "mult10": cp_dizaines, "problemes": cp_probleme,
}

# --------------------------------------------------------------------------- #
# Catalogue
# --------------------------------------------------------------------------- #
@dataclass(frozen=True)
class Skill:
    key: str
    label: str
    description: str
    icon: str
    generator: Callable[[int, random.Random], Question] | None  # None : uniquement la banque de situations
    mental: bool  # utilisable en défi chrono / duel rapide
    min_level: int = 1  # niveaux de l'échelle GRADES que la notion sait poser
    max_level: int = 9


def _college(key: str) -> Callable[[int, random.Random], Question]:
    def gen(level: int, rng: random.Random) -> Question:
        from . import college
        return getattr(college, key)(level, rng)
    return gen


def _sciences(level: int, rng: random.Random) -> Question:
    from .sciences import sciences
    return sciences(level, rng)


def _logique(level: int, rng: random.Random) -> Question:
    from .logique import logique
    return logique(level, rng)


SKILLS: dict[str, Skill] = {
    s.key: s
    for s in [
        Skill("addition", "Calcul mental + / −", "Additions et soustractions de tête", "➕", gen_addition, True, min_level=0),
        Skill("tables", "Tables et produits", "Doubles, tables, produits de tête", "✖️", gen_tables, True, min_level=0),
        Skill("mult10", "Numération et puissances de 10", "Dizaines, × et ÷ par 10, 100…, écriture scientifique", "🔟", gen_mult10, True, min_level=0),
        Skill("posees", "Opérations posées", "Addition, soustraction, multiplication, division", "📝", gen_posees, False),
        Skill("decimaux", "Nombres décimaux", "Calculer, comparer et arrondir", "🔢", gen_decimaux, False),
        Skill("fractions", "Fractions", "Fractions d'une quantité, écritures décimales", "🍕", gen_fractions, False),
        Skill("problemes", "Résolution de problèmes", "Comprendre l'énoncé et choisir l'opération", "🧩", gen_problemes, False, min_level=0),
        Skill("mesures", "Mesures et durées", "Longueurs, masses, contenances, heures, aires", "📏", None, False),
        Skill("proportion", "Proportionnalité", "Recettes, échelles, vitesses et pourcentages", "⚖️", None, False),
        # collège (college.py) : ces notions s'ouvrent quand le joueur approche de leur niveau (open_skills)
        Skill("relatifs", "Nombres relatifs", "Calculer avec des nombres négatifs", "🌡️", _college("relatifs"), False, min_level=6),
        Skill("litteral", "Calcul littéral", "Remplacer, réduire, développer, factoriser", "🔤", _college("litteral"), False, min_level=6),
        Skill("puissances", "Puissances", "Carrés, cubes et règles de calcul", "⚡", _college("puissances"), False, min_level=7),
        Skill("equations", "Équations", "Trouver l'inconnue x", "🔍", _college("equations"), False, min_level=7),
        Skill("logique", "Énigmes et logique", "Suites, raisonnement et dénombrement", "🧠", _logique, False, min_level=4),
        Skill("sciences", "Sciences", "Vitesse, son, énergie, électricité, pression", "🔬", _sciences, False, min_level=5),
    ]
}

MENTAL_SKILLS = [k for k, s in SKILLS.items() if s.mental]

SCHOOL_SKILLS = [k for k, s in SKILLS.items() if s.min_level <= 1]  # les notions ouvertes dès l'école

CULTURE_BOUNDS = (1, 5)  # les matières de culture gardent leurs 5 niveaux


def level_bounds(skill: str) -> tuple[int, int]:
    """Niveaux possibles pour une notion de maths, ou pour une matière de culture."""
    s = SKILLS.get(skill)
    return (s.min_level, s.max_level) if s else CULTURE_BOUNDS


def open_skills(level_of: Callable[[str], int]) -> list[str]:
    """Notions proposées au joueur : celles de l'école, plus celles du collège dont il approche le niveau
    (son meilleur niveau dans une notion de l'école, plus un)."""
    reach = max(level_of(k) for k in SCHOOL_SKILLS) + 1
    return [k for k, s in SKILLS.items() if s.min_level <= reach]


def skills_at(level: int) -> list[str]:
    """Notions qui savent poser une question de ce niveau (duel « tout le programme »)."""
    return [k for k, s in SKILLS.items() if s.min_level <= level <= s.max_level]


def difficulty_levels(lo: int, hi: int) -> list[int]:
    """Les niveaux proposés dans les réglages d'une partie : un par cran de difficulté, de « très facile » à « très dur »
    (tous les niveaux si la notion en a moins de 5). Même règle que `levelOptions` côté interface."""
    if hi - lo + 1 >= 5:
        return [lo + int(c * (hi - lo) / 4 + 0.5) for c in range(5)]
    return list(range(lo, hi + 1))


def difficulty_of(lo: int, hi: int, level: int) -> int:
    """Le cran de difficulté (0 « très facile » à 4 « très dur ») d'un niveau, rapporté à l'étendue de la notion."""
    return 2 if hi == lo else int((max(lo, min(hi, level)) - lo) * 4 / (hi - lo) + 0.5)


def setting_levels(lo: int, hi: int, levels: tuple[int, ...] | list[int] | None = None) -> list[int]:
    """Les niveaux proposés dans les réglages ; pour un sous-thème, ceux où il existe, un seul par cran."""
    if not levels:
        return difficulty_levels(lo, hi)
    out: list[int] = []
    seen: set[int] = set()
    for lv in levels:
        c = difficulty_of(lo, hi, lv)
        if c not in seen:
            seen.add(c)
            out.append(lv)
    return out


def snap_level(lo: int, hi: int, level: int, levels: tuple[int, ...] | list[int] | None = None) -> int:
    """Le niveau proposé le plus proche (le plus bas en cas d'égalité)."""
    return min(setting_levels(lo, hi, levels), key=lambda lv: (abs(lv - level), lv))


def clamp_level(skill: str, level: int) -> int:
    lo, hi = level_bounds(skill)
    return max(lo, min(hi, int(level)))


def can_generate(skill: str, level: int) -> bool:
    """Un calcul « nu » existe-t-il pour cette notion à ce niveau ? (sinon : la banque de situations)"""
    from .advanced import ADVANCED, FIRST_LEVEL
    s = SKILLS.get(skill)
    if s is None:
        return False
    lv = clamp_level(skill, level)
    return s.generator is not None or (lv >= FIRST_LEVEL and skill in ADVANCED)


def generate_classic(skill: str, level: int, rng: random.Random | None = None, topic: str | None = None) -> Question | None:
    """Calcul « nu » (sans mise en situation), ou None si la notion n'existe que dans la banque à ce niveau.
    Avec `topic`, un calcul de ce sous-thème, au niveau le plus proche où il existe (voir topics.py)."""
    from . import topics
    if topic is not None and topics.is_topic(skill, topic):
        levels = topics.topic_levels(skill).get(topic)
        if levels:
            lv = min(levels, key=lambda x: (abs(x - level), x))
            rng = rng or random.Random()
            for _ in range(400):
                q = _generate(skill, lv, rng)
                if q is not None and q.topic == topic:
                    return q
    return _generate(skill, level, rng or random.Random())


def _generate(skill: str, level: int, rng: random.Random) -> Question | None:
    from .advanced import ADVANCED, FIRST_LEVEL
    from .topics import classify
    if skill not in SKILLS:
        raise ValueError(f"Compétence inconnue : {skill}")
    lv = clamp_level(skill, level)
    from .ranger import maybe as ranged
    if (q := ranged(skill, lv, rng)) is not None:  # « remettre dans l'ordre », de temps en temps
        q.topic = classify(q)
        return q
    if lv >= FIRST_LEVEL and skill in ADVANCED:
        q = ADVANCED[skill](lv, rng)
    else:
        gen = SKILLS[skill].generator
        if gen is None:
            return None
        q = CP_GENERATORS[skill](rng) if lv == 0 and skill in CP_GENERATORS else gen(lv, rng)
    if q.skill == "problemes" and not q.choices and q.schema is None:
        from .schema import from_prompt
        q.schema = from_prompt(q.prompt, float(q.answer))
    q.topic = classify(q)
    return q


def skills_catalog() -> list[dict[str, Any]]:
    from .topics import topics_catalog
    return [
        {"key": s.key, "label": s.label, "description": s.description, "icon": s.icon, "mental": s.mental,
         "minLevel": s.min_level, "maxLevel": s.max_level, "topics": topics_catalog(s.key)}
        for s in SKILLS.values()
    ]
