"""Le carnet de bord : après une longue traversée d'une île à l'autre, trois questions sur ce voyage-là.

La distance vient de la vraie carte (100 px de la carte = 1 cm), puis :
1. l'échelle : la distance réelle en km (proportionnalité), toujours ;
2. la traversée, au hasard : la durée à vitesse constante (division), l'heure d'arrivée (durée puis horaire,
   à choisir parmi quatre), ou l'essence du hors-bord (proportionnalité) ;
3. l'équipage et le bateau, au hasard : l'eau douce, les biscuits, ou le prix du plein (décimaux).
"""
from __future__ import annotations

import math
import random
from decimal import Decimal

from .campaigns import METIERS
from .generators import Question, fmt

PX_PER_CM = 100
MIN_CROSSING = 800          # en dessous (8 cm de carte), la traversée est trop courte pour un carnet
LOGBOOK_GOLD = 1            # par bonne réponse
LOGBOOKS_PER_DAY = 3        # carnets récompensés par jour (on peut en remplir d'autres, sans or)


def crossing(a: str, b: str) -> int | None:
    """Distance entre deux îles, en cm de carte, ou None si le carnet n'a pas lieu d'être."""
    if a == b or a not in METIERS or b not in METIERS:
        return None
    ia, ib = METIERS[a].ile, METIERS[b].ile
    px = math.hypot(ia.x - ib.x, ia.y - ib.y)
    return round(px / PX_PER_CM) if px >= MIN_CROSSING else None


def _island(nom: str) -> str:
    """« Île Dorée » → « l'île Dorée », pour l'écrire au milieu d'une phrase."""
    return "l'île" + nom[3:] if nom.startswith("Île") else nom


def _scale(a: str, b: str, cm: int, k: int) -> Question:
    km = cm * k
    return Question(
        skill="proportion", level=2, theme="navigation", template="carnet-echelle", unit="km",
        prompt=f"Sur ta carte, 1 cm représente {k} km. Entre {_island(METIERS[a].ile.nom)} et {_island(METIERS[b].ile.nom)}, "
               f"tu as mesuré {cm} cm. Quelle distance as-tu vraiment parcourue ?",
        answer=km,
        explanation=[f"Chaque centimètre de la carte vaut {k} km.", f"{cm} × {k} = {km}", f"Tu as parcouru {km} km."],
        hints=[f"1 cm sur la carte, c'est {k} km en mer.", f"Il y a {cm} fois {k} km."],
        traps=[[cm + k, "Tu as ajouté. Chaque centimètre vaut le même nombre de km : on multiplie."],
               [cm, "Ça, c'est la distance sur la carte, en cm. Il faut la distance réelle, en km."]],
    )


def _duration(km: int, rng: random.Random) -> Question | None:
    sp = _speed(km, rng)
    if sp is None:
        return None
    h, v = sp
    return Question(
        skill="proportion", level=2, theme="navigation", template="carnet-duree", unit="h",
        prompt=f"Ton bateau a parcouru {km} km en avançant toujours de {v} km par heure. Combien d'heures a duré la traversée ?",
        answer=h,
        explanation=[f"Chaque heure, le bateau avance de {v} km.", f"Combien de fois {v} km dans {km} km ?",
                     f"{km} ÷ {v} = {h}", f"La traversée a duré {h} heures."],
        hints=[f"Cherche combien de fois {v} km rentrent dans {km} km.", f"{v} × ? = {km}"],
        traps=[[km * v, "Tu as multiplié. On cherche combien de fois la distance d'une heure rentre dans le trajet : on divise."],
               [km - v, "Tu as soustrait. On cherche combien de fois {v} km rentrent dans {km} km : on divise.".format(v=v, km=km)]],
    )


