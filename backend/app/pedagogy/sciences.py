"""Sciences : calculs de phénomènes physiques, de la 6e (niveau 5) à l'expert (9).

Une formule par question, avec des valeurs réalistes et une réponse exacte (Fraction). Les valeurs de référence
sont arrondies comme au collège : son 340 m/s, lumière 300 000 km/s, g = 10 N/kg (9,8 au niveau expert).
"""
from __future__ import annotations

import random
from fractions import Fraction
from typing import Callable

from .generators import NAMES, Question, fmt


def _dec(f: Fraction) -> int:
    """Nombre de décimales d'une fraction décimale (0 si entière)."""
    n = 0
    while f.denominator != 1 and n < 6:
        f *= 10
        n += 1
    return n


def _q(level: int, prompt: str, answer: Fraction, steps: list[str], hints: list[str], unit: str) -> Question:
    return Question("sciences", level, prompt, float(answer), steps, hints, unit=unit, decimals=_dec(answer))


# --------------------------------------------------------------------------- #
# 6e : vitesse, distance, durée ; le son
# --------------------------------------------------------------------------- #
def orage(level: int, rng: random.Random) -> Question:
    s = rng.randint(2, 12)
    d = 340 * s
    return _q(level, f"Tu vois l'éclair, puis tu entends le tonnerre {s} secondes plus tard. Le son parcourt 340 m par "
              "seconde. À quelle distance est l'orage, en mètres ?", Fraction(d),
              ["La lumière arrive presque tout de suite ; le son met du temps.", f"Distance = vitesse × durée = 340 × {s} = {fmt(d)} m"],
              ["Le son parcourt 340 m chaque seconde."], "m")


def trajet(level: int, rng: random.Random) -> Question:
    v, t = rng.choice([4, 5, 15, 20, 30, 50, 80, 90]), rng.choice([2, 3, 4, 5])
    who = {4: "Un marcheur", 5: "Un marcheur", 15: "Un cycliste", 20: "Un cycliste"}.get(v, "Une voiture")
    return _q(level, f"{who} avance à {v} km/h pendant {t} heures. Quelle distance est parcourue ?", Fraction(v * t),
              [f"Distance = vitesse × durée = {v} × {t} = {v * t} km"], [f"{v} km chaque heure."], "km")


# --------------------------------------------------------------------------- #
# 5e : masse volumique, énergie électrique
# --------------------------------------------------------------------------- #
def masse_volumique(level: int, rng: random.Random) -> Question:
    name, of, rho = rng.choice([("de l'huile", "d'huile", Fraction(92, 100)), ("de l'eau de mer", "d'eau de mer", Fraction(103, 100)),
                                ("du lait", "de lait", Fraction(103, 100)), ("de l'alcool", "d'alcool", Fraction(79, 100)),
                                ("du miel", "de miel", Fraction(14, 10))])
    v = rng.choice([2, 3, 5, 10, 20])
    m = rho * v
    return _q(level, f"La masse volumique {name} est de {fmt(rho)} kg par litre. Quelle est la masse de {v} L {of} ?", m,
              ["Masse = masse volumique × volume.", f"{fmt(rho)} × {v} = {fmt(m)} kg"],
              ["1 L pèse " f"{fmt(rho)} kg."], "kg")


def energie_electrique(level: int, rng: random.Random) -> Question:
    obj, w = rng.choice([("un radiateur", 2000), ("un four", 2500), ("une télévision", 100), ("un ordinateur", 200),
                         ("une ampoule LED", 10), ("un climatiseur", 1500)])
    h = rng.choice([2, 3, 4, 5, 6, 8, 10])
    e = Fraction(w * h, 1000)
    return _q(level, f"{obj.capitalize()} de {fmt(w)} W fonctionne pendant {h} heures. Quelle énergie consomme-t-il, en kWh ?", e,
              ["Énergie = puissance × durée.", f"{fmt(w)} W = {fmt(Fraction(w, 1000))} kW", f"{fmt(Fraction(w, 1000))} × {h} = {fmt(e)} kWh"],
              ["Convertis d'abord les watts en kilowatts (÷ 1 000)."], "kWh")


