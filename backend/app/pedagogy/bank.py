"""Banque de situations : des maths de la vraie vie, décrites dans des fichiers TOML.

Chaque fichier de `situations/` contient des blocs `[[q]]`. Ajouter une situation ne demande
aucun code : on écrit l'énoncé, les variables, la réponse et les étapes de la correction.

    [[q]]
    id = "cuisine-crepes"                 # unique ; sert à éviter les répétitions
    skill = "proportion"                  # notion travaillée
    levels = [2, 3]                       # niveaux (1 à 5) où la situation peut sortir
    vars = { pers = "2..4", cible = [6, 8, 12], oeufs = "2..3", nom = "@prenom" }
    calc = { total = "oeufs * cible / pers" }   # valeurs calculées, dans l'ordre
    when = "cible % pers == 0"            # condition de validité (sinon on retire au sort)
    text = "{nom} fait des crêpes : il faut {oeufs} œufs pour {pers} personnes. Combien pour {cible} ?"
    answer = "total"                      # réponse saisie… ou bien :
    # choices = ["{a} €", "{b} €"] ; correct = 0   (question à choix, mélangée sauf ordered = true)
    unit = "œufs"
    hints = ["…"]
    steps = ["{oeufs} œufs pour {pers}, donc …"]
    erreurs = [{ valeur = "oeufs * cible", texte = "Tu as multiplié par {cible} : mais {oeufs} œufs, c'est pour {pers} personnes, pas pour 1." }]
    # pour une question à choix : erreurs = [{ choix = 1, texte = "…" }] (indice dans `choices`, avant mélange)

Variables :
- "a..b" ou "a..b step s" : nombre au hasard (s peut être décimal : "0.5..3 step 0.5") ;
- [x, y, z] : un élément au hasard (nombres ou textes) ;
- "@prenom" : un prénom, avec {nom_il} / {nom_Il} (« il »/« elle ») et {nom_e} (« » / « e ») ;
- { 1 = "2..5", 4 = "10..50" } : plage qui dépend du niveau (la plus proche en dessous) ;
- pick = [{ animal = "guépard", v = 110 }, …] : une ligne au hasard, dont chaque champ devient une variable ;
- "@objet", "@gens", "@lieu" : un élément du décor d'une île (voir `Decor` plus bas). Les « modèles » de
  `modeles/` s'en servent : la même structure de calcul, racontée avec les objets, les gens et les lieux de l'île.

`erreurs` : les erreurs prévisibles et ce qu'on dira à l'enfant s'il donne cette réponse. Sans elles, le diagnostic
automatique (`diagnosis.py`) reconnaît déjà les erreurs courantes : mauvaise opération, virgule, conversion…

Formats dans les textes : {x} nombre à la française, {x:n} année (2014), {x:€} prix, {x:h} heure (minutes depuis minuit →
« 14 h 05 »), {x:d} durée (minutes → « 1 h 05 min »), {x:2} deux décimales.
Expressions : + - * / // % **, comparaisons, and/or/not, a if c else b,
min, max, abs, round, arrondi(x, n), plafond, plancher, pgcd. Calculs exacts (fractions).
"""
from __future__ import annotations

import ast
import math
import operator
import random
import string
import tomllib
from collections.abc import Iterable
from dataclasses import dataclass, field
from fractions import Fraction
from pathlib import Path
from typing import Any

from .generators import MAX_LEVEL, MIN_LEVEL, NAMES, SKILLS, Question, fmt
from .schema import from_formula

SITUATIONS_DIR = Path(__file__).parent / "situations"
MODELES_DIR = Path(__file__).parent / "modeles"
METIERS_DIR = Path(__file__).parent / "metiers"
FEMININE = {"Léa", "Inès", "Nour", "Jade", "Fatima", "Zaïna", "Chloé", "Maya"}

