"""Missions métiers : format des campagnes, règles de la traversée, session complète via l'API."""
import tomllib

import pytest

from app.pedagogy import campaigns
from app.pedagogy.bank import BankError
from app.pedagogy.race import MAX_GAP, RELANCE_QUESTIONS, START_GAP, Race
from app.pedagogy.parcours import SHORT_ISLANDS, Parcours, new_order, questions_for
from tests.conftest import CLASSIC_ORDER, auth

DEV = "pecheur"      # l'île de départ des profils de ces tests
ORDER = [DEV] + [k for k in CLASSIC_ORDER if k != DEV]
# une île de départ est courte : sa première mission seulement, 3 questions par étape
ETAPES = [e.key for e in campaigns.METIERS[DEV].missions[0].etapes]
ALL_ETAPES = [e.key for _, e in campaigns.METIERS[DEV].etapes()]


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
        advanced = {s.id for s in metier.avances}  # elles remplacent des questions de l'étape au-delà de la 6e
        assert len(advanced) >= 4 and not used & advanced
        assert used | advanced == set(metier.situations), set(metier.situations) - used - advanced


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
    p = Parcours(ORDER, {})
    assert p.etape_unlocked(ETAPES[0])
    assert not p.etape_unlocked(ETAPES[1])
    assert Parcours(ORDER, {ETAPES[0]: 1}).etape_unlocked(ETAPES[1])
    assert not p.etape_unlocked("developpeur/inconnue/x")
    # la deuxième mission ne fait pas partie d'une île courte
    assert not Parcours(ORDER, dict.fromkeys(ETAPES, 3)).etape_unlocked(ALL_ETAPES[len(ETAPES)])


def test_islands_open_one_after_the_other():
    """Une île de départ au hasard ; chaque île terminée ouvre la suivante, et les îles s'allongent avec le voyage."""
    orders = {tuple(new_order({})) for _ in range(30)}
    assert all(sorted(o) == sorted(campaigns.METIERS) for o in orders)
    assert len({o[0] for o in orders}) > 1  # le départ change d'un profil à l'autre
    stars: dict[str, int] = {}
    p = Parcours(ORDER, stars)
    assert [k for k in ORDER if p.unlocked(k)] == [DEV] and p.current == DEV and p.start == DEV
    lengths = []
    for rank, key in enumerate(ORDER):
        p = Parcours(ORDER, stars)
        assert p.current == key and p.unlocked(key)
        assert not any(p.unlocked(k) for k in ORDER[rank + 1:])
        lengths.append((len(p.etapes(key)), p.questions(key)))
        for e in p.etapes(key):
            assert p.etape_unlocked(e.key)
            stars[e.key] = 1
        assert Parcours(ORDER, stars).done(key)
    p = Parcours(ORDER, stars)
    assert p.current is None and p.recruited() == ORDER and p.done_count == len(ORDER)
    # courtes d'abord, puis complètes ; 3 questions par étape au début, 5 à la fin
    assert [n for n, _ in lengths] == sorted(n for n, _ in lengths)
    assert lengths[0] == (len(ETAPES), 3) and lengths[-1][1] == 5
    assert all(n == len(list(campaigns.METIERS[k].etapes())) for k, (n, _) in zip(ORDER[SHORT_ISLANDS:], lengths[SHORT_ISLANDS:]))
    assert [questions_for(r) for r in range(len(ORDER))] == sorted(questions_for(r) for r in range(len(ORDER)))


def test_existing_profiles_keep_their_islands():
    """Un profil qui jouait avant le parcours garde ses îles terminées et commencées : elles passent devant."""
    done = {e: 3 for e in ALL_ETAPES}
    started = {e.key: 1 for e in campaigns.METIERS["boulanger"].missions[0].etapes[:1]}
    order = new_order(done | started)
    assert order[:2] == [DEV, "boulanger"]
    p = Parcours(order, done | started)
    assert p.done(DEV) and p.unlocked("boulanger") and p.current == "boulanger"


def test_islands_do_not_overlap():
    iles = [m.ile for m in campaigns.METIERS.values()]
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
    p = make_profile(order=ORDER, pseudo="Nora")
    if public:
        assert client.get(f"/api/profiles/{p['id']}/metiers").status_code == 403
    cat = client.get(f"/api/profiles/{p['id']}/metiers", headers=auth(p)).json
    # dans l'ordre du voyage du profil : seule l'île de départ est ouverte, avec sa première étape
    assert [m["key"] for m in cat] == ORDER
    for rank, metier in enumerate(cat):
        etapes = [e for m in metier["missions"] for e in m["etapes"]]
        ouverte = rank == 0
        assert metier["ile"]["unlocked"] == ouverte and metier["ile"]["nom"] and metier["ile"]["rang"] == rank
        assert metier["ile"]["courante"] == metier["ile"]["depart"] == ouverte and not metier["ile"]["terminee"]
        assert len(metier["missions"]) == (1 if rank < SHORT_ISLANDS else len(campaigns.METIERS[metier["key"]].missions))
        assert all(e["pnj"]["nom"] and e["contexte"] and e["questions"] == questions_for(rank) for e in etapes)
        assert [e["unlocked"] for e in etapes] == [ouverte] + [False] * (len(etapes) - 1), metier["key"]
    loin = next(m for m in cat if not m["ile"]["unlocked"])
    assert _start(client, p, loin["missions"][0]["etapes"][0]["key"]).status_code == 409
    assert _start(client, p, ETAPES[1]).status_code == 409
    assert _start(client, p, "developpeur/nulle-part/x").status_code == 404