# --------------------------------------------------------------------------- #
# 4e : poids, loi d'Ohm, puissance électrique
# --------------------------------------------------------------------------- #
def poids(level: int, rng: random.Random) -> Question:
    m = rng.choice([2, 5, 12, 25, 40, 60, 75])
    return _q(level, f"Sur Terre, g = 10 N/kg. Quel est le poids d'un objet de {m} kg, en newtons ?", Fraction(10 * m),
              ["Poids = masse × g.", f"{m} × 10 = {10 * m} N"], ["Le poids se mesure en newtons (N), la masse en kg."], "N")


def ohm(level: int, rng: random.Random) -> Question:
    r, i = rng.choice([10, 20, 47, 50, 100, 220]), rng.choice([Fraction(1, 10), Fraction(2, 10), Fraction(1, 2), Fraction(1), Fraction(2)])
    u = r * i
    if rng.random() < 0.5:
        return _q(level, f"Une résistance de {r} Ω est traversée par un courant de {fmt(i)} A. Quelle est la tension à ses bornes ?", u,
                  ["Loi d'Ohm : U = R × I.", f"{r} × {fmt(i)} = {fmt(u)} V"], ["Multiplie la résistance par l'intensité."], "V")
    return _q(level, f"Une tension de {fmt(u)} V est appliquée à une résistance de {r} Ω. Quelle est l'intensité du courant ?", i,
              ["Loi d'Ohm : U = R × I, donc I = U ÷ R.", f"{fmt(u)} ÷ {r} = {fmt(i)} A"], ["Divise la tension par la résistance."], "A")


def puissance_electrique(level: int, rng: random.Random) -> Question:
    u, i = rng.choice([(230, 2), (230, 5), (230, 10), (12, 3), (12, 5), (5, 2)])
    return _q(level, f"Un appareil branché sur {u} V consomme un courant de {i} A. Quelle est sa puissance ?", Fraction(u * i),
              ["Puissance = tension × intensité : P = U × I.", f"{u} × {i} = {fmt(u * i)} W"], ["P = U × I"], "W")


# --------------------------------------------------------------------------- #
# 3e : énergie cinétique, énergie de position, distance de freinage
# --------------------------------------------------------------------------- #
def cinetique(level: int, rng: random.Random) -> Question:
    m, v = rng.choice([2, 10, 60, 80, 1000, 1200]), rng.choice([2, 4, 5, 10, 20, 30])
    e = Fraction(m * v * v, 2)
    return _q(level, f"Un objet de {fmt(m)} kg roule à {v} m/s. Quelle est son énergie cinétique, en joules ? (Ec = ½ × m × v²)", e,
              [f"v² = {v}² = {v * v}", f"½ × {fmt(m)} × {v * v} = {fmt(e)} J"], ["Calcule d'abord v²."], "J")


def position(level: int, rng: random.Random) -> Question:
    m, h = rng.choice([1, 2, 5, 10, 50, 70]), rng.choice([2, 3, 5, 10, 20, 50])
    e = 10 * m * h
    return _q(level, f"On monte une masse de {m} kg à {h} m de haut (g = 10 N/kg). Quelle énergie de position gagne-t-elle ? "
              "(Ep = m × g × h)", Fraction(e), [f"{m} × 10 × {h} = {fmt(e)} J"], ["Multiplie les trois nombres."], "J")


def freinage(level: int, rng: random.Random) -> Question:
    v1, d1, k = rng.choice([30, 40, 50]), rng.choice([8, 10, 12, 15]), rng.choice([2, 3])
    d2 = d1 * k * k
    return _q(level, f"À {v1} km/h, une voiture freine sur {d1} m. La distance de freinage est proportionnelle au carré de la "
              f"vitesse. Sur combien de mètres freine-t-elle à {v1 * k} km/h ?", Fraction(d2),
              [f"La vitesse est multipliée par {k} : la distance est multipliée par {k}² = {k * k}.", f"{d1} × {k * k} = {d2} m"],
              ["Vitesse × 2 ne donne pas distance × 2."], "m")


