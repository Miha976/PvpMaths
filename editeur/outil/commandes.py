"""Préparer la base de l'outil (depuis editeur/, avec EDITEUR_DATABASE_URL) :

    python -m outil.commandes schema                          # crée les tables
    python -m outil.commandes reprise                         # copie les questions du jeu
    python -m outil.commandes admin prenom@exemple.fr Prénom  # premier compte
"""
from __future__ import annotations

import os
import sys
from pathlib import Path

from contenu import lire_toml

from . import depot
from .base import connexion, creer_schema

JEU = Path(__file__).resolve().parents[2] / "backend" / "app" / "pedagogy" / "mayotte"


def main(args: list[str]) -> int:
    url = os.environ.get("EDITEUR_DATABASE_URL")
    if not url or not args or args[0] not in ("schema", "reprise", "admin") or (args[0] == "admin" and len(args) != 3):
        print(__doc__)
        return 2
    with connexion(url) as c:
        if args[0] == "schema":
            creer_schema(c)
            print("Tables prêtes.")
        elif args[0] == "reprise":
            banque = lire_toml(JEU)
            n = depot.reprendre(c, banque)
            print(f"{n} questions copiées, {len(banque.questions) - n} déjà présentes.")
        else:
            depot.enregistrer_membre(c, {"email": args[1], "nom": args[2], "role": "admin"})
            print("Compte admin créé.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
