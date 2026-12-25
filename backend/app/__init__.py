"""Fabrique de l'application PvpMaths (Flask + Flask-SocketIO)."""
from __future__ import annotations

from pathlib import Path

from flask import Flask, Response, abort, jsonify, redirect, send_from_directory
from flask_cors import CORS
from flask_socketio import SocketIO

from .config import Config
from .db import open_database
from .realtime.events import register_duel_events
from .realtime.rooms import RoomManager
from .repositories import Repository
from .routes.api import api
from .sessions import SessionService

# Remplace l'ancien service worker de la PWA : il vide son cache, se désinstalle et recharge la page,
# qui est alors redirigée vers la nouvelle adresse. Sans lui, l'ancienne interface resterait en cache.
SW_CLEANUP = """self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) await caches.delete(k);
  await self.registration.unregister();
  for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url);
})()));
"""


def create_app(config: dict | None = None, timings: dict | None = None) -> Flask:
    app = Flask(__name__, static_folder=None)
    app.config.from_object(Config)
    if config:
        app.config.update(config)

    CORS(app, resources={r"/api/*": {"origins": app.config["CORS_ORIGINS"]}})

    db = open_database(app.config["DATABASE"])
    repo = Repository(db, public=app.config["PUBLIC"])
    rooms = RoomManager()
    app.extensions["pvpmaths"] = {"db": db, "repo": repo, "sessions": SessionService(repo), "rooms": rooms}
    app.register_blueprint(api)

    # async_mode "threading" + simple-websocket : vrais WebSockets, sans eventlet/gevent
    socketio = SocketIO(app, async_mode="threading", cors_allowed_origins=app.config["CORS_ORIGINS"])
    app.extensions["pvpmaths"]["socketio"] = socketio
    register_duel_events(socketio, rooms, repo, timings)

    dist = Path(app.config["FRONTEND_DIST"])

    @app.get("/", defaults={"path": ""})
    @app.get("/<path:path>")
    def frontend(path: str):
        if web_url := app.config["WEB_URL"]:
            if path == "sw.js":
                return Response(SW_CLEANUP, mimetype="text/javascript", headers={"Cache-Control": "no-store"})
            if path.startswith("api/"):
                abort(404)
            # le navigateur conserve ce qui suit le # : les liens de duel et de profil marchent toujours
            return redirect(web_url + "/", 302)
        if not dist.exists():
            return jsonify(message="API PvpMaths en ligne. Construis le frontend (npm run build) pour l'interface web."), 200
        target = dist / path
        if path and target.is_file():
            return send_from_directory(dist, path)
        return send_from_directory(dist, "index.html")

    return app