def _speed(km: int, rng: random.Random) -> tuple[int, int] | None:
    """(heures, km par heure) : une durée entière et une vitesse raisonnable pour ce trajet, si possible."""
    options = [h for h in range(2, 9) if km % h == 0 and 4 <= km // h <= 60]
    if not options:
        return None
    h = rng.choice(options)
    return h, km // h


def _clock(h: int, m: int) -> str:
    return f"{h} h" if m == 0 else f"{h} h {m:02d}"


def _arrival(km: int, rng: random.Random) -> Question | None:
    sp = _speed(km, rng)
    if sp is None:
        return None
    h, v = sp
    start_h, start_m = rng.randint(6, 10), rng.choice((0, 15, 30, 45))
    right = _clock(start_h + h, start_m)
    wrong = [
        (_clock(start_h, start_m + h) if start_m + h < 60 else None, "Tu as ajouté les heures aux minutes. La traversée dure des heures entières."),
        (_clock(start_h + v, start_m) if start_h + v < 24 and v != h else None,
         f"Tu as ajouté la vitesse ({v} km par heure). Il faut d'abord trouver la durée : {km} ÷ {v}."),
        (_clock(h, 0) if h != start_h + h else None, f"{h} h, c'est la durée du voyage. On cherche l'heure à laquelle tu arrives."),
        (_clock(start_h + h, 0) if start_m else None, f"Tu as oublié les {start_m} minutes : tu es parti à {_clock(start_h, start_m)}."),
        (_clock(start_h + h + 1, start_m), f"Une heure de trop : compte {h} heures à partir de {_clock(start_h, start_m)}."),
    ]
    options = list(dict.fromkeys([right] + [w for w, _ in wrong if w and w != right]))[:4]
    rng.shuffle(options)
    traps = [[options.index(w), why] for w, why in wrong if w in options and w != right]
    return Question(
        skill="mesures", level=3, theme="navigation", template="carnet-arrivee",
        prompt=f"Tu lèves l'ancre à {_clock(start_h, start_m)}. Ton bateau avance de {v} km par heure "
               f"et la traversée fait {km} km. À quelle heure arrives-tu ?",
        ask="Choisis l'heure d'arrivée.",
        choices=options, answer=options.index(right),
        explanation=[f"Durée du voyage : {km} ÷ {v} = {h} heures.", f"{_clock(start_h, start_m)} + {h} h = {right}",
                     f"Tu arrives à {right}."],
        hints=["Cherche d'abord combien d'heures dure la traversée.", f"Combien de fois {v} km dans {km} km ?"],
        traps=traps,
    )


def _fuel(km: int, rng: random.Random) -> Question | None:
    units = [u for u in (5, 10, 20) if km % u == 0 and km // u >= 2]
    if not units:
        return None
    u, c = rng.choice(units), rng.randint(2, 6)
    total = km // u * c
    return Question(
        skill="proportion", level=3, theme="navigation", template="carnet-essence", unit="L",
        prompt=f"Le hors-bord du port fait la même traversée de {km} km. Son moteur brûle {c} L d'essence "
               f"tous les {u} km. Combien de litres d'essence lui faut-il ?",
        answer=total,
        explanation=[f"Dans {km} km, il y a {km} ÷ {u} = {km // u} fois {u} km.",
                     f"{km // u} × {c} = {total}", f"Il faut {total} L d'essence."],
        hints=[f"Combien de fois {u} km dans {km} km ?", f"Chaque fois, le moteur brûle {c} L."],
        traps=[t for t in ([km * c, f"Tu as compté {c} L pour chaque km. C'est {c} L tous les {u} km."],
                           [km // u, f"C'est le nombre de fois {u} km. Chaque fois, il faut {c} L : multiplie encore."])
               if t[0] != total],
    )


def _fuel_price(rng: random.Random) -> Question:
    liters = rng.choice((10, 12, 15, 20, 25, 30, 40))
    price = Decimal(rng.choice(("1.5", "1.8", "1.9", "2.1")))
    total = price * liters
    euros = lambda x: f"{x:.2f}".replace(".", ",")  # noqa: E731 — 1,80 € et non 1,8 €
    return Question(
        skill="decimaux", level=3, theme="navigation", template="carnet-plein", unit="€", decimals=2,
        prompt=f"Au port, tu fais le plein du hors-bord : {liters} L d'essence à {euros(price)} € le litre. Combien paies-tu ?",
        answer=float(total),
        explanation=[f"{liters} litres à {euros(price)} € : {liters} × {fmt(price)}",
                     f"{liters} × {fmt(price)} = {fmt(total)}", f"Le plein coûte {fmt(total)} €."],
        hints=["Chaque litre coûte le même prix : on multiplie.",
               f"Calcule {liters} × {int(price)}, puis {liters} × {fmt(price - int(price))}, et ajoute."],
        traps=[[float(price + liters), "Tu as ajouté. Chaque litre coûte ce prix : on multiplie."],
               [float(liters * int(price)), f"Tu as oublié les centimes : le litre coûte {euros(price)} €, pas {int(price)} €."]],
    )


def _supplies(rng: random.Random) -> Question:
    sailors, days = rng.randint(2, 6), rng.randint(2, 5)
    if rng.random() < 0.5:
        liters = rng.randint(2, 4)
        total = sailors * liters * days
        return Question(
            skill="problemes", level=2, theme="navigation", template="carnet-eau", unit="L",
            prompt=f"Pour le prochain voyage, chaque marin boit {liters} L d'eau douce par jour. "
                   f"Vous êtes {sailors} marins et le voyage dure {days} jours. Combien de litres d'eau faut-il embarquer ?",
            answer=total,
            explanation=[f"Par jour, l'équipage boit {sailors} × {liters} = {sailors * liters} L.",
                         f"En {days} jours : {sailors * liters} × {days} = {total}", f"Il faut embarquer {total} L d'eau."],
            hints=["Commence par l'eau bue par tout l'équipage en un seul jour.", f"Puis multiplie par les {days} jours."],
            traps=[[sailors * liters, "C'est l'eau d'une seule journée. Le voyage dure plusieurs jours."],
                   [sailors + liters + days, "Tu as tout ajouté. Chaque marin boit chaque jour : on multiplie."]],
        )
    each = rng.randint(2, 5)
    biscuits = sailors * each * days
    return Question(
        skill="problemes", level=2, theme="navigation", template="carnet-biscuits", unit="biscuits",
        prompt=f"La cale contient {biscuits} biscuits de mer pour un voyage de {days} jours. Vous êtes {sailors} marins "
               f"et chacun en mange autant chaque jour. Combien de biscuits chaque marin mange-t-il par jour ?",
        answer=each,
        explanation=[f"Chaque jour, l'équipage mange {biscuits} ÷ {days} = {sailors * each} biscuits.",
                     f"Pour chaque marin : {sailors * each} ÷ {sailors} = {each}", f"Chaque marin mange {each} biscuits par jour."],
        hints=["Partage d'abord les biscuits entre les jours.", "Puis partage ceux d'un jour entre les marins."],
        traps=[[biscuits // days, "C'est ce que mange tout l'équipage en un jour. Partage encore entre les marins."],
               [biscuits // sailors, "C'est ce que mange un marin pendant tout le voyage. Partage encore entre les jours."]],
    )


def logbook(a: str, b: str, rng: random.Random, scale_level: int = 1) -> tuple[list[Question], int] | None:
    """Les questions du carnet de bord pour la traversée de `a` à `b`, et la distance réelle en km."""
    cm = crossing(a, b)
    if cm is None:
        return None
    k = rng.choice((2, 10) if scale_level <= 2 else (2, 5, 10, 20))
    km = cm * k
    questions = [_scale(a, b, cm, k)]
    # la traversée : un type au hasard parmi ceux qui tombent juste pour cette distance
    crossing_q = [q for q in (_duration(km, rng), _arrival(km, rng), _fuel(km, rng)) if q]
    questions.append(rng.choice(crossing_q) if crossing_q else _supplies(rng))
    # l'équipage et le bateau
    questions.append(_fuel_price(rng) if rng.random() < 1 / 3 else _supplies(rng))
    return questions, km
