"""Point d'entrée de production (Render) :

    gunicorn -w 1 --threads 64 -b 0.0.0.0:$PORT wsgi:app

Un seul worker : l'état des duels est en mémoire dans ce processus.
Les threads gèrent les WebSockets (Flask-SocketIO en mode threading + simple-websocket).
"""
from app import create_app

app = create_app()
