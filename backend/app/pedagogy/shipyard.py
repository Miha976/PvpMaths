"""Le chantier naval : on change de bateau et on le décore avec les pièces d'or gagnées en jouant.

Les bateaux vont de la barque du départ au grand bateau pirate. Chacun coûte de l'or, et ne se vend qu'aux
marins qui ont fait leurs preuves : il faut avoir terminé assez d'îles (`iles`). Les décorations (coque, voile,
pavillon) se posent sur tous les bateaux.

Les pièces d'or (et non l'XP, qui fait le niveau) viennent des épaves renflouées, du défi du jour et des étoiles
de missions. Tout est décoratif : la coque, la voile et le pavillon du bateau du joueur, sur la carte et en course.
Le catalogue (prix et couleurs) vit ici seulement : le client dessine avec les couleurs reçues.
"""
from __future__ import annotations

from typing import Any

CATEGORIES = {"bateau": "Bateau", "coque": "Coque", "voile": "Voile", "pavillon": "Pavillon"}

# les bateaux : (clé, nom, prix, îles terminées qu'il faut, ce qu'en dit le chantier)
BOATS: list[tuple[str, str, int, int, str]] = [
    ("barque", "Barque", 0, 0, "Deux rames et beaucoup de courage : le bateau de tous les débuts."),
    ("voilier", "Voilier", 40, 1, "Une voile, enfin : le vent rame à ta place."),
    ("catamaran", "Catamaran", 80, 3, "Deux coques et un filet tendu entre elles : stable et rapide."),
    ("goelette", "Goélette", 130, 5, "Deux mâts, deux voiles : un vrai bateau d'explorateur."),
    ("yacht", "Yacht", 200, 8, "Moteur, cabine vitrée et pont en teck : le grand confort."),
    ("pirate", "Bateau pirate", 280, 11, "Trois mâts, des canons et une vigie : le roi de l'archipel."),
]

# (clé, catégorie, nom, prix, peinture)
_ITEMS: list[tuple[str, str, str, int, dict[str, Any]]] = [
    ("bois", "coque", "Bois naturel", 0, {"wood": "#b5653a", "deck": "#e6b47c"}),
    ("marine", "coque", "Bleu marine", 15, {"wood": "#1f4f8c", "deck": "#9cc3ec"}),
    ("corail", "coque", "Rouge corail", 15, {"wood": "#d9453f", "deck": "#f6b2a4"}),
    ("lagon", "coque", "Vert lagon", 15, {"wood": "#1c8f72", "deck": "#9fe0c8"}),
    ("soleil", "coque", "Jaune soleil", 20, {"wood": "#e0a81a", "deck": "#fde58a"}),
    ("nuit", "coque", "Violet de nuit", 25, {"wood": "#5b3a9b", "deck": "#c8b3f0"}),
    ("or", "coque", "Coque en or", 60, {"wood": "#c9961a", "deck": "#ffe27a", "shine": True}),
    ("blanche", "voile", "Toile blanche", 0, {"colors": ["#fffdf6"]}),
    ("rouge", "voile", "Voile rouge", 10, {"colors": ["#e5484d"]}),
    ("bleue", "voile", "Voile bleue", 10, {"colors": ["#2f6bff"]}),
    ("rayee", "voile", "Rayée marin", 20, {"colors": ["#fffdf6", "#2f6bff"]}),
    ("bonbon", "voile", "Rayée bonbon", 20, {"colors": ["#fffdf6", "#e5484d"]}),
    ("etoilee", "voile", "Nuit étoilée", 30, {"colors": ["#1d2b53"], "stars": True}),
    ("arcenciel", "voile", "Arc-en-ciel", 40, {"colors": ["#e5484d", "#f59f00", "#ffd23f", "#14a06a", "#2f6bff", "#7b4fd6"]}),
    ("rouge", "pavillon", "Fanion rouge", 0, {"color": "#e63946"}),
    ("vert", "pavillon", "Fanion vert", 5, {"color": "#14a06a"}),
    ("jaune", "pavillon", "Fanion jaune", 5, {"color": "#ffd23f"}),
    ("coeur", "pavillon", "Pavillon cœur", 15, {"color": "#ffffff", "symbol": "♥", "ink": "#e5484d"}),
    ("etoile", "pavillon", "Pavillon étoile", 15, {"color": "#2f6bff", "symbol": "★", "ink": "#ffd23f"}),
    ("pirate", "pavillon", "Pavillon pirate", 25, {"color": "#1d2b53", "symbol": "☠", "ink": "#ffffff"}),
]

ITEMS: dict[str, dict[str, Any]] = {
    **{f"bateau:{key}": {"id": f"bateau:{key}", "key": key, "category": "bateau", "label": label, "price": price,
                         "iles": iles, "description": text, "paint": {"modele": key}}
       for key, label, price, iles, text in BOATS},
    **{f"{cat}:{key}": {"id": f"{cat}:{key}", "key": key, "category": cat, "label": label, "price": price, "iles": 0,
                        "paint": paint}
       for key, cat, label, price, paint in _ITEMS},
}
DEFAULT_LOOK = {"bateau": "barque", "coque": "bois", "voile": "blanche", "pavillon": "rouge"}

# pièces d'or gagnées
DAILY_GOLD_BASE = 5          # défi du jour : 5, +1 par jour de série (jusqu'à +7)
GOLD_PER_STAR = 2            # chaque nouvelle étoile de mission


def daily_gold(streak: int) -> int:
    return DAILY_GOLD_BASE + min(streak, 7)


def catalog() -> list[dict[str, Any]]:
    return list(ITEMS.values())


def is_free(item_id: str) -> bool:
    return item_id in ITEMS and ITEMS[item_id]["price"] == 0


def paint(look: dict[str, str]) -> dict[str, dict[str, Any]]:
    """Le bateau et ses couleurs, pour le dessiner (bateau, coque, voile, pavillon)."""
    return {cat: ITEMS.get(f"{cat}:{look.get(cat)}", ITEMS[f"{cat}:{DEFAULT_LOOK[cat]}"])["paint"] for cat in CATEGORIES}


def clean_look(raw: Any, owned: set[str], current: dict[str, str] | None = None) -> dict[str, str]:
    """Le bateau demandé, si chaque pièce existe et appartient au joueur (ou est gratuite).
    Une catégorie absente garde ce qui est posé (`current`)."""
    if not isinstance(raw, dict):
        raise ValueError("Bateau invalide.")
    look = {}
    for cat in CATEGORIES:
        key = raw.get(cat, (current or DEFAULT_LOOK).get(cat, DEFAULT_LOOK[cat]))
        item_id = f"{cat}:{key}"
        if item_id not in ITEMS:
            raise ValueError("Cette décoration n'existe pas.")
        if not is_free(item_id) and item_id not in owned:
            raise ValueError("Il faut d'abord acheter cette décoration.")
        look[cat] = key
    return look
