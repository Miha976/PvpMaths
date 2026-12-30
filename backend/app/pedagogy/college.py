"""Notions du collège : nombres relatifs, puissances, équations, calcul littéral.

Elles s'ouvrent à partir de la 5e (niveau 6) ou de la 4e (niveau 7) et vont jusqu'à l'expert (9).
Les réponses peuvent être négatives : le pavé affiche alors une touche « ± » (voir Keypad.extraKey).
"""
from __future__ import annotations

import random

from .generators import Question

_SUP = str.maketrans("0123456789-", "⁰¹²³⁴⁵⁶⁷⁸⁹⁻")


def sup(n: int) -> str:
    return str(n).translate(_SUP)


def r(n: int) -> str:
    """Un relatif écrit à la française : −7 (signe moins typographique), entre parenthèses s'il est négatif."""
    return f"(−{-n})" if n < 0 else str(n)


def s(n: int) -> str:
    """Un relatif seul, sans parenthèses."""
    return f"−{-n}" if n < 0 else str(n)


def _nz(rng: random.Random, lo: int, hi: int) -> int:
    """Un entier non nul entre −hi et hi, de valeur absolue au moins lo."""
    return rng.choice([-1, 1]) * rng.randint(lo, hi)


# --------------------------------------------------------------------------- #
# Nombres relatifs
# --------------------------------------------------------------------------- #
def relatifs(level: int, rng: random.Random) -> Question:
    if level == 6:
        a, b = _nz(rng, 2, 15), _nz(rng, 2, 15)
        while a > 0 and b > 0:
            a = _nz(rng, 2, 15)
        res = a + b
        if (a < 0) == (b < 0):
            expl = ["Même signe : on additionne les distances à zéro et on garde le signe.", f"{r(a)} + {r(b)} = {s(res)}"]
        else:
            expl = ["Signes contraires : on fait la différence des distances à zéro,",
                    "et on garde le signe de celui qui est le plus loin de zéro.", f"{r(a)} + {r(b)} = {s(res)}"]
        return Question("relatifs", level, f"{r(a)} + {r(b)}", res, expl,
                        ["Imagine un thermomètre : tu montes ou tu descends ?"])
    if level == 7:
        a, b = _nz(rng, 2, 15), _nz(rng, 2, 15)
        res = a - b
        return Question("relatifs", level, f"{r(a)} − {r(b)}", res,
                        [f"Soustraire {r(b)}, c'est ajouter son opposé {r(-b)}.", f"{r(a)} + {r(-b)} = {s(res)}"],
                        ["Soustraire un nombre, c'est ajouter son opposé."])
    if level == 8:
        a, b = _nz(rng, 2, 12), _nz(rng, 2, 12)
        if rng.random() < 0.5:
            res = a * b
            return Question("relatifs", level, f"{r(a)} × {r(b)}", res,
                            ["Règle des signes : deux signes identiques donnent +, deux signes différents donnent −.",
                             f"{abs(a)} × {abs(b)} = {abs(res)}, donc {r(a)} × {r(b)} = {s(res)}"],
                            ["Compte les signes moins."])
        prod = a * b
        return Question("relatifs", level, f"{r(prod)} ÷ {r(a)}", b,
                        ["Même règle des signes que pour la multiplication.",
                         f"{abs(prod)} ÷ {abs(a)} = {abs(b)}, donc {r(prod)} ÷ {r(a)} = {s(b)}"],
                        ["Compte les signes moins."])
    a, b, c, d = _nz(rng, 2, 9), _nz(rng, 2, 6), _nz(rng, 2, 6), _nz(rng, 2, 9)
    res = a + b * c - d
    return Question("relatifs", level, f"{s(a)} + {r(b)} × {r(c)} − {r(d)}", res,
                    ["La multiplication passe en premier.", f"{r(b)} × {r(c)} = {s(b * c)}",
                     f"{s(a)} + {r(b * c)} = {s(a + b * c)}", f"{s(a + b * c)} − {r(d)} = {s(res)}"],
                    ["Commence par la multiplication, puis calcule de gauche à droite."])