def test_perfect_etape_gives_three_stars_and_unlocks_next(app, client, make_profile):
    p = make_profile(order=ORDER, pseudo="Malo")
    start, summary, relances = _play_etape(app, client, p, ETAPES[0])
    assert start["mission"]["contexte"] and start["mission"]["poursuivant"]["nom"]
    assert start["mission"]["ile"] == campaigns.METIERS[DEV].ile.as_dict()
    assert start["total"] == 3 and start["race"]["boat"] is None
    assert summary["arrived"] and summary["stars"] == 3 and relances == 0
    assert summary["next"] == ETAPES[1] and summary["newRecord"]
    cat = client.get(f"/api/profiles/{p['id']}/metiers", headers=auth(p)).json
    etapes = _dev(cat)["missions"][0]["etapes"]
    assert [e["stars"] for e in etapes] == [3, 0, 0] and etapes[1]["unlocked"]
    prof = client.get(f"/api/profiles/{p['id']}", headers=auth(p)).json
    assert prof["total_answered"] == 3 and prof["xp"] > 0


def test_mistakes_trigger_relance_and_are_recorded(app, client, make_profile):
    p = make_profile(order=ORDER, pseudo="Yanis")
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
    p = make_profile(order=ORDER, pseudo="Lina")
    sid = _start(client, p, ETAPES[0]).json["sessionId"]
    q = client.post(f"/api/sessions/{sid}/next").json["question"]
    client.post(f"/api/sessions/{sid}/answer", json={"questionId": q["id"], "answer": _server_answer(app, sid)})
    summary = client.post(f"/api/sessions/{sid}/finish").json
    assert not summary["arrived"] and summary["stars"] == 0 and summary["next"] is None
    cat = client.get(f"/api/profiles/{p['id']}/metiers", headers=auth(p)).json
    assert not _dev(cat)["missions"][0]["etapes"][1]["unlocked"]


def test_new_stars_give_gold(app, client, make_profile):
    from app.pedagogy.shipyard import GOLD_PER_STAR
    p = make_profile(order=ORDER, pseudo="Inès")
    gold = lambda: client.get(f"/api/profiles/{p['id']}", headers=auth(p)).json["gold"]
    _, summary, _ = _play_etape(app, client, p, ETAPES[0], wrong={0, 1})  # 2 étoiles
    assert summary["gold"] == 2 * GOLD_PER_STAR and gold() == 2 * GOLD_PER_STAR
    _, summary, _ = _play_etape(app, client, p, ETAPES[0], wrong={0, 1})  # pas mieux : rien
    assert summary["gold"] == 0 and gold() == 2 * GOLD_PER_STAR
    _, summary, _ = _play_etape(app, client, p, ETAPES[0])  # la 3e étoile
    assert summary["gold"] == GOLD_PER_STAR and gold() == 3 * GOLD_PER_STAR


