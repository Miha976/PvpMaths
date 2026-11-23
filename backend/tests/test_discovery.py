import json
import socket

from app.discovery import DiscoveryBeacon, default_targets


def test_beacon_is_received():
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as rx:
        rx.bind(("127.0.0.1", 0))
        rx.settimeout(3)
        port = rx.getsockname()[1]
        beacon = DiscoveryBeacon(5000, "pc-salon", port, targets=lambda: ["127.0.0.1"], interval=0.1)
        beacon.start()
        try:
            data, _ = rx.recvfrom(1024)
        finally:
            beacon.stop()
        assert json.loads(data) == {"app": "pvpmaths", "port": 5000, "name": "pc-salon"}


def test_default_targets():
    assert default_targets(["192.168.43.17", "10.0.5.2"]) == {"255.255.255.255", "192.168.43.255", "10.0.5.255"}


def test_health_identifies_app(client):
    assert client.get("/api/health").json["app"] == "pvpmaths"
