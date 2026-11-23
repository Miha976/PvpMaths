"""Balise de découverte sur le réseau local.

Le serveur diffuse toutes les 2 secondes un petit message UDP (broadcast) :
    {"app": "pvpmaths", "port": 5000, "name": "<nom du PC>"}
L'application Android l'écoute et récupère l'adresse IP de l'expéditeur : plus besoin
de saisir l'IP, même quand elle change (partage de connexion, box redémarrée…).
Si le broadcast est filtré par le réseau, l'app retombe sur un balayage HTTP du sous-réseau.
"""
from __future__ import annotations

import json
import socket
import threading
from typing import Callable, Iterable

DEFAULT_DISCOVERY_PORT = 5001
INTERVAL_S = 2.0


def default_targets(addresses: Iterable[str]) -> set[str]:
    """Broadcast global + broadcast dirigé de chaque réseau (hypothèse /24, le cas des box et partages)."""
    targets = {"255.255.255.255"}
    for ip in addresses:
        targets.add(ip.rsplit(".", 1)[0] + ".255")
    return targets


class DiscoveryBeacon(threading.Thread):
    def __init__(self, http_port: int, name: str, discovery_port: int = DEFAULT_DISCOVERY_PORT,
                 targets: Callable[[], Iterable[str]] | None = None, interval: float = INTERVAL_S):
        super().__init__(name="pvpmaths-discovery", daemon=True)
        self.payload = json.dumps({"app": "pvpmaths", "port": http_port, "name": name}).encode()
        self.discovery_port = discovery_port
        self.targets = targets
        self.interval = interval
        self._halt = threading.Event()

    def stop(self) -> None:
        self._halt.set()

    def run(self) -> None:
        from .routes.api import lan_addresses  # import tardif : évite une dépendance circulaire

        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
            while not self._halt.is_set():
                # recalculé à chaque tour : le PC peut changer de réseau en cours de route
                targets = self.targets() if self.targets else default_targets(lan_addresses())
                for target in targets:
                    try:
                        sock.sendto(self.payload, (target, self.discovery_port))
                    except OSError:
                        pass  # interface absente ou broadcast refusé : on réessaiera au prochain tour
                self._halt.wait(self.interval)
