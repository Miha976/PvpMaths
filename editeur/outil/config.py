"""Réglages, lus dans l'environnement. Aucun secret n'est écrit dans le code."""
from __future__ import annotations

import os
from dataclasses import dataclass

from psycopg.conninfo import conninfo_to_dict

LOCAUX = {"localhost", "127.0.0.1", "::1"}


@dataclass(frozen=True)
class Config:
    base: str               # EDITEUR_DATABASE_URL
    auth_url: str = ""      # NEON_AUTH_URL
    dev: bool = False       # EDITEUR_DEV=1 : on choisit son compte dans une liste, sans mot de passe

    def __post_init__(self) -> None:
        if self.dev:
            infos = conninfo_to_dict(self.base)
            hotes = f"{infos.get('host') or 'localhost'},{infos.get('hostaddr') or 'localhost'}".split(",")
            if not all(h in LOCAUX or h.startswith("/") for h in hotes):
                raise RuntimeError("EDITEUR_DEV n'est permis qu'avec une base sur cette machine : il ouvre l'outil sans mot de passe.")
        elif not self.auth_url.startswith("https://"):
            raise RuntimeError("Il faut NEON_AUTH_URL (https://…), ou EDITEUR_DEV=1 avec une base locale.")

    @classmethod
    def lire(cls) -> Config:
        base = os.environ.get("EDITEUR_DATABASE_URL")
        if not base:
            raise RuntimeError("Il faut EDITEUR_DATABASE_URL (base PostgreSQL de l'outil).")
        return cls(base, os.environ.get("NEON_AUTH_URL", "").rstrip("/"), os.environ.get("EDITEUR_DEV") == "1")