def test_finishing_an_island_recruits_a_crew_member(app, client, make_profile):
    from app.pedagogy.crew import CREW, RECRUIT_GOLD
    p = make_profile(order=ORDER, pseudo="Gaël")
    base = f"/api/profiles/{p['id']}"
    roster = client.get(f"{base}/equipage", headers=auth(p)).json
    assert len(roster) == 15 and not any(m["recruited"] for m in roster)
    me = next(m for m in roster if m["metier"] == DEV)
    assert roster[0]["metier"] == DEV and len(roster) == len(ORDER)
    assert me["done"] == 0 and me["total"] == len(ETAPES) and me["ile"]["unlocked"]
    assert not any(m["ile"]["unlocked"] for m in roster[1:])
    assert roster[0]["ile"]["trouvee"] and not any(m["ile"]["trouvee"] or m["nom"] or m["metier"] for m in roster[1:])
    for i, etape in enumerate(ETAPES):
        _, summary, _ = _play_etape(app, client, p, etape)
        last = i == len(ETAPES) - 1
        assert ("recrue" in summary) == last
    assert summary["recrue"]["metier"] == DEV and summary["recrue"]["nom"] == CREW[DEV][0]
    assert summary["recrue"]["gold"] == RECRUIT_GOLD and summary["ileSuivante"]
    prof = client.get(base, headers=auth(p)).json
    assert prof["crew"] == [{"metier": DEV, "icone": CREW[DEV][1]}]
    assert prof["gold"] == RECRUIT_GOLD + 3 * 2 * len(ETAPES)  # + 3 étoiles × 2 🪙 par étape
    roster = client.get(f"{base}/equipage", headers=auth(p)).json
    assert [m["metier"] for m in roster if m["recruited"]] == [DEV]
    # l'île suivante du voyage est maintenant ouverte (elle était cachée dans le brouillard), et sa première étape
    assert roster[1]["ile"]["unlocked"] and not roster[2]["ile"]["unlocked"]
    assert roster[1]["ile"]["nom"] is None  # ouverte, mais pas encore trouvée
    hidden = next(m for m in client.get(f"{base}/metiers", headers=auth(p)).json if m["key"] == ORDER[1])
    assert hidden["ile"]["unlocked"] and not hidden["ile"]["trouvee"]
    client.put(f"{base}/monde", json={"x": 10, "y": 10, "dock": ORDER[1], "visited": [ORDER[1]]}, headers=auth(p))
    found = client.get(f"{base}/equipage", headers=auth(p)).json[1]
    assert found["ile"]["trouvee"] and found["ile"]["nom"] == campaigns.METIERS[ORDER[1]].ile.nom
    assert next(m for m in client.get(f"{base}/metiers", headers=auth(p)).json if m["key"] == ORDER[1])["ile"]["trouvee"]
    nxt = next(m for m in client.get(f"{base}/metiers", headers=auth(p)).json if m["key"] == ORDER[1])
    assert nxt["ile"]["courante"] and nxt["missions"][0]["etapes"][0]["unlocked"]
    # rejouer une étape ne recrute personne de plus
    _, summary, _ = _play_etape(app, client, p, ETAPES[0])
    assert "recrue" not in summary


def test_order_is_drawn_once_and_kept(app, client, make_profile):
    """Sans ordre enregistré (nouveau profil, ou profil d'avant le parcours), il est tiré une fois puis gardé ;
    une île ajoutée plus tard se range à la fin du voyage."""
    from tests.conftest import set_order
    p = make_profile(order=ORDER, pseudo="Rémi")
    url, h = f"/api/profiles/{p['id']}/metiers", auth(p)
    db = app.extensions["pvpmaths"]["db"]
    db.execute("UPDATE profiles SET island_order = NULL WHERE id = ?", (p["id"],))
    first = [m["key"] for m in client.get(url, headers=h).json]
    assert sorted(first) == sorted(campaigns.METIERS) and [m["key"] for m in client.get(url, headers=h).json] == first
    set_order(app, p["id"], ORDER[:-1] + ["disparue"])
    again = [m["key"] for m in client.get(url, headers=h).json]
    assert again == ORDER
    assert "island_order" not in client.get(f"/api/profiles/{p['id']}", headers=h).json


def test_advanced_player_gets_advanced_situations(app, client, make_profile):
    """Au-delà de la 6e dans une notion, les questions de l'étape laissent la place aux situations avancées du métier."""
    from app.pedagogy.adaptive import SkillState
    from app.pedagogy.generators import SKILLS
    p = make_profile(order=ORDER, pseudo="Lina")
    repo = app.extensions["pvpmaths"]["sessions"].repo
    for key in SKILLS:
        repo.save_skill_state(p["id"], key, SkillState(level=8))
    s = _start(client, p, ETAPES[0])
    sid = s.json["sessionId"]
    advanced = {a.id for a in campaigns.METIERS[DEV].avances}
    seen = []
    for _ in range(3):
        client.post(f"/api/sessions/{sid}/next")
        q = app.extensions["pvpmaths"]["sessions"]._sessions[sid].question
        seen.append(q.template)
        client.post(f"/api/sessions/{sid}/answer", json={"questionId": q.id, "answer": _server_answer(app, sid)})
    assert seen and all(t in advanced for t in seen) and len(set(seen)) == len(seen)


def test_advanced_situations_are_also_in_the_bank():
    """Hors de l'aventure aussi : entraînement à partir de la 5e, thème « Métiers », cahier d'erreurs."""
    import random
    from app.pedagogy import bank, spaced
    from app.pedagogy.questions import pick_question
    advanced = [s for s in bank.BANK if s.theme == bank.METIERS_THEME]
    assert len(advanced) == sum(len(m.avances) for m in campaigns.METIERS.values()) == 60
    assert {"key": "metiers", "label": "Métiers", "icon": "🧑‍🔧", "count": 60} in bank.themes_catalog()
    rng = random.Random(5)
    themes = {pick_question("proportion", 7, rng).theme for _ in range(200)}
    assert bank.METIERS_THEME in themes and None in themes  # situations des métiers et calculs mêlés
    assert all(pick_question("proportion", 3, rng).theme != bank.METIERS_THEME for _ in range(200))
    q = pick_question("proportion", 7, rng, theme=bank.METIERS_THEME, mode="bank")
    again = spaced.twin(q, 1, rng)  # une erreur revient avec d'autres nombres
    assert again.template == q.template and again.id != q.id
