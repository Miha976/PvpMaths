"""Lire et écrire les questions, leurs versions et leurs sources."""
from __future__ import annotations

import re
import unicodedata
from datetime import date
from typing import Any

from contenu import MATIERES, Banque, Question, Source, controler, problemes, problemes_source

from .auth import RANGS
from .erreurs import Refus

EN_COURS = "('brouillon', 'a_relire', 'relue')"
VERSION = """SELECT v.*, COALESCE((SELECT json_agg(json_build_object('id', m.id, 'nom', m.nom) ORDER BY m.nom)
                FROM contenu.version_auteur a JOIN contenu.membre m ON m.id = a.membre_id WHERE a.version_id = v.id), '[]') AS auteurs
             FROM contenu.version v"""
CONFLIT = "Quelqu'un d'autre a modifié cette fiche entre-temps. Recharge la page pour voir sa version."


def _slug(texte: str, taille: int) -> str:
    sans_accent = unicodedata.normalize("NFKD", texte).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", sans_accent).strip("-")[:taille].strip("-")


def _jour(v: Any, nom: str) -> date | None:
    if v in (None, ""):
        return None
    try:
        return date.fromisoformat(v)
    except (TypeError, ValueError):
        raise Refus(f"{nom} : date illisible.") from None


def _texte(data: dict, cle: str, maxi: int = 1000) -> str:
    v = data.get(cle) or ""
    if not isinstance(v, str) or len(v) > maxi or "\0" in v:
        raise Refus(f"{cle} : texte attendu, {maxi} caractères au plus.")
    return v.strip()


def champs(data: Any) -> dict[str, Any]:
    """Ce qu'on a saisi. Un brouillon peut être incomplet ; les règles du jeu sont vérifiées à l'envoi en relecture."""
    if not isinstance(data, dict):
        raise Refus("Demande illisible.")
    choix = data.get("choix") or []
    if not isinstance(choix, list) or len(choix) > 30:
        raise Refus("choix : une liste est attendue, 30 au plus.")
    niveau = data.get("niveau", 2)
    if type(niveau) is not int or niveau not in (1, 2, 3):
        raise Refus("niveau attendu : 1, 2 ou 3.")
    return {"niveau": niveau, "enonce": _texte(data, "question"), "choix": [_texte({"choix": c}, "choix") for c in choix],
            "explication": _texte(data, "explication", 2000), "source": _texte(data, "source") or None,
            "jusqu_au": _jour(data.get("jusqu_au"), "jusqu_au")}


def version_json(v: dict | None) -> dict | None:
    return v and {"numero": v["numero"], "niveau": v["niveau"], "question": v["enonce"], "choix": v["choix"],
                  "explication": v["explication"], "source": v["source"],
                  "jusqu_au": v["jusqu_au"] and v["jusqu_au"].isoformat(), "etat": v["etat"], "reprise": v["reprise"],
                  "revision": v["revision"], "maj_le": v["maj_le"].isoformat(), "auteurs": v["auteurs"]}


def _fiche(q: dict, versions: list[dict]) -> dict:
    en_jeu = next((v for v in versions if v["etat"] == "publiee"), None)
    en_cours = next((v for v in versions if v["etat"] in ("brouillon", "a_relire", "relue")), None)
    return {"id": q["id"], "matiere": q["matiere"], "retiree": q["retiree_le"] is not None,
            "en_jeu": version_json(en_jeu), "en_cours": version_json(en_cours)}


def liste(c) -> list[dict]:
    par_question: dict[str, list[dict]] = {}
    for v in c.execute(f"{VERSION} WHERE v.etat <> 'remplacee'"):
        par_question.setdefault(v["question_id"], []).append(v)
    return [_fiche(q, par_question.get(q["id"], [])) for q in c.execute("SELECT * FROM contenu.question ORDER BY ordre")]


def fiche(c, qid: str) -> dict:
    q = c.execute("SELECT * FROM contenu.question WHERE id = %s", (qid,)).fetchone()
    if not q:
        raise Refus("Cette question n'existe pas.", 404)
    versions = c.execute(f"{VERSION} WHERE v.question_id = %s ORDER BY v.numero DESC", (qid,)).fetchall()
    return _fiche(q, versions) | {"historique": [version_json(v) for v in versions]}