# --------------------------------------------------------------------------- #
# Puissances
# --------------------------------------------------------------------------- #
def puissances(level: int, rng: random.Random) -> Question:
    if level == 7:
        base, e = rng.choice([(2, rng.randint(3, 8)), (3, rng.randint(2, 5)), (5, rng.randint(2, 4)),
                              (rng.randint(4, 12), 2), (-2, rng.randint(2, 5)), (-3, rng.randint(2, 4))])
        res = base ** e
        shown = f"({s(base)}){sup(e)}" if base < 0 else f"{base}{sup(e)}"
        factors = " × ".join([r(base)] * e)
        expl = [f"{shown} = {factors} = {s(res)}"]
        if base < 0:
            expl.append("Un nombre négatif à une puissance paire donne un résultat positif, impaire un résultat négatif.")
        return Question("puissances", level, shown, res, expl, [f"Multiplie {r(base)} par lui-même {e} fois."])
    if level == 8:
        base, m, n = rng.choice([2, 3, 5, 7, 10]), rng.randint(2, 9), rng.randint(2, 9)
        if rng.random() < 0.5:
            return Question("puissances", level, f"{base}{sup(m)} × {base}{sup(n)} = {base}ⁿ. Combien vaut n ?", m + n,
                            ["Quand on multiplie deux puissances du même nombre, on additionne les exposants.",
                             f"{base}{sup(m)} × {base}{sup(n)} = {base}{sup(m + n)}"],
                            ["Combien de fois en tout multiplie-t-on le nombre par lui-même ?"])
        big, small = max(m, n) + 2, min(m, n)
        return Question("puissances", level, f"{base}{sup(big)} ÷ {base}{sup(small)} = {base}ⁿ. Combien vaut n ?", big - small,
                        ["Quand on divise deux puissances du même nombre, on soustrait les exposants.",
                         f"{base}{sup(big)} ÷ {base}{sup(small)} = {base}{sup(big - small)}"],
                        ["Simplifie les facteurs communs en haut et en bas."])
    kind = rng.choice(["power", "zero", "pythagore"])
    if kind == "power":
        base, m, n = rng.choice([2, 3, 5, 10]), rng.randint(2, 6), rng.randint(2, 5)
        return Question("puissances", level, f"({base}{sup(m)}){sup(n)} = {base}ⁿ. Combien vaut n ?", m * n,
                        ["Une puissance de puissance : on multiplie les exposants.",
                         f"({base}{sup(m)}){sup(n)} = {base}{sup(m * n)}"],
                        [f"C'est {base}{sup(m)} multiplié {n} fois par lui-même."])
    if kind == "zero":
        base, k = rng.randint(2, 99), rng.randint(2, 9)
        return Question("puissances", level, f"{k} × {base}⁰ + {base}¹", k + base,
                        ["Tout nombre non nul à la puissance 0 vaut 1, et à la puissance 1, il vaut lui-même.",
                         f"{k} × 1 + {base} = {k + base}"],
                        [f"Que vaut {base}⁰ ?"])
    a, b, c = rng.choice([(3, 4, 5), (6, 8, 10), (5, 12, 13), (8, 15, 17), (9, 12, 15), (7, 24, 25), (20, 21, 29)])
    return Question("puissances", level, f"{a}² + {b}² = ?²  Quel nombre faut-il mettre au carré ?", c,
                    [f"{a}² + {b}² = {a * a} + {b * b} = {c * c}", f"{c * c} = {c}², donc le nombre est {c}."],
                    ["Calcule la somme, puis cherche le nombre dont le carré donne ce résultat."])


# --------------------------------------------------------------------------- #
# Équations
# --------------------------------------------------------------------------- #
def _lin(a: int, b: int) -> str:
    """a·x + b écrit proprement : 3x − 4, −x + 2, 5x."""
    if a == 1:
        head = "x"
    elif a == -1:
        head = "−x"
    else:
        head = f"{s(a)}x"
    if b == 0:
        return head
    return f"{head} {'+' if b > 0 else '−'} {abs(b)}"


