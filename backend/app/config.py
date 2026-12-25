import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


class Config:
    SECRET_KEY = os.environ.get("PVPMATHS_SECRET", "change-me-en-production")
    # DATABASE_URL (postgresql://…, ex. Neon) prioritaire ; sinon fichier SQLite local
    DATABASE = os.environ.get("DATABASE_URL") or os.environ.get("PVPMATHS_DB", str(BASE_DIR / "data" / "pvpmaths.db"))
    # Mode public (serveur en ligne) : profils privés protégés par jeton, pas de liste des profils.
    # Par défaut : public si une base PostgreSQL est configurée, sinon mode maison.
    PUBLIC = os.environ.get("PVPMATHS_PUBLIC", "1" if os.environ.get("DATABASE_URL") else "0") == "1"
    HOST = os.environ.get("PVPMATHS_HOST", "0.0.0.0")
    PORT = int(os.environ.get("PORT") or os.environ.get("PVPMATHS_PORT", "5000"))  # PORT : fourni par Render
    # Le build web du frontend, servi par Flask pour jouer depuis n'importe quel navigateur du réseau
    FRONTEND_DIST = os.environ.get("PVPMATHS_FRONTEND", str(BASE_DIR.parent / "frontend" / "dist"))
    # Interface hébergée ailleurs (ex. https://pvpmaths.vercel.app) : Flask ne sert plus que l'API et y redirige
    WEB_URL = os.environ.get("PVPMATHS_WEB_URL", "").rstrip("/")
    # Réseau local uniquement : on accepte l'app Android (http://localhost) et les navigateurs du LAN
    # Balise UDP pour que l'app Android trouve le serveur toute seule (0 pour désactiver)
    DISCOVERY = os.environ.get("PVPMATHS_DISCOVERY", "1") != "0"
    DISCOVERY_PORT = int(os.environ.get("PVPMATHS_DISCOVERY_PORT", "5001"))
    CORS_ORIGINS = os.environ.get("PVPMATHS_CORS", "*")
