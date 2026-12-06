"""L'équipage : chaque île terminée (toutes ses étapes, au moins 1 étoile chacune) fait monter un membre à bord.

Ce sont des personnages rencontrés sur l'île, chacun avec son rôle sur le bateau. Une collection de 15 :
de quoi donner envie de finir les îles, pas seulement d'en commencer.
"""
from __future__ import annotations

from typing import Any

from .campaigns import METIERS
from .parcours import Parcours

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


def recruited(parcours: Parcours) -> list[str]:
    """Les métiers dont l'île est terminée, dans l'ordre du voyage : leur membre d'équipage est à bord."""
    return [k for k in parcours.recruited() if k in CREW]


def member(key: str) -> dict[str, Any]:
    nom, icone, role = CREW[key]
    m = METIERS[key]
    return {"metier": key, "nom": nom, "icone": icone, "role": role, "metierTitre": m.titre, "metierIcone": m.icone}


def roster(parcours: Parcours, visited: list[str] | None = None) -> list[dict[str, Any]]:
    """Les 15 places de l'équipage, dans l'ordre du voyage : qui est à bord, et où en est chaque île ouverte.
    Une île pas encore trouvée (ni commencée, ni visitée) reste anonyme : on ne sait pas ce qu'elle est avant
    d'y accoster."""
    visited = visited or []
    out = []
    for key in parcours.order:
        if key not in CREW:
            continue
        done, total = parcours.progress(key)
        unlocked = parcours.unlocked(key)
        found = unlocked and (done > 0 or key in visited or key == parcours.start)
        slot = {**member(key), "recruited": done == total, "done": done, "total": total,
                "ile": {"nom": METIERS[key].ile.nom if found else None, "unlocked": unlocked, "trouvee": found,
                        "rang": parcours.rank(key)}}
        if not found:  # rien ne doit trahir l'île : ni le nom de son habitant, ni son métier
            slot.update(nom=None, icone=None, role=None, metier=None, metierTitre=None, metierIcone=None)
        out.append(slot)
    return out