# --------------------------------------------------------------------------- #
# Expert : pression, chute libre, ondes, rendement
# --------------------------------------------------------------------------- #
def pression(level: int, rng: random.Random) -> Question:
    f, s = rng.choice([600, 700, 800, 1000, 1200]), rng.choice([Fraction(2, 100), Fraction(4, 100), Fraction(5, 100), Fraction(1, 10)])
    p = Fraction(f) / s
    return _q(level, f"Une force de {fmt(f)} N s'exerce sur une surface de {fmt(s)} m². Quelle est la pression, en pascals ?", p,
              ["Pression = force ÷ surface.", f"{fmt(f)} ÷ {fmt(s)} = {fmt(p)} Pa"], ["P = F ÷ S"], "Pa")


def chute(level: int, rng: random.Random) -> Question:
    t = rng.choice([1, 2, 3, 4])
    h = Fraction(98, 10) * t * t / 2
    return _q(level, f"On lâche une pierre du haut d'une falaise. Elle touche l'eau au bout de {t} s. Sans frottement, quelle est la "
              "hauteur ? (h = ½ × g × t², avec g = 9,8 m/s²)", h,
              [f"t² = {t * t}", f"½ × 9,8 × {t * t} = {fmt(h)} m"], ["Calcule t², puis multiplie par 4,9."], "m")


def onde(level: int, rng: random.Random) -> Question:
    v, f = 340, rng.choice([170, 340, 680, 85, 1700])
    lam = Fraction(v, f)
    return _q(level, f"Un son de fréquence {fmt(f)} Hz se propage à 340 m/s. Quelle est sa longueur d'onde, en mètres ? (λ = v ÷ f)", lam,
              [f"340 ÷ {fmt(f)} = {fmt(lam)} m"], ["Divise la vitesse par la fréquence."], "m")


def rendement(level: int, rng: random.Random) -> Question:
    e_in, pct = rng.choice([200, 500, 1000, 2000]), rng.choice([20, 25, 35, 40, 85, 90])
    out = Fraction(e_in * pct, 100)
    machine = "Un panneau solaire" if pct <= 25 else "Un moteur électrique" if pct >= 85 else "Un moteur thermique"
    return _q(level, f"{machine} a un rendement de {pct} %. Il reçoit {fmt(e_in)} J. Combien de joules d'énergie utile fournit-il ?", out,
              ["Énergie utile = rendement × énergie reçue.", f"{pct} % de {fmt(e_in)} = {fmt(out)} J"], ["Calcule {pct} % de l'énergie reçue.".format(pct=pct)], "J")


def cout_electricite(level: int, rng: random.Random) -> Question:
    w, h, days, prix = rng.choice([1000, 1500, 2000]), rng.choice([2, 3, 4]), rng.choice([30, 31]), Fraction(20, 100)
    kwh = Fraction(w * h * days, 1000)
    cost = kwh * prix
    name = rng.choice(NAMES)
    return _q(level, f"{name} fait fonctionner un chauffage de {fmt(w)} W, {h} h par jour pendant {days} jours. Le kWh coûte 0,20 €. "
              "Combien cela coûte-t-il ?", cost,
              [f"Énergie : {fmt(Fraction(w, 1000))} kW × {h} h × {days} = {fmt(kwh)} kWh", f"Coût : {fmt(kwh)} × 0,20 = {fmt(cost)} €"],
              ["Calcule d'abord l'énergie en kWh."], "€")


BY_LEVEL: dict[int, list[Callable[[int, random.Random], Question]]] = {
    5: [orage, trajet],
    6: [masse_volumique, energie_electrique, orage],
    7: [poids, ohm, puissance_electrique],
    8: [cinetique, freinage],
    9: [pression, chute, position, onde, rendement, cout_electricite],
}


TOPIC = {orage: "son", onde: "son", trajet: "mouvement", freinage: "mouvement", chute: "mouvement",
         masse_volumique: "matiere", poids: "matiere", pression: "matiere",
         energie_electrique: "electricite", ohm: "electricite", puissance_electrique: "electricite",
         cout_electricite: "electricite", cinetique: "energie", position: "energie", rendement: "energie"}


def sciences(level: int, rng: random.Random) -> Question:
    gen = rng.choice(BY_LEVEL[max(5, min(9, level))])
    q = gen(level, rng)
    q.topic = TOPIC[gen]
    return q