def _sources(c) -> dict[str, Source]:
    return {s["cle"]: Source(s["cle"], s["titre"], s["url"], s["verifie"])
            for s in c.execute("SELECT * FROM contenu.source ORDER BY cle")}


def controle(c, qid: str, matiere: str, v: dict[str, Any]) -> list[str]:
    """Ce qui empêche cette question d'entrer dans le jeu."""
    q = Question(qid or "nouvelle", matiere, v["niveau"], v["enonce"], tuple(v["choix"]), v["explication"], v["source"], v["jusqu_au"])
    out = problemes(q, _sources(c))
    if v["source"] is None:
        out = [p if not p.startswith("source inconnue") else "source à choisir" for p in out]
    if v["enonce"] and c.execute("""SELECT 1 FROM contenu.version v JOIN contenu.question q ON q.id = v.question_id
            WHERE lower(v.enonce) = lower(%s) AND v.question_id <> %s AND v.etat <> 'remplacee' AND q.retiree_le IS NULL""",
                                 (v["enonce"], qid)).fetchone():
        out.append("cette question existe déjà")
    if v["jusqu_au"] and v["jusqu_au"] < date.today():
        out.append("la date de fin est déjà passée")
    return out


def _source_connue(c, cle: str | None) -> None:
    if cle and not c.execute("SELECT 1 FROM contenu.source WHERE cle = %s", (cle,)).fetchone():
        raise Refus("Cette source n'existe pas.")


def _ajouter(c, qid: str, numero: int, v: dict, membre: dict) -> None:
    vid = c.execute("""INSERT INTO contenu.version (question_id, numero, niveau, enonce, choix, explication, source, jusqu_au, etat)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, 'brouillon') RETURNING id""",
                    (qid, numero, v["niveau"], v["enonce"], v["choix"], v["explication"], v["source"], v["jusqu_au"])).fetchone()["id"]
    c.execute("INSERT INTO contenu.version_auteur VALUES (%s, %s)", (vid, membre["id"]))


def creer(c, matiere: Any, v: dict, membre: dict) -> str:
    if matiere not in MATIERES:
        raise Refus("Choisis une matière.")
    if not v["enonce"]:
        raise Refus("Écris au moins la question avant d'enregistrer.")
    _source_connue(c, v["source"])
    racine = f"{matiere[:3]}-{_slug(v['enonce'], 45) or 'question'}"
    qid, n = racine, 1
    # les questions retirées restent dans la table : leur identifiant n'est donc jamais repris
    while not c.execute("INSERT INTO contenu.question (id, matiere) VALUES (%s, %s) ON CONFLICT DO NOTHING RETURNING id",
                        (qid, matiere)).fetchone():
        n += 1
        qid = f"{racine}-{n}"
    _ajouter(c, qid, 1, v, membre)
    return qid


def _verrou(c, qid: str) -> dict:
    """Bloque la question le temps de la transaction, et rend sa version en cours."""
    q = c.execute("SELECT * FROM contenu.question WHERE id = %s FOR UPDATE", (qid,)).fetchone()
    if not q:
        raise Refus("Cette question n'existe pas.", 404)
    if q["retiree_le"]:
        raise Refus("Cette question est retirée du jeu.", 409)
    return q


def _en_cours(c, qid: str) -> dict | None:
    return c.execute(f"{VERSION} WHERE v.question_id = %s AND v.etat IN {EN_COURS}", (qid,)).fetchone()


def _peut_modifier(v: dict, membre: dict) -> None:
    if membre["role"] == "auteur" and membre["id"] not in [a["id"] for a in v["auteurs"]]:
        raise Refus("Ce brouillon est à quelqu'un d'autre. Un relecteur ou un admin peut le modifier.", 403)


