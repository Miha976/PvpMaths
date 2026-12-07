"""Modèles de questions racontés avec le décor des îles : lexiques, instanciation, branchement dans le jeu."""
import random
import re

import pytest

from app.pedagogy import bank, campaigns
from app.pedagogy.generators import elide
from app.pedagogy.questions import pick_question, REAL_LIFE
from tests.conftest import CLASSIC_ORDER, auth
from tests.test_missions import _play_etape

START = "pecheur"
ORDER = [START] + [k for k in CLASSIC_ORDER if k != START]
PLURAL_AFTER_ONE = re.compile(r"(?<!,)\b1 (?!000)[a-zé]+s\b(?! (?:de|d'))")


def _texts(q):
    return [q.prompt, *q.explanation, *q.hints, q.unit or "", *(q.choices or []), *[t for _, t in q.traps]]


def test_every_island_has_a_decor():
    assert set(bank.DECORS) == set(campaigns.METIERS)
    assert len(bank.MODELES) >= 40
    assert {m.skill for m in bank.MODELES} == {
        "addition", "tables", "mult10", "posees", "decimaux", "fractions", "problemes", "mesures", "proportion"}


@pytest.mark.parametrize("sit", bank.MODELES, ids=lambda s: s.id)
def test_modele_works_on_every_island_and_level(sit):
    """Chaque modèle, sur chaque île, à chacun de ses niveaux : des nombres valides et un texte propre."""
    for key, decor in bank.DECORS.items():
        for level in sit.levels:
            for seed in range(3):
                q = bank.instantiate(sit, level, random.Random(seed), decor=decor)
                assert q.decor == key and q.theme == bank.ILES
                for text in _texts(q):
                    assert not re.search(r"[{}@]", text), (sit.id, key, text)
                    assert not PLURAL_AFTER_ONE.search(text.replace("1 h", "")), (sit.id, key, text)
                if not q.choices:
                    assert not (q.answer == 1 and q.unit not in ("€", "kg", "g", "m")), (sit.id, key, q.prompt)


def test_decor_words_come_from_the_island():
    sit = next(s for s in bank.MODELES if s.id == "mod-tab-ranger")
    decor = bank.DECORS["boulanger"]
    words = {o["noms"] for o in decor.objets}
    for seed in range(20):
        q = bank.instantiate(sit, 2, random.Random(seed), decor="boulanger")
        assert any(w in q.prompt for w in words), q.prompt
        assert any(g.split(":")[0] in q.prompt for g in decor.gens), q.prompt


def test_two_objects_of_a_modele_are_different():
    sit = next(s for s in bank.MODELES if s.id == "mod-dec-total")
    for seed in range(30):
        env_q = bank.instantiate(sit, 3, random.Random(seed), decor="agriculteur")
        a, b = re.findall(r"(?:un|une) ([^à]+?) à", env_q.prompt)
        assert a != b, env_q.prompt


def test_without_decor_a_modele_picks_an_island():
    sit = bank.MODELES[0]
    seen = {bank.instantiate(sit, 2, random.Random(seed)).decor for seed in range(60)}
    assert len(seen) > 5 and seen <= set(bank.DECORS)


def test_decor_format_is_checked():
    with pytest.raises(bank.BankError):
        bank.parse_decor("x", {"lieux": ["ici"], "gens": ["A", "B"], "objets": []})
    good = {"nom": "a", "noms": "as", "boite": "b", "boites": "bs", "par": "2..4", "prix": "1..2", "masse": "10..20"}
    raw = {"lieux": ["ici", "là"], "gens": ["A", "B"], "objets": [good, good, {**good, "couleur": "bleu"}]}
    with pytest.raises(bank.BankError, match="couleur"):
        bank.parse_decor("x", raw)
    with pytest.raises(bank.BankError, match="@objets"):
        bank.parse_situations([{"id": "z", "skill": "tables", "levels": [1], "text": "{o}", "answer": "1",
                                "vars": {"o": "@objets"}}], "iles", "test", ["iles"])


def test_elision_before_oe():
    assert elide("combien de œufs ?") == "combien d'œufs ?"


def test_pick_question_tells_the_story_on_found_islands():
    rng = random.Random(3)
    decors = set()
    for _ in range(300):
        q = pick_question(REAL_LIFE, 3, rng, theme=bank.ILES, mode="bank", decors=["boulanger", "pecheur"])
        decors.add(q.decor)
    assert decors == {"boulanger", "pecheur"}


def test_spaced_twin_keeps_the_island():
    from app.pedagogy.spaced import twin
    sit = bank.MODELES[0]
    q = bank.instantiate(sit, 2, random.Random(1), decor="styliste")
    assert all(twin(q, 1, random.Random(s)).decor == "styliste" for s in range(10))


# --------------------------------------------------------------- dans le jeu
def test_replayed_etape_mixes_modeles_of_the_island(app, client, make_profile):
    p = make_profile("Nina", order=ORDER)
    service = app.extensions["pvpmaths"]["sessions"]
    etape = campaigns.METIERS[START].missions[0].etapes[0]
    asked = []
    real = service._mission_question

    def spy(s):
        q = real(s)
        if q is not None and not s.is_relance:
            asked.append((s.replay, q))
        return q

    service._mission_question = spy
    service.rng = random.Random(5)
    _play_etape(app, client, p, etape.key)
    first = [q for replay, q in asked if not replay]
    assert first and all(q.template in etape.questions for q in first)  # la 1re fois : l'histoire du métier
    for _ in range(6):
        _play_etape(app, client, p, etape.key)
    replays = [q for replay, q in asked if replay]
    modeles = [q for q in replays if q.theme == bank.ILES]
    assert modeles, "aucun modèle en rejouant l'étape"
    assert all(q.decor == START for q in modeles)
    # un modèle remplace une question de la même notion
    skills = {campaigns.METIERS[START].situations[k].skill for k in etape.questions}
    assert all(q.skill in skills for q in modeles)


def test_training_tells_modeles_on_found_islands_only(app, client, make_profile):
    p = make_profile("Ilan", order=ORDER)
    r = client.post("/api/sessions", json={"profileId": p["id"], "mode": "training", "skill": REAL_LIFE},
                    headers=auth(p))
    assert r.status_code == 201
    s = app.extensions["pvpmaths"]["sessions"]._sessions[r.json["sessionId"]]
    assert s.decors == [START]  # rien de réussi : seulement l'île de départ


def test_island_name_shown_only_when_found(app):
    from app.sessions import Session, SessionService
    sit = bank.MODELES[0]
    s = Session("x", 1, "training", REAL_LIFE, decors=["pecheur"])
    s.question = bank.instantiate(sit, 2, random.Random(1), decor="pecheur")
    m = campaigns.METIERS["pecheur"]
    assert SessionService._public_question(s)["ile"] == {"nom": m.ile.nom, "icone": m.icone}
    s.question = bank.instantiate(sit, 2, random.Random(1), decor="astronome")  # une île encore dans la brume
    pub = SessionService._public_question(s)
    assert "ile" not in pub and pub["theme"] == bank.ILES and "decor" not in pub
