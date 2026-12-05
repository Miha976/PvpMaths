"""Missions métiers : format des campagnes, règles de la traversée, session complète via l'API."""
import tomllib

import pytest

from app.pedagogy import campaigns
from app.pedagogy.bank import BankError
from app.pedagogy.race import MAX_GAP, RELANCE_QUESTIONS, START_GAP, Race
from tests.conftest import auth

DEV = "pecheur"      # île ouverte dès le départ
ETAPES = [e.key for _, e in campaigns.METIERS[DEV].etapes()]


# --------------------------------------------------------------- campagnes
def test_every_metier_is_complete():
    assert campaigns.METIERS, "aucun métier chargé"
    for metier in campaigns.METIERS.values():
        assert metier.missions
        for mission in metier.missions:
            assert mission.relance and mission.etapes
            for etape in mission.etapes:
                assert len(etape.questions) >= 3, etape.key
                assert etape.contexte.strip()
        # chaque situation du fichier sert quelque part
        used = {q for m in metier.missions for q in m.relance + [x for e in m.etapes for x in e.questions]}
        assert used == set(metier.situations), set(metier.situations) - used


MINI = """
metier = "test"
titre = "Test"
ile = { nom = "Île Test", biome = "volcan", climat = "cendres", x = 100, y = 100, etoiles = 5 }
[[mission]]
id = "m1"
titre = "Mission"
poursuivant = { nom = "Orage", icone = "⛈️", texte = "Vite !" }
relance = ["t-1"]
[[mission.etape]]
id = "e1"
titre = "Étape"
contexte = "Contexte"
questions = ["t-1"]
[[q]]
id = "t-1"
skill = "tables"
levels = [1]
vars = { a = "2..9" }
calc = { r = "a * 3" }
text = "{a} × 3 ?"
answer = "r"
steps = ["{a} × 3 = {r}"]
"""


def test_valid_campaign_parses():
    m = campaigns.parse_metier(tomllib.loads(MINI), "mini", set())
    assert [e.key for _, e in m.etapes()] == ["test/m1/e1"]
    assert m.etapes()[0][1].pnj == campaigns.PNJ_DEFAUT  # personne générique si l'étape n'en donne pas


def test_every_etape_has_its_own_character():
    for metier in campaigns.METIERS.values():
        for _, e in metier.etapes():
            assert e.pnj != campaigns.PNJ_DEFAUT and e.pnj["nom"] and e.pnj["icone"], e.key


@pytest.mark.parametrize("broken, message", [
    (MINI.replace('questions = ["t-1"]', 'questions = ["inconnue"]'), "question inconnue"),
    (MINI.replace('relance = ["t-1"]', "relance = []"), "aucune question"),
    (MINI.replace('poursuivant = { nom = "Orage", icone = "⛈️", texte = "Vite !" }',
                  'poursuivant = { nom = "Orage" }'), "icone"),
    (MINI.replace('titre = "Mission"', 'titre = "Mission"\ndecor = "volcan"'), "décor inconnu"),
    (MINI.replace('titre = "Mission"', 'titre = "Mission"\nambiance = "tempete"'), "ambiance inconnue"),
    (MINI.replace('skill = "tables"', 'skill = "tables"\ntheme = "cuisine"'), "thème inconnu"),
    (MINI.replace('biome = "volcan"', 'biome = "lune"'), "biome inconnu"),
    (MINI.replace('climat = "cendres"', 'climat = "grele"'), "climat inconnu"),
    (MINI.replace('x = 100', 'x = 99999'), "hors de la carte"),
    (MINI.replace('ile = {', 'ilot = {'), "ile"),
    (MINI.replace('titre = "Étape"', 'titre = "Étape"\npnj = { nom = "Zoé" }'), "icone"),
])
def test_broken_campaign_is_rejected(broken, message):
    with pytest.raises(BankError, match=message):
        campaigns.parse_metier(tomllib.loads(broken), "mini", set())