def enregistrer(c, qid: str, v: dict, revision: Any, membre: dict) -> None:
    """Enregistre le brouillon ; s'il n'y en a pas, en ouvre un à partir de la version en jeu."""
    _verrou(c, qid)
    _source_connue(c, v["source"])
    cours = _en_cours(c, qid)
    if cours is None:
        en_jeu = c.execute("SELECT * FROM contenu.version WHERE question_id = %s AND etat = 'publiee'", (qid,)).fetchone()
        if en_jeu is None or revision != en_jeu["revision"]:
            raise Refus(CONFLIT, 409)
        numero = c.execute("SELECT max(numero) + 1 AS n FROM contenu.version WHERE question_id = %s", (qid,)).fetchone()["n"]
        return _ajouter(c, qid, numero, v, membre)
    _peut_modifier(cours, membre)
    if revision != cours["revision"]:
        raise Refus(CONFLIT, 409)
    # toute modification renvoie en brouillon : une relecture ne vaut que pour le texte relu
    c.execute("""UPDATE contenu.version SET niveau = %s, enonce = %s, choix = %s, explication = %s, source = %s, jusqu_au = %s,
                 etat = 'brouillon', revision = revision + 1, maj_le = now() WHERE id = %s""",
              (v["niveau"], v["enonce"], v["choix"], v["explication"], v["source"], v["jusqu_au"], cours["id"]))
    c.execute("INSERT INTO contenu.version_auteur VALUES (%s, %s) ON CONFLICT DO NOTHING", (cours["id"], membre["id"]))


def soumettre(c, qid: str, revision: Any, membre: dict) -> None:
    q = _verrou(c, qid)
    v = _en_cours(c, qid)
    if v is None or v["etat"] != "brouillon" or v["revision"] != revision:
        raise Refus(CONFLIT, 409)
    _peut_modifier(v, membre)
    if out := controle(c, qid, q["matiere"], v):
        raise Refus("Il reste des points à corriger avant la relecture.", 400, out)
    c.execute("UPDATE contenu.version SET etat = 'a_relire', revision = revision + 1, maj_le = now() WHERE id = %s", (v["id"],))


def abandonner(c, qid: str, revision: Any, membre: dict) -> bool:
    """Supprime le brouillon. Vrai s'il reste une question (elle était déjà en jeu)."""
    _verrou(c, qid)
    v = _en_cours(c, qid)
    if v is None or v["revision"] != revision:
        raise Refus(CONFLIT, 409)
    _peut_modifier(v, membre)
    c.execute("DELETE FROM contenu.version WHERE id = %s", (v["id"],))
    reste = c.execute("SELECT 1 FROM contenu.version WHERE question_id = %s", (qid,)).fetchone()
    if not reste:   # jamais entrée dans le jeu : son identifiant peut resservir
        c.execute("DELETE FROM contenu.question WHERE id = %s", (qid,))
    return bool(reste)


# ---------------------------------------------------------------- sources
def sources(c) -> list[dict]:
    return [s | {"verifie": s["verifie"].isoformat()} for s in c.execute("""
        SELECT s.*, (SELECT count(DISTINCT v.question_id) FROM contenu.version v
                     WHERE v.source = s.cle AND v.etat <> 'remplacee') AS questions
        FROM contenu.source s ORDER BY lower(s.titre)""")]


def enregistrer_source(c, data: Any, cle: str | None = None) -> str:
    if not isinstance(data, dict):
        raise Refus("Demande illisible.")
    titre, url, lecture = _texte(data, "titre", 200), _texte(data, "url", 500), data.get("lecture")
    if lecture not in ("inconnue", "extrait", "entiere"):
        raise Refus("Indique comment la page a été lue.")
    verifie = _jour(data.get("verifie"), "Date de vérification")
    if verifie and verifie > date.today():
        raise Refus("La date de vérification est dans le futur.")
    racine = cle or _slug(titre, 40) or "source"
    if out := problemes_source(Source(racine, titre, url, verifie)):  # type: ignore[arg-type]
        raise Refus("La source est incomplète.", 400, out)
    if cle:
        if not c.execute("""UPDATE contenu.source SET titre = %s, url = %s, verifie = %s, lecture = %s, revision = revision + 1
                            WHERE cle = %s AND revision = %s RETURNING cle""",
                         (titre, url, verifie, lecture, cle, data.get("revision") if type(data.get("revision")) is int else -1)).fetchone():
            raise Refus(CONFLIT, 409)
        return cle
    if deja := c.execute("SELECT titre FROM contenu.source WHERE url = %s", (url,)).fetchone():
        raise Refus(f"Cette adresse est déjà enregistrée : « {deja['titre']} ».", 409)
    cle, n = racine, 1
    while not c.execute("""INSERT INTO contenu.source (cle, titre, url, verifie, lecture) VALUES (%s, %s, %s, %s, %s)
                           ON CONFLICT DO NOTHING RETURNING cle""", (cle, titre, url, verifie, lecture)).fetchone():
        n += 1
        cle = f"{racine}-{n}"
    return cle