THEMES: dict[str, tuple[str, str]] = {
    "cuisine": ("Cuisine", "🍳"),
    "courses": ("Courses et argent", "🛒"),
    "sport": ("Sport", "⚽"),
    "voyage": ("Voyages et transports", "🚆"),
    "nature": ("Animaux et nature", "🐢"),
    "espace": ("Espace et sciences", "🚀"),
    "jeux": ("Jeux et écrans", "🎮"),
    "maison": ("Maison et jardin", "🏡"),
    "temps": ("Heures, dates et histoire", "⏰"),
    "loisirs": ("Musique, cinéma et lecture", "🎬"),
    "corps": ("Corps et santé", "🫀"),
    "planete": ("Écologie", "🌍"),
    "histoire_sciences": ("Histoire et sciences", "🧭"),
    "iles": ("Les îles de l'archipel", "🏝️"),
    "metiers": ("Métiers", "🧑‍🔧"),
}
ILES = "iles"  # thème des modèles racontés avec le décor d'une île
METIERS_THEME = "metiers"  # situations avancées des métiers (5e à expert), aussi posées hors de l'aventure
ADVANCED_LEVEL = 6


class BankError(ValueError):
    pass


# --------------------------------------------------------------------------- #
# Évaluation sûre des expressions (sous-ensemble de Python, nombres exacts)
# --------------------------------------------------------------------------- #
_BIN = {
    ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul, ast.Div: operator.truediv,
    ast.FloorDiv: operator.floordiv, ast.Mod: operator.mod, ast.Pow: operator.pow,
}
_CMP = {
    ast.Eq: operator.eq, ast.NotEq: operator.ne, ast.Lt: operator.lt, ast.LtE: operator.le,
    ast.Gt: operator.gt, ast.GtE: operator.ge,
}
_FUNCS = {
    "min": min, "max": max, "abs": abs,
    "round": lambda x, n=0: Fraction(round(Fraction(x), int(n))),
    "arrondi": lambda x, n=0: Fraction(round(Fraction(x), int(n))),
    "plafond": lambda x: Fraction(math.ceil(x)),
    "plancher": lambda x: Fraction(math.floor(x)),
    "pgcd": lambda a, b: Fraction(math.gcd(int(a), int(b))),
}


def _num(value: Any) -> Any:
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return Fraction(str(value))
    return value


def evaluate(expr: str | int | float, env: dict[str, Any]) -> Any:
    if not isinstance(expr, str):
        return _num(expr)

    def ev(node: ast.AST) -> Any:
        if isinstance(node, ast.Expression):
            return ev(node.body)
        if isinstance(node, ast.Constant):
            return _num(node.value)
        if isinstance(node, ast.Name):
            if node.id not in env:
                raise BankError(f"variable inconnue : {node.id}")
            return env[node.id]
        if isinstance(node, ast.BinOp) and type(node.op) in _BIN:
            left, right = ev(node.left), ev(node.right)
            if isinstance(node.op, ast.Pow) and (not isinstance(right, Fraction) or right.denominator != 1 or abs(right) > 6):
                raise BankError("puissance non autorisée")
            return _num(_BIN[type(node.op)](left, right))  # // sur des fractions renvoie un int
        if isinstance(node, ast.UnaryOp):
            if isinstance(node.op, ast.USub):
                return -ev(node.operand)
            if isinstance(node.op, ast.Not):
                return not ev(node.operand)
        if isinstance(node, ast.BoolOp):
            values = [ev(v) for v in node.values]
            return all(values) if isinstance(node.op, ast.And) else any(values)
        if isinstance(node, ast.Compare):
            left = ev(node.left)
            for op, comp in zip(node.ops, node.comparators):
                right = ev(comp)
                if type(op) not in _CMP or not _CMP[type(op)](left, right):
                    return False
                left = right
            return True
        if isinstance(node, ast.IfExp):
            return ev(node.body) if ev(node.test) else ev(node.orelse)
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id in _FUNCS:
            return _num(_FUNCS[node.func.id](*[ev(a) for a in node.args]))
        raise BankError(f"expression non autorisée : {ast.dump(node)[:60]}")

    return ev(ast.parse(expr, mode="eval"))


# --------------------------------------------------------------------------- #
# Mise en forme des textes
# --------------------------------------------------------------------------- #
def _clock(minutes: Fraction) -> str:
    m = int(minutes) % (24 * 60)
    return f"{m // 60} h {m % 60:02d}"


