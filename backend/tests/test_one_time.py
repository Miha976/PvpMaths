from app.db import SQLiteDatabase
from app.repositories import Repository


def test_one_time_reset_runs_once(tmp_path):
    path = tmp_path / "base.db"
    repo = Repository(SQLiteDatabase(path))
    old = repo.create_profile("Ancien")
    # une base d'avant le grand ménage : la maintenance n'y a pas encore été faite
    repo.db.execute("DELETE FROM maintenance")
    repo = Repository(SQLiteDatabase(path))
    assert repo.get_profile(old["id"]) is None
    new = repo.create_profile("Nouveau")
    assert new["id"] != old["id"]  # les numéros ne sont pas réutilisés
    repo = Repository(SQLiteDatabase(path))  # redémarrage : on ne supprime plus rien
    assert repo.get_profile(new["id"])["pseudo"] == "Nouveau"
