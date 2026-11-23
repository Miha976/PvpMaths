import pytest

from app import create_app

FAST = {"countdown": 0.05, "reveal": 0.05, "tick": 0.02}


@pytest.fixture
def app(tmp_path):
    return create_app({"DATABASE": str(tmp_path / "test.db"), "TESTING": True,
                       "FRONTEND_DIST": str(tmp_path / "nodist")}, timings=FAST)


@pytest.fixture
def client(app):
    return app.test_client()


@pytest.fixture
def make_profile(client):
    def _make(pseudo):
        r = client.post("/api/profiles", json={"pseudo": pseudo, "avatar": "🐼"})
        assert r.status_code == 201, r.json
        return r.json
    return _make