def _duration(minutes: Fraction) -> str:
    m = int(minutes)
    h, mm = divmod(m, 60)
    if h == 0:
        return f"{mm} min"
    return f"{h} h" if mm == 0 else f"{h} h {mm:02d} min"


def _two_decimals(x: Fraction) -> str:
    text = fmt(Fraction(round(x * 100), 100))
    if "," not in text:
        return text + ",00"
    return text + "0" * (2 - len(text.split(",")[1]))


def _money(x: Fraction) -> str:
    return f"{fmt(x) if x.denominator == 1 else _two_decimals(x)}\u00a0€"


class _Formatter(string.Formatter):
    def format_field(self, value: Any, spec: str) -> str:
        if isinstance(value, Fraction):
            if spec == "€":
                return _money(value)
            if spec == "h":
                return _clock(value)
            if spec == "d":
                return _duration(value)
            if spec == "2":
                return _two_decimals(value)
            if spec == "n":  # nombre brut, sans espace : années (2014, et non 2 014)
                return str(int(value)) if value.denominator == 1 else fmt(value)
            return fmt(value)
        return str(value)


_FORMATTER = _Formatter()


def render(text: str, env: dict[str, Any]) -> str:
    try:
        return _FORMATTER.vformat(text, (), env)
    except (KeyError, IndexError, ValueError) as e:
        raise BankError(f"texte invalide « {text[:40]} » : {e}") from e


# --------------------------------------------------------------------------- #
# Décors des îles
# --------------------------------------------------------------------------- #
@dataclass
class Decor:
    """Le lexique d'une île, dans la table `[decor]` du fichier de son métier :

        [decor]
        lieux = ["au fournil", "à la boutique"]            # avec leur préposition
        gens = ["Maître Fernand", "Chloé:f"]               # « :f » : on dira « elle »
        objets = [{ nom = "baguette", noms = "baguettes", f = true, boite = "panier", boites = "paniers",
                    par = "6..12", prix = "1..2", masse = "200..300 step 50" }]

    Dans un modèle, `vars = { o = "@objet" }` donne {o} (« baguettes »), {o_s} (« baguette »), {o_un} / {o_Un}
    (« une »), {o_e} (« e » au féminin), {o_b} / {o_bs} (le contenant : « panier » / « paniers »), {o_bun} / {o_bUn}
    (« un »), {o_be} (« e » si le contenant est féminin),
    et trois nombres tirés dans les plages de l'objet : {o_par} (combien par contenant), {o_prix} (prix en euros
    entiers) et {o_masse} (masse d'un objet en grammes). `"@gens"` donne {p}, {p_il}, {p_Il}, {p_e} ;
    `"@lieu"` donne {l} et {l_L} (avec une majuscule). Deux `@objet` d'un même modèle sont toujours différents."""
    key: str
    lieux: list[str]
    gens: list[str]
    objets: list[dict[str, Any]]


DECOR_TOKENS = ("@objet", "@gens", "@lieu")
_OBJET_FIELDS = {"nom", "noms", "f", "boite", "boites", "boite_f", "par", "prix", "masse"}


def parse_decor(key: str, raw: dict[str, Any]) -> Decor:
    decor = Decor(key, list(raw.get("lieux", [])), list(raw.get("gens", [])), [dict(o) for o in raw.get("objets", [])])
    if len(decor.lieux) < 2 or len(decor.gens) < 2 or len(decor.objets) < 3:
        raise BankError(f"décor {key} : il faut au moins 2 lieux, 2 personnes et 3 objets")
    for o in decor.objets:
        missing = {"nom", "noms", "boite", "boites", "par", "prix", "masse"} - set(o)
        if missing or set(o) - _OBJET_FIELDS:
            raise BankError(f"décor {key}, objet {o.get('nom', '?')} : champs manquants {sorted(missing)} "
                            f"ou inconnus {sorted(set(o) - _OBJET_FIELDS)}")
    return decor


