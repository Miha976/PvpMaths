"""L'équipage : chaque île terminée (ses 6 étapes, au moins 1 étoile chacune) fait monter un membre à bord.

Ce sont des personnages rencontrés sur l'île, chacun avec son rôle sur le bateau. Une collection de 15 :
de quoi donner envie de finir les îles, pas seulement d'en commencer.
"""
from __future__ import annotations

from typing import Any

from .campaigns import METIERS

RECRUIT_GOLD = 10

# métier → (nom, icône, ce qu'il fait à bord)
CREW: dict[str, tuple[str, str, str]] = {
    "agriculteur": ("Inès, l'apprentie agricultrice", "👩‍🌾", "fait pousser des tomates dans des bacs sur le pont"),
    "architecte": ("Noa, l'apprenti architecte", "👷", "a agrandi la cabine, et dessine des plans partout"),
    "astronome": ("Nora, l'astronome", "👩‍🚀", "guide le bateau avec les étoiles, la nuit"),
    "boulanger": ("Chloé, l'apprentie boulangère", "👩‍🍳", "fait le pain chaud de l'équipage chaque matin"),
    "conducteur": ("Jules, le contrôleur", "🧑‍✈️", "vérifie que tout le monde est à l'heure pour le quart"),
    "cuisinier": ("Pedro, le cuisinier de bord", "🧑‍🍳", "prépare la soupe de poisson du soir"),
    "developpeur": ("Noé, le développeur", "🧑‍💻", "a programmé le GPS du bateau"),
    "entraineur": ("Mia, la coach", "🏃‍♀️", "fait faire des pompes à l'équipage sur le pont"),
    "forestier": ("Elsa, la naturaliste", "👩‍🔬", "reconnaît chaque oiseau marin qui passe"),
    "ingenieur": ("Ada, la technicienne", "👩‍🔧", "répare le moteur les yeux fermés"),
    "musicien": ("Rosa, la batteuse", "🥁", "joue des chants de marins pendant les traversées"),
    "pecheur": ("Gwen, la matelote", "👩‍🦰", "pêche le dîner à la traîne"),
    "pompier": ("Sergente Morel", "👩‍🚒", "veille à la sécurité à bord"),
    "styliste": ("Lou, le styliste", "🧑‍🎨", "coud et répare les voiles"),
    "veterinaire": ("Théo, l'assistant vétérinaire", "🧑‍⚕️", "soigne Coco, le perroquet du bord"),
}


def progress(metier: str, stars: dict[str, int]) -> tuple[int, int]:
    """(étapes terminées, étapes en tout) d'une île."""
    etapes = [e.key for _, e in METIERS[metier].etapes()]
    return sum(1 for k in etapes if stars.get(k, 0) > 0), len(etapes)


def recruited(stars: dict[str, int]) -> list[str]:
    """Les métiers dont l'île est terminée : leur membre d'équipage est à bord."""
    out = []
    for key in METIERS:
        done, total = progress(key, stars)
        if key in CREW and done == total:
            out.append(key)
    return out


def member(key: str) -> dict[str, Any]:
    nom, icone, role = CREW[key]
    m = METIERS[key]
    return {"metier": key, "nom": nom, "icone": icone, "role": role, "metierTitre": m.titre, "metierIcone": m.icone}


def roster(stars: dict[str, int]) -> list[dict[str, Any]]:
    """Les 15 places de l'équipage : qui est à bord, et où en est chaque île."""
    total_stars = sum(stars.values())
    out = []
    for key, m in METIERS.items():
        if key not in CREW:
            continue
        done, total = progress(key, stars)
        out.append({**member(key), "recruited": done == total, "done": done, "total": total,
                    "ile": {"nom": m.ile.nom, "unlocked": total_stars >= m.ile.etoiles, "etoiles": m.ile.etoiles}})
    return out