# ---------------------------------------------------------------- membres
def membres(c) -> list[dict]:
    return c.execute("SELECT id, email, nom, role, actif FROM contenu.membre ORDER BY lower(nom)").fetchall()


def enregistrer_membre(c, data: Any, mid: int | None = None) -> None:
    if not isinstance(data, dict):
        raise Refus("Demande illisible.")
    nom, role = _texte(data, "nom", 60), data.get("role")
    if not nom or role not in RANGS:
        raise Refus("Il faut un nom et un rôle.")
    if mid is None:
        email = _texte(data, "email", 200).lower()
        if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
            raise Refus("Adresse e-mail invalide.")
        if not c.execute("""INSERT INTO contenu.membre (email, nom, role) VALUES (%s, %s, %s)
                            ON CONFLICT DO NOTHING RETURNING id""", (email, nom, role)).fetchone():
            raise Refus("Cette adresse est déjà invitée.", 409)
        return
    # deux admins qui se retirent leurs droits en même temps ne doivent pas laisser l'outil sans admin
    c.execute("LOCK TABLE contenu.membre IN SHARE ROW EXCLUSIVE MODE")
    if not c.execute("UPDATE contenu.membre SET nom = %s, role = %s, actif = %s WHERE id = %s RETURNING id",
                     (nom, role, data.get("actif") is not False, mid)).fetchone():
        raise Refus("Ce membre n'existe pas.", 404)
    if not c.execute("SELECT 1 FROM contenu.membre WHERE role = 'admin' AND actif").fetchone():
        raise Refus("Il faut garder au moins un admin.", 409)


# ---------------------------------------------------------------- reprise des questions du jeu
def reprendre(c, banque: Banque) -> int:
    """Copie les questions du jeu, avec leurs identifiants. Relançable : ce qui est déjà là n'est pas touché."""
    controler(banque)
    for s in banque.sources.values():
        c.execute("INSERT INTO contenu.source (cle, titre, url, verifie) VALUES (%s, %s, %s, %s) ON CONFLICT DO NOTHING",
                  (s.cle, s.titre, s.url, s.verifie))
    n = 0
    for q in banque.questions:
        if c.execute("INSERT INTO contenu.question (id, matiere) VALUES (%s, %s) ON CONFLICT DO NOTHING RETURNING id",
                     (q.id, q.matiere)).fetchone():
            n += 1
            c.execute("""INSERT INTO contenu.version (question_id, numero, niveau, enonce, choix, explication, source, jusqu_au, etat, reprise)
                         VALUES (%s, 1, %s, %s, %s, %s, %s, %s, 'publiee', TRUE)""",
                      (q.id, q.niveau, q.question, list(q.choix), q.explication, q.source, q.jusqu_au))
    return n


def banque_en_jeu(c) -> Banque:
    """Les questions actuellement en jeu, au format du jeu."""
    questions = tuple(Question(r["question_id"], r["matiere"], r["niveau"], r["enonce"], tuple(r["choix"]), r["explication"],
                               r["source"], r["jusqu_au"])
                      for r in c.execute("""SELECT v.*, q.matiere FROM contenu.version v JOIN contenu.question q ON q.id = v.question_id
                                            WHERE v.etat = 'publiee' AND q.retiree_le IS NULL ORDER BY q.ordre"""))
    utiles = {q.source for q in questions}
    return Banque(questions, {cle: s for cle, s in _sources(c).items() if cle in utiles})