def load_decors(directory: Path = METIERS_DIR) -> dict[str, Decor]:
    decors: dict[str, Decor] = {}
    for path in sorted(directory.glob("*.toml")):
        data = tomllib.loads(path.read_text(encoding="utf-8"))
        if "decor" in data:
            decors[data["metier"]] = parse_decor(data["metier"], data["decor"])
    return decors


DECORS: dict[str, Decor] = load_decors()


def _sample_decor(token: str, decor: Decor, level: int, rng: random.Random, name: str, env: dict[str, Any]) -> None:
    if token == "@lieu":
        lieu = rng.choice([x for x in decor.lieux if x not in env.values()] or decor.lieux)
        env[name], env[f"{name}_L"] = lieu, lieu[0].upper() + lieu[1:]
        return
    if token == "@gens":
        nom, _, genre = rng.choice([g for g in decor.gens if g.split(":")[0] not in env.values()]).partition(":")
        fem = genre == "f"
        env[name], env[f"{name}_il"], env[f"{name}_Il"], env[f"{name}_e"] = (
            nom, "elle" if fem else "il", "Elle" if fem else "Il", "e" if fem else "")
        return
    o = rng.choice([o for o in decor.objets if o["noms"] not in env.values()])
    env.update({
        name: o["noms"], f"{name}_s": o["nom"], f"{name}_un": "une" if o.get("f") else "un",
        f"{name}_Un": "Une" if o.get("f") else "Un", f"{name}_e": "e" if o.get("f") else "",
        f"{name}_b": o["boite"], f"{name}_bs": o["boites"], f"{name}_bun": "une" if o.get("boite_f") else "un",
        f"{name}_bUn": "Une" if o.get("boite_f") else "Un", f"{name}_be": "e" if o.get("boite_f") else "",
    })
    for k in ("par", "prix", "masse"):
        _sample_spec(o[k], level, rng, f"{name}_{k}", env)


# --------------------------------------------------------------------------- #
# Situations
# --------------------------------------------------------------------------- #
@dataclass
class Situation:
    id: str
    skill: str
    levels: list[int]
    theme: str
    text: str
    vars: dict[str, Any] = field(default_factory=dict)
    calc: dict[str, str] = field(default_factory=dict)
    pick: list[dict[str, Any]] = field(default_factory=list)
    when: str | None = None
    answer: str | None = None
    choices: list[str] | None = None
    correct: str | int | None = None
    ordered: bool = False
    unit: str | None = None
    decimals: int = 0
    hints: list[str] = field(default_factory=list)
    steps: list[str] = field(default_factory=list)
    erreurs: list[dict[str, Any]] = field(default_factory=list)
    schema: bool = True  # false : pas de schéma en barres (s'il serait trompeur)
    temps: int | None = None  # temps pour répondre à plusieurs, en secondes, si l'estimation ne convient pas
    mayotte: bool = False  # un calcul sur Mayotte : il sort aussi dans le thème « Sciences et découvertes »

    @property
    def uses_decor(self) -> bool:
        return any(isinstance(v, str) and v in DECOR_TOKENS for v in self.vars.values())


def _sample_spec(spec: Any, level: int, rng: random.Random, name: str, env: dict[str, Any]) -> None:
    if isinstance(spec, dict):  # plage selon le niveau
        keys = sorted(int(k) for k in spec)
        chosen = max([k for k in keys if k <= level], default=keys[0])
        _sample_spec(spec[str(chosen)] if str(chosen) in spec else spec[chosen], level, rng, name, env)
        return
    if isinstance(spec, list):
        env[name] = _num(rng.choice(spec))
        return
    if isinstance(spec, str) and spec == "@prenom":
        prenom = rng.choice([n for n in NAMES if n not in env.values()])
        fem = prenom in FEMININE
        env[name] = prenom
        env[f"{name}_il"] = "elle" if fem else "il"
        env[f"{name}_Il"] = "Elle" if fem else "Il"
        env[f"{name}_e"] = "e" if fem else ""
        return
    if isinstance(spec, str) and ".." in spec:
        rng_part, _, step_part = spec.partition(" step ")
        lo, hi = (Fraction(x.strip()) for x in rng_part.split(".."))
        step = Fraction(step_part.strip()) if step_part else Fraction(1)
        count = int((hi - lo) / step)
        env[name] = lo + step * rng.randint(0, count)
        return
    env[name] = _num(spec)


