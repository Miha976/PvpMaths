"""L'outil d'édition des questions sur Mayotte : une API à part, que le jeu n'utilise pas."""
from __future__ import annotations

import sys
from pathlib import Path

# le format et les règles des questions sont ceux du jeu (backend/contenu)
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "backend"))

from flask import Flask, jsonify  # noqa: E402

from .config import Config  # noqa: E402
from .erreurs import Refus  # noqa: E402


def creer_app(config: Config | None = None) -> Flask:
    from .routes import api

    app = Flask(__name__, static_folder=None)
    app.extensions["editeur"] = config or Config.lire()
    app.config["MAX_CONTENT_LENGTH"] = 64 * 1024
    app.register_blueprint(api)

    @app.errorhandler(Refus)
    def refus(e: Refus):
        return jsonify(message=str(e), problemes=e.problemes), e.code

    return app
