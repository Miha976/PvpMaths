"""Interface hébergée ailleurs (PVPMATHS_WEB_URL) : Flask redirige, sauf l'API."""
from app import create_app


def make(tmp_path):
    return create_app({"DATABASE": str(tmp_path / "t.db"), "WEB_URL": "https://web.example"}).test_client()


def test_pages_redirect(tmp_path):
    c = make(tmp_path)
    for path in ("/", "/index.html"):
        r = c.get(path)
        assert r.status_code == 302 and r.headers["Location"] == "https://web.example/"


def test_api_and_service_worker(tmp_path):
    c = make(tmp_path)
    assert c.get("/api/health").status_code == 200
    assert c.get("/api/inconnu").status_code == 404
    r = c.get("/sw.js")
    assert r.status_code == 200 and "unregister" in r.text