def instantiate(sit: Situation, level: int, rng: random.Random, max_tries: int = 300,
                decor: Decor | str | None = None) -> Question:
    """Une question tirée de la situation. `decor` : l'île où se passe un modèle (sinon, une île au hasard)."""
    if isinstance(decor, str):
        decor = DECORS.get(decor)
    if sit.uses_decor and decor is None:
        decor = DECORS[rng.choice(sorted(DECORS))]
    for _ in range(max_tries):
        env: dict[str, Any] = {"niveau": Fraction(level)}
        try:
            if sit.pick:
                for k, v in rng.choice(sit.pick).items():
                    env[k] = _num(v)
            for name, spec in sit.vars.items():
                if isinstance(spec, str) and spec in DECOR_TOKENS:
                    assert decor is not None
                    _sample_decor(spec, decor, level, rng, name, env)
                else:
                    _sample_spec(spec, level, rng, name, env)
            for name, expr in sit.calc.items():
                env[name] = evaluate(expr, env)
            if sit.when and not evaluate(sit.when, env):
                continue
            prompt = render(sit.text, env)
            steps = [render(s, env) for s in sit.steps]
            hints = [render(h, env) for h in sit.hints]
        except ZeroDivisionError:
            continue

        if sit.choices:
            labels = [render(c, env) for c in sit.choices]
            correct = int(evaluate(sit.correct if sit.correct is not None else 0, env))
            if len(set(labels)) != len(labels):
                continue
            order = list(range(len(labels)))
            if not sit.ordered:
                rng.shuffle(order)
            choices = [labels[i] for i in order]
            answer: Fraction | int = order.index(correct)
        else:
            value = evaluate(sit.answer, env)
            if not isinstance(value, Fraction) or value < 0 or (value * 10 ** sit.decimals).denominator != 1:
                continue
            answer, choices = value, None

        traps: list[list[Any]] = []
        try:
            for err in sit.erreurs:
                text = render(err["texte"], env)
                if "choix" in err:
                    traps.append([float(order.index(int(err["choix"]))), text])
                else:
                    wrong = evaluate(err["valeur"], env)
                    if wrong != answer:
                        traps.append([float(wrong), text])
        except ZeroDivisionError:
            pass

        return Question(
            skill=sit.skill, level=level, prompt=prompt, answer=float(answer), explanation=steps,
            hints=hints, unit=render(sit.unit, env) if sit.unit else None, decimals=sit.decimals,
            choices=choices, theme=sit.theme, template=sit.id, traps=traps, decor=decor.key if decor and sit.uses_decor else None,
            schema=from_formula(sit.answer, sit.calc, env, float(answer), prompt) if sit.schema and sit.answer else None,
            time_s=sit.temps,
        )
    raise BankError(f"Situation {sit.id} : aucune valeur valide trouvée au niveau {level}")


