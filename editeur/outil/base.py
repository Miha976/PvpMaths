"""Accès à PostgreSQL : une connexion et une transaction par demande."""
from __future__ import annotations

from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

import psycopg
from psycopg.rows import dict_row

SCHEMA = Path(__file__).with_name("schema.sql")


@contextmanager
def connexion(url: str) -> Iterator[psycopg.Connection]:
    # sans requêtes préparées : la connexion « pooler » de Neon les accepte mal
    with psycopg.connect(url, row_factory=dict_row, prepare_threshold=None, connect_timeout=15) as c:
        yield c


def creer_schema(c: psycopg.Connection) -> None:
    c.execute(SCHEMA.read_text(encoding="utf-8"))