def equations(level: int, rng: random.Random) -> Question:
    if level == 7:
        x = rng.randint(2, 30)
        if rng.random() < 0.5:
            a = rng.randint(3, 40)
            return Question("equations", level, f"Résous : x + {a} = {x + a}", x,
                            [f"On enlève {a} des deux côtés : x = {x + a} − {a}", f"x = {x}"],
                            [f"Quel nombre, ajouté à {a}, donne {x + a} ?"])
        a = rng.randint(2, 12)
        return Question("equations", level, f"Résous : {a}x = {a * x}", x,
                        [f"On divise les deux côtés par {a} : x = {a * x} ÷ {a}", f"x = {x}"],
                        [f"{a}x veut dire {a} × x."])
    if level == 8:
        x, a, b = _nz(rng, 1, 12), rng.choice([2, 3, 4, 5, 6, 7, -2, -3, -4]), _nz(rng, 1, 20)
        c = a * x + b
        return Question("equations", level, f"Résous : {_lin(a, b)} = {s(c)}", x,
                        [f"On enlève {s(b)} des deux côtés : {s(a)}x = {s(c)} − {r(b)} = {s(c - b)}",
                         f"On divise par {s(a)} : x = {s(c - b)} ÷ {r(a)} = {s(x)}",
                         f"Vérification : {s(a)} × {r(x)} + {r(b)} = {s(c)}"],
                        ["Isole d'abord le terme en x, puis divise."])
    x = _nz(rng, 1, 10)
    a, cc = rng.randint(2, 9), rng.randint(1, 8)
    while cc == a:
        cc = rng.randint(1, 8)
    b = _nz(rng, 1, 15)
    d = a * x + b - cc * x
    return Question("equations", level, f"Résous : {_lin(a, b)} = {_lin(cc, d)}", x,
                    [f"On regroupe les x à gauche : {s(a)}x − {s(cc)}x = {s(a - cc)}x",
                     f"et les nombres à droite : {s(d)} − {r(b)} = {s(d - b)}",
                     f"{s(a - cc)}x = {s(d - b)}, donc x = {s(x)}"],
                    ["Mets tous les x du même côté et les nombres de l'autre."])


# --------------------------------------------------------------------------- #
# Calcul littéral
# --------------------------------------------------------------------------- #
def litteral(level: int, rng: random.Random) -> Question:
    if level == 6:
        a, b, x = rng.randint(2, 9), rng.randint(1, 20), rng.randint(2, 12)
        return Question("litteral", level, f"Calcule {a}x + {b} pour x = {x}", a * x + b,
                        [f"On remplace x par {x} : {a} × {x} + {b}", f"= {a * x} + {b} = {a * x + b}"],
                        [f"{a}x veut dire {a} × x."])
    if level == 7:
        if rng.random() < 0.5:
            a, b, c = rng.randint(2, 9), rng.randint(2, 9), rng.randint(1, 9)
            res = a + b - c
            return Question("litteral", level, f"Réduis : {a}x + {b}x − {c}x = ?x", res,
                            [f"On additionne les coefficients : {a} + {b} − {c} = {s(res)}", f"{a}x + {b}x − {c}x = {_lin(res, 0)}"],
                            ["Compte les x : comme des pommes."])
        k, b = rng.randint(2, 9), rng.randint(2, 12)
        return Question("litteral", level, f"Développe : {k}(x + {b}) = {k}x + ?", k * b,
                        [f"On multiplie {k} par chaque terme : {k} × x + {k} × {b}", f"= {k}x + {k * b}"],
                        [f"N'oublie pas de multiplier {b} par {k}."])
    if level == 8:
        a, b = _nz(rng, 1, 9), _nz(rng, 1, 9)
        return Question("litteral", level, f"Développe : (x {'+' if a > 0 else '−'} {abs(a)})(x {'+' if b > 0 else '−'} {abs(b)}) "
                        f"= x² + ?x {'+' if a * b > 0 else '−'} {abs(a * b)}", a + b,
                        [f"x × x = x² ; x × {r(b)} + {r(a)} × x = {_lin(a + b, 0) if a + b else '0'} ; {r(a)} × {r(b)} = {s(a * b)}",
                         f"Le coefficient de x est {s(a)} + {r(b)} = {s(a + b)}"],
                        ["Multiplie chaque terme de la première parenthèse par chaque terme de la seconde."])
    if rng.random() < 0.5:
        a = rng.randint(2, 15)
        return Question("litteral", level, f"(x + {a})² = x² + ?x + {a * a}", 2 * a,
                        ["(a + b)² = a² + 2ab + b²", f"2 × x × {a} = {2 * a}x"],
                        ["Pense à l'identité remarquable (a + b)²."])
    a = rng.randint(2, 15)
    return Question("litteral", level, f"Factorise : x² − {a * a} = (x − ?)(x + ?)  Quel nombre ?", a,
                    ["a² − b² = (a − b)(a + b)", f"{a * a} = {a}², donc x² − {a * a} = (x − {a})(x + {a})"],
                    [f"Quel nombre au carré donne {a * a} ?"])
