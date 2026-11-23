import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


class Config:
    SECRET_KEY = os.environ.get("PVPMATHS_SECRET", "change-me-en-production")
    DATABASE = os.environ.get("PVPMATHS_DB", str(BASE_DIR / "data" / "pvpmaths.db"))
    HOST = os.environ.get("PVPMATHS_HOST", "0.0.0.0")
    PORT = int(os.environ.get("PVPMATHS_PORT", "5000"))
    # Le build web du frontend, servi par Flask pour jouer depuis n'importe quel navigateur du réseau
    FRONTEND_DIST = os.environ.get("PVPMATHS_FRONTEND", str(BASE_DIR.parent / "frontend" / "dist"))
    # Réseau local uniquement : on accepte l'app Android (http://localhost) et les navigateurs du LAN
    CORS_ORIGINS = os.environ.get("PVPMATHS_CORS", "*")