def test_unlock_order():
    assert campaigns.is_unlocked(ETAPES[0], {})
    assert not campaigns.is_unlocked(ETAPES[1], {})
    assert campaigns.is_unlocked(ETAPES[1], {ETAPES[0]: 1})
    assert not campaigns.is_unlocked("developpeur/inconnue/x", {})


def test_islands_open_with_stars():
    """Les îles s'ouvrent avec le total des étoiles : il y en a dès le départ, puis une route qui monte."""
    iles = [m.ile for m in campaigns.METIERS.values()]
    assert any(i.etoiles == 0 for i in iles)
    # on atteint toutes les îles même en ne gagnant qu'une étoile par étape
    stars: dict[str, int] = {}
    while True:
        ouvertes = [e.key for m in campaigns.METIERS.values() if campaigns.ile_unlocked(m, stars) for _, e in m.etapes()]
        if len(ouvertes) == len(stars):
            break
        stars = dict.fromkeys(ouvertes, 1)
    assert all(campaigns.ile_unlocked(m, stars) for m in campaigns.METIERS.values())
    loin = max(campaigns.METIERS.values(), key=lambda m: m.ile.etoiles)
    first = loin.etapes()[0][1].key
    assert not campaigns.is_unlocked(first, {})
    # assez d'étoiles gagnées ailleurs : l'île et sa première étape s'ouvrent
    others = [e.key for m in campaigns.METIERS.values() if m is not loin for _, e in m.etapes()]
    stars = {k: 3 for k in others[: -(-loin.ile.etoiles // 3)]}
    assert campaigns.total_stars(stars | {"inconnue/x/y": 50}) == 3 * len(stars)
    assert campaigns.is_unlocked(first, stars)
    # les îles ne se chevauchent pas sur la carte
    for a in iles:
        for b in iles:
            assert a is b or (a.x - b.x) ** 2 + (a.y - b.y) ** 2 >= 400 ** 2, (a.nom, b.nom)


# ---------------------------------------------------------------- traversée
def play(race, answers):
    for a in answers:
        race.answer(a)
    return race


def test_perfect_crossing_takes_the_speedboat():
    r = Race(5)
    assert r.answer(True) == ["embarque:hors-bord"]
    play(r, [True] * 4)
    assert r.boat == "hors-bord" and r.gap == MAX_GAP and r.arrived and r.penalties == 0 and r.stars() == 3
    assert "arrivee" in r.events


def test_boat_goes_down_on_error_and_up_after_a_streak():
    r = play(Race(10), [True])
    r.answer(False)
    assert r.boat == "voilier" and r.events == ["bateau:voilier"]
    r.answer(True)
    assert r.boat == "voilier"
    r.answer(True)
    assert r.boat == "hors-bord" and r.events == ["bateau:hors-bord"]


def test_caught_then_escape_and_always_arrive():
    r = Race(5)
    r.answer(False)  # barque : écart 2 → 1
    assert r.boat == "barque" and r.gap == START_GAP - 1
    r.answer(False)
    assert "rattrape" in r.events and r.in_relance and r.penalties == 1 and r.position == 2
    r.answer(False)  # pendant la relance, on n'avance pas
    assert r.position == 2 and r.relance_left == RELANCE_QUESTIONS - 1
    r.answer(False)
    assert r.events == ["echappe"] and not r.in_relance and r.gap == 1
    while not r.arrived:
        r.answer(False)
    assert r.arrived and r.stars() == 1  # jamais de fin de partie, au pire 1 étoile


def test_escape_with_good_answers_gives_more_room():
    r = play(Race(5), [False, False])
    play(r, [True] * RELANCE_QUESTIONS)
    assert r.gap == 2


def test_caught_on_last_buoy_finishes_after_relance():
    r = play(Race(2), [False, False])
    assert r.in_relance and not r.arrived
    play(r, [True] * RELANCE_QUESTIONS)
    assert r.arrived and "arrivee" in r.events and r.stars() == 2


# ------------------------------------------------------------- API complète
def _server_answer(app, sid):
    q = app.extensions["pvpmaths"]["sessions"]._sessions[sid].question
    return int(q.answer) if q.choices else q.answer


def _start(client, p, etape):
    return client.post("/api/sessions", json={"profileId": p["id"], "mode": "mission", "etape": etape},
                       headers=auth(p))


def _play_etape(app, client, p, etape, wrong=()):
    """Joue une étape ; les questions principales dont l'indice est dans `wrong` reçoivent une mauvaise réponse."""
    s = _start(client, p, etape)
    assert s.status_code == 201, s.json
    sid, relances, main = s.json["sessionId"], 0, 0
    for _ in range(50):
        nxt = client.post(f"/api/sessions/{sid}/next").json
        if nxt["done"]:
            return s.json, nxt["summary"], relances
        assert "answer" not in nxt["question"] and nxt["race"]["phase"] in ("traversee", "relance")
        if nxt["relance"]:
            relances += 1
            given = _server_answer(app, sid)
        else:
            given = "999999" if main in wrong else _server_answer(app, sid)
            main += 1
        r = client.post(f"/api/sessions/{sid}/answer", json={"questionId": nxt["question"]["id"], "answer": given}).json
        assert r["correct"] == (given != "999999") and "race" in r
    raise AssertionError("l'étape ne se termine pas")


def _dev(catalog):
    return next(m for m in catalog if m["key"] == DEV)


def test_mission_catalog_and_locks(client, make_profile, public):
    catalog = client.get("/api/metiers").json
    assert [m["key"] for m in catalog] == list(campaigns.METIERS)
    p = make_profile("Nora")
    if public:
        assert client.get(f"/api/profiles/{p['id']}/metiers").status_code == 403
    cat = client.get(f"/api/profiles/{p['id']}/metiers", headers=auth(p)).json
    # chaque métier a sa propre progression : sur une île ouverte, sa première étape est ouverte, les suivantes non
    for metier in cat:
        etapes = [e for m in metier["missions"] for e in m["etapes"]]
        ouverte = metier["ile"]["etoiles"] == 0
        assert metier["ile"]["unlocked"] == ouverte and metier["ile"]["nom"]
        assert all(e["pnj"]["nom"] and e["contexte"] for e in etapes)
        assert [e["unlocked"] for e in etapes] == [ouverte] + [False] * (len(etapes) - 1), metier["key"]
    loin = next(m for m in cat if not m["ile"]["unlocked"])
    assert _start(client, p, loin["missions"][0]["etapes"][0]["key"]).status_code == 409
    assert _start(client, p, ETAPES[1]).status_code == 409
    assert _start(client, p, "developpeur/nulle-part/x").status_code == 404


def test_perfect_etape_gives_three_stars_and_unlocks_next(app, client, make_profile):
    p = make_profile("Malo")
    start, summary, relances = _play_etape(app, client, p, ETAPES[0])
    assert start["mission"]["contexte"] and start["mission"]["poursuivant"]["nom"]
    assert start["mission"]["ile"] == campaigns.METIERS[DEV].ile.as_dict()
    assert start["total"] == 5 and start["race"]["boat"] is None
    assert summary["arrived"] and summary["stars"] == 3 and relances == 0
    assert summary["next"] == ETAPES[1] and summary["newRecord"]
    cat = client.get(f"/api/profiles/{p['id']}/metiers", headers=auth(p)).json
    etapes = _dev(cat)["missions"][0]["etapes"]
    assert [e["stars"] for e in etapes] == [3, 0, 0] and etapes[1]["unlocked"]
    prof = client.get(f"/api/profiles/{p['id']}", headers=auth(p)).json
    assert prof["total_answered"] == 5 and prof["xp"] > 0


def test_mistakes_trigger_relance_and_are_recorded(app, client, make_profile):
    p = make_profile("Yanis")
    _, summary, relances = _play_etape(app, client, p, ETAPES[0], wrong={0, 1})
    assert relances == RELANCE_QUESTIONS and summary["penalties"] == 1
    assert summary["arrived"] and summary["stars"] == 2
    assert len(client.get(f"/api/profiles/{p['id']}/mistakes", headers=auth(p)).json) == 2
    # rejouer avec moins d'étoiles ne fait pas perdre le record
    _play_etape(app, client, p, ETAPES[0])
    _, summary, _ = _play_etape(app, client, p, ETAPES[0], wrong={0, 1})
    assert not summary["newRecord"]
    cat = client.get(f"/api/profiles/{p['id']}/metiers", headers=auth(p)).json
    assert _dev(cat)["missions"][0]["etapes"][0]["stars"] == 3


def test_abandoned_etape_is_not_saved(app, client, make_profile):
    p = make_profile("Lina")
    sid = _start(client, p, ETAPES[0]).json["sessionId"]
    q = client.post(f"/api/sessions/{sid}/next").json["question"]
    client.post(f"/api/sessions/{sid}/answer", json={"questionId": q["id"], "answer": _server_answer(app, sid)})
    summary = client.post(f"/api/sessions/{sid}/finish").json
    assert not summary["arrived"] and summary["stars"] == 0 and summary["next"] is None
    cat = client.get(f"/api/profiles/{p['id']}/metiers", headers=auth(p)).json
    assert not _dev(cat)["missions"][0]["etapes"][1]["unlocked"]


def test_new_stars_give_gold(app, client, make_profile):
    from app.pedagogy.shipyard import GOLD_PER_STAR
    p = make_profile("Inès")
    gold = lambda: client.get(f"/api/profiles/{p['id']}", headers=auth(p)).json["gold"]
    _, summary, _ = _play_etape(app, client, p, ETAPES[0], wrong={0, 1})  # 2 étoiles
    assert summary["gold"] == 2 * GOLD_PER_STAR and gold() == 2 * GOLD_PER_STAR
    _, summary, _ = _play_etape(app, client, p, ETAPES[0], wrong={0, 1})  # pas mieux : rien
    assert summary["gold"] == 0 and gold() == 2 * GOLD_PER_STAR
    _, summary, _ = _play_etape(app, client, p, ETAPES[0])  # la 3e étoile
    assert summary["gold"] == GOLD_PER_STAR and gold() == 3 * GOLD_PER_STAR


def test_finishing_an_island_recruits_a_crew_member(app, client, make_profile):
    from app.pedagogy.crew import CREW, RECRUIT_GOLD
    p = make_profile("Gaël")
    base = f"/api/profiles/{p['id']}"
    roster = client.get(f"{base}/equipage", headers=auth(p)).json
    assert len(roster) == 15 and not any(m["recruited"] for m in roster)
    me = next(m for m in roster if m["metier"] == DEV)
    assert me["done"] == 0 and me["total"] == len(ETAPES) and me["ile"]["unlocked"]
    for i, etape in enumerate(ETAPES):
        _, summary, _ = _play_etape(app, client, p, etape)
        last = i == len(ETAPES) - 1
        assert ("recrue" in summary) == last
    assert summary["recrue"]["metier"] == DEV and summary["recrue"]["nom"] == CREW[DEV][0]
    assert summary["recrue"]["gold"] == RECRUIT_GOLD
    prof = client.get(base, headers=auth(p)).json
    assert prof["crew"] == [{"metier": DEV, "icone": CREW[DEV][1]}]
    assert prof["gold"] == RECRUIT_GOLD + 3 * 2 * len(ETAPES)  # + 3 étoiles × 2 🪙 par étape
    roster = client.get(f"{base}/equipage", headers=auth(p)).json
    assert [m["metier"] for m in roster if m["recruited"]] == [DEV]
    # rejouer une étape ne recrute personne de plus
    _, summary, _ = _play_etape(app, client, p, ETAPES[0])
    assert "recrue" not in summary