# --------------------------------------------------------------------------- #
# Chargement
# --------------------------------------------------------------------------- #
def parse_situations(entries: list[dict[str, Any]], default_theme: str, source: str,
                     themes: Iterable[str], seen: set[str] | None = None) -> list[Situation]:
    """Valide des blocs `[[q]]`. Sert à la banque « vraie vie » et aux fichiers des métiers."""
    seen = set() if seen is None else seen
    themes = set(themes)
    situations: list[Situation] = []
    for raw in entries:
        raw = dict(raw)
        raw.setdefault("theme", default_theme)
        try:
            sit = Situation(**raw)
        except TypeError as e:
            raise BankError(f"{raw.get('id', '?')} ({source}) : {e}") from None
        if sit.id in seen:
            raise BankError(f"identifiant en double : {sit.id} ({source})")
        bad = [v for v in sit.vars.values() if isinstance(v, str) and v.startswith("@") and v not in (*DECOR_TOKENS, "@prenom")]
        if bad:
            raise BankError(f"{sit.id} : variable spéciale inconnue {bad[0]}")
        if sit.skill not in SKILLS:
            raise BankError(f"{sit.id} : notion inconnue {sit.skill}")
        if sit.theme not in themes:
            raise BankError(f"{sit.id} : thème inconnu {sit.theme}")
        if (sit.answer is None) == (sit.choices is None):
            raise BankError(f"{sit.id} : il faut soit `answer`, soit `choices`")
        if not sit.levels or not all(MIN_LEVEL <= lv <= MAX_LEVEL for lv in sit.levels):
            raise BankError(f"{sit.id} : niveaux invalides")
        for err in sit.erreurs:
            if not isinstance(err, dict) or "texte" not in err or (("valeur" in err) == ("choix" in err)):
                raise BankError(f"{sit.id} : une erreur prévue a besoin de `texte` et de `valeur` (ou `choix` pour un QCM)")
            if "choix" in err and (sit.choices is None or not 0 <= int(err["choix"]) < len(sit.choices)):
                raise BankError(f"{sit.id} : `choix` d'une erreur prévue hors des choix")
        seen.add(sit.id)
        situations.append(sit)
    return situations


def is_advanced(raw: dict[str, Any]) -> bool:
    """Un bloc [[q]] d'un métier qui ne sort qu'à partir de la 5e."""
    levels = raw.get("levels") or [0]
    return all(isinstance(lv, int) for lv in levels) and min(levels) >= ADVANCED_LEVEL


def load_bank(directory: Path = SITUATIONS_DIR, modeles: Path | None = MODELES_DIR,
              metiers: Path | None = METIERS_DIR) -> list[Situation]:
    """Les situations « vraie vie », les modèles racontés avec le décor des îles (thème `iles`), puis les situations
    avancées des métiers (thème `metiers`) : elles se comprennent seules, et servent aussi hors de l'aventure."""
    situations: list[Situation] = []
    seen: set[str] = set()
    for path in sorted(directory.glob("*.toml")):
        data = tomllib.loads(path.read_text(encoding="utf-8"))
        situations += parse_situations(data.get("q", []), data.get("theme", path.stem), path.name, THEMES, seen)
    for path in sorted(modeles.glob("*.toml")) if modeles else []:
        data = tomllib.loads(path.read_text(encoding="utf-8"))
        found = parse_situations(data.get("q", []), ILES, path.name, [ILES], seen)
        for sit in found:
            if not sit.uses_decor:
                raise BankError(f"{sit.id} ({path.name}) : un modèle doit utiliser le décor (@objet, @gens ou @lieu)")
        situations += found
    for path in sorted(metiers.glob("*.toml")) if metiers else []:
        data = tomllib.loads(path.read_text(encoding="utf-8"))
        found = parse_situations([q for q in data.get("q", []) if is_advanced(q)], METIERS_THEME, path.name,
                                 [METIERS_THEME], seen)
        for sit in found:
            if sit.uses_decor:
                raise BankError(f"{sit.id} ({path.name}) : une situation avancée doit se comprendre sans le décor de l'île")
            ADVANCED_BY_METIER.setdefault(str(data.get("metier", path.stem)), []).append(sit)
        situations += found
    return situations


ADVANCED_BY_METIER: dict[str, list[Situation]] = {}
BANK: list[Situation] = load_bank()
MODELES: list[Situation] = [s for s in BANK if s.theme == ILES]


def situations_for(skill: str | None, level: int, theme: str | None = None) -> list[Situation]:
    return [
        s for s in BANK
        if (skill is None or s.skill == skill) and level in s.levels and (theme is None or s.theme == theme)
    ]


def themes_catalog() -> list[dict[str, Any]]:
    counts: dict[str, int] = {}
    for s in BANK:
        counts[s.theme] = counts.get(s.theme, 0) + 1
    return [{"key": k, "label": label, "icon": icon, "count": counts.get(k, 0)}
            for k, (label, icon) in THEMES.items() if counts.get(k)]
