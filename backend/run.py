"""Lance le serveur PvpMaths sur le réseau local.

    python run.py            → http://<ip-du-pc>:5000
"""
from app import create_app
from app.routes.api import lan_addresses

app = create_app()
socketio = app.extensions["pvpmaths"]["socketio"]

if __name__ == "__main__":
    port = app.config["PORT"]
    print("\n  PvpMaths est lancé !  Sur les autres appareils du réseau, ouvre :")
    for ip in lan_addresses() or ["<adresse-ip-de-ce-pc>"]:
        print(f"    → http://{ip}:{port}")
    print()
    socketio.run(app, host=app.config["HOST"], port=port, allow_unsafe_werkzeug=True)
