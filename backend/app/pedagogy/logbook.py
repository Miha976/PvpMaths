"""Le carnet de bord : après une longue traversée d'une île à l'autre, trois questions sur ce voyage-là.

La distance vient de la vraie carte (100 px de la carte = 1 cm), puis :
1. l'échelle : la distance réelle en km (proportionnalité) ;
2. la durée : à vitesse constante, combien d'heures (division) ;
3. les vivres : l'eau douce ou les biscuits de l'équipage (multiplication, division).
"""
from __future__ import annotations

import math
import random

from .campaigns import METIERS
from .generators import Question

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
    options = [h for h in range(2, 9) if km % h == 0 and 4 <= km // h <= 60]
    if not options:
        return None
    h = rng.choice(options)
    v = km // h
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
    dur = _duration(km, rng)
    questions.append(dur if dur else _supplies(rng))
    questions.append(_supplies(rng))
    return questions, km
