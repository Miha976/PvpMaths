"""Accès aux données (profils, progression, erreurs, historique)."""
from __future__ import annotations

import hashlib
import hmac
import json
import random
import re
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

from .db import Database, now_iso
from .challenges import ChallengeMixin
from .expeditions import ExpeditionMixin
from .puzzles import PuzzleMixin
from .friends import FriendsMixin
from werkzeug.security import check_password_hash, generate_password_hash

from .pedagogy import crew, report, shipyard, spaced, wrecks
from .pedagogy.campaigns import METIERS
from .pedagogy.parcours import Parcours, new_order
from .pedagogy.adaptive import SkillState, player_level
from .pedagogy import culture
from .pedagogy.generators import SKILLS, Question, clamp_level, level_bounds, open_skills

PSEUDO_RE = re.compile(r"^[\w\-\. ]{2,20}$", re.UNICODE)
AVATARS = ["🦊", "🐼", "🐯", "🐸", "🐙", "🦁", "🐢", "🦄", "🐬", "🦉", "🐝", "🚀"]
# alphabet sans caractères ambigus (0/O, 1/I/L) : le jeton peut être recopié à la main
TOKEN_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
TOKEN_LENGTH = 12  # ≈ 59 bits d'entropie


def new_token() -> str:
    return "".join(secrets.choice(TOKEN_ALPHABET) for _ in range(TOKEN_LENGTH))


def hash_token(token: str) -> str:
    normalized = re.sub(r"[^A-Z0-9]", "", (token or "").upper())
    return hashlib.sha256(normalized.encode()).hexdigest()


def merge_explored(a: str, b: str) -> str:
    """Carte explorée : une suite de chiffres hexadécimaux, 1 bit par case ; on garde l'union des deux."""
    n = max(len(a), len(b))
    a, b = a.ljust(n, "0"), b.ljust(n, "0")
    return "".join(f"{int(x, 16) | int(y, 16):x}" for x, y in zip(a, b))


# une erreur à revoir aujourd'hui : pas encore maîtrisée, et sa date de révision est passée (ou jamais fixée)
DUE = "resolved_at IS NULL AND (due_at IS NULL OR due_at <= ?)"


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _when(value: str) -> datetime:
    return datetime.strptime(value[:19], "%Y-%m-%dT%H:%M:%S").replace(tzinfo=timezone.utc)


class PinError(ValueError):
    status = 403


class PinWrong(PinError):
    pass


class PinLocked(PinError):
    status = 429


class PinRequired(PinError):
    status = 428


class ValidationError(ValueError):
    pass


class Repository(FriendsMixin, ChallengeMixin, ExpeditionMixin, PuzzleMixin):
    """`public=True` : serveur en ligne. Les profils sont privés : seul l'appareil qui détient
    le jeton du profil peut le lire ou l'utiliser, et aucune liste n'est exposée.
    `public=False` : serveur de la maison, réseau de confiance, comportement de la v1."""

    def __init__(self, db: Database, public: bool = False):
        self.db = db
        self.public = public

    # ------------------------------------------------------------------ profils
    def create_profile(self, pseudo: str, avatar: str | None = None) -> dict[str, Any]:
        pseudo = (pseudo or "").strip()
        if not PSEUDO_RE.match(pseudo):
            raise ValidationError("Le pseudo doit faire entre 2 et 20 caractères (lettres, chiffres, espaces, - _ .)")
        # à la maison les pseudos sont uniques ; en ligne, deux « Léa » peuvent coexister
        if not self.public and self.db.one("SELECT id FROM profiles WHERE lower(pseudo) = lower(?)", (pseudo,)):
            raise ValidationError("Ce pseudo est déjà pris.")
        avatar = avatar if avatar in AVATARS else AVATARS[0]
        token = new_token()
        pid = self.db.insert(
            "INSERT INTO profiles (pseudo, avatar, token_hash, created_at) VALUES (?, ?, ?, ?)",
            (pseudo, avatar, hash_token(token), now_iso()))
        profile = self.get_profile(pid)
        profile["token"] = token  # renvoyé une seule fois, jamais stocké en clair
        return profile

    def check_token(self, pid: int, token: str | None) -> bool:
        if not self.public:
            return self.profile_exists(pid)
        row = self.db.one("SELECT token_hash FROM profiles WHERE id = ?", (pid,))
        if not row or not row["token_hash"] or not token:
            return False
        return hmac.compare_digest(row["token_hash"], hash_token(token))

    def list_profiles(self) -> list[dict[str, Any]]:
        if self.public:
            return []
        rows = self.db.query("SELECT id, pseudo, avatar, xp FROM profiles ORDER BY pseudo")
        return [{**dict(r), **player_level(r["xp"])} for r in rows]

    def profile_exists(self, pid: int) -> bool:
        return self.db.one("SELECT 1 FROM profiles WHERE id = ?", (pid,)) is not None

    def get_basic(self, pid: int) -> dict[str, Any] | None:
        row = self.db.one("SELECT id, pseudo, avatar FROM profiles WHERE id = ?", (pid,))
        return dict(row) if row else None

    def update_profile(self, pid: int, avatar: str | None) -> dict[str, Any] | None:
        if avatar in AVATARS:
            self.db.execute("UPDATE profiles SET avatar = ? WHERE id = ?", (avatar, pid))
        return self.get_profile(pid)

    def delete_profile(self, pid: int) -> None:
        self.db.execute("DELETE FROM profiles WHERE id = ?", (pid,))

    def get_profile(self, pid: int) -> dict[str, Any] | None:
        row = self.db.one("SELECT * FROM profiles WHERE id = ?", (pid,))
        if not row:
            return None
        profile = dict(row)
        for secret in ("token_hash", "parent_pin", "parent_fails", "parent_locked", "parent_reset"):
            profile.pop(secret, None)
        profile.pop("recent_templates", None)
        profile.pop("island_order", None)
        profile["placed"] = bool(profile.pop("placed_at", None))  # test de placement fait
        boat = self.get_boat(pid)
        profile["boat"], profile["owned"], profile["boat_paint"] = boat["look"], boat["owned"], boat["paint"]
        # l'équipage à bord (du premier recruté au dernier : l'ordre des îles)
        profile["crew"] = [{"metier": k, "icone": crew.CREW[k][1]} for k in crew.recruited(self.parcours(pid))]
        skills: list[dict[str, Any]] = []
        mayotte: list[dict[str, Any]] = []
        states = {key: self.get_skill_state(pid, key) for key in [*SKILLS, *culture.SUBJECTS]}
        opened = set(open_skills(lambda k: states[k].level))
        for key, skill in [*SKILLS.items(), *culture.SUBJECTS.items()]:
            st = states[key]
            if key in SKILLS and key not in opened and not st.answered:
                continue  # notion du collège encore loin du niveau du joueur
            (mayotte if key in culture.SUBJECTS else skills).append({
                "key": key, "label": skill.label, "icon": skill.icon,
                "level": st.level, "mastered": st.mastered,
                "answered": st.answered, "correct": st.correct,
                "accuracy": round(100 * st.correct / st.answered) if st.answered else None,
            })
        open_mistakes = self.db.one(
            f"SELECT COUNT(*) c FROM mistakes WHERE profile_id = ? AND {DUE}", (pid, now_iso()))["c"]
        waiting_mistakes = self.db.one(
            "SELECT COUNT(*) c FROM mistakes WHERE profile_id = ? AND resolved_at IS NULL AND due_at > ?", (pid, now_iso()))["c"]
        resolved = self.db.one(
            "SELECT COUNT(*) c FROM mistakes WHERE profile_id = ? AND resolved_at IS NOT NULL", (pid,))["c"]
        cutoff = (datetime.now(timezone.utc) - timedelta(days=13)).strftime("%Y-%m-%d")
        history = [dict(r) for r in self.db.query(
            """SELECT substr(created_at, 1, 10) AS day, SUM(answered) answered, SUM(correct) correct
               FROM activity WHERE profile_id = ? AND created_at >= ?
               GROUP BY day ORDER BY day""", (pid, cutoff))]
        totals = self.db.one(
            "SELECT COALESCE(SUM(answered),0) a, COALESCE(SUM(correct),0) c FROM activity WHERE profile_id = ?",
            (pid,))
        profile.update(player_level(profile["xp"]))
        profile["skills"] = skills
        profile["mayotte"] = mayotte
        profile["stars"] = sum(s["mastered"] for s in skills + mayotte)
        profile["open_mistakes"] = open_mistakes          # à revoir aujourd'hui
        profile["waiting_mistakes"] = waiting_mistakes    # bien revues, elles reviendront plus tard
        profile["history"] = history
        profile["total_answered"], profile["total_correct"] = totals["a"], totals["c"]
        profile["daily_best"] = best_streak(self.daily_days(pid))
        profile["ile_oubliee"] = bool(self.db.one(
            "SELECT 1 AS ok FROM enigma_progress WHERE profile_id = ? AND enigme = 'ile-oubliee' AND solved_at IS NOT NULL",
            (pid,)))
        profile["badges"] = self._badges(profile, resolved)
        return profile

    @staticmethod
    def _badges(p: dict[str, Any], resolved: int) -> list[dict[str, Any]]:
        rules = [
            ("first", "🌱", "Premier pas", "Répondre à une première question", p["total_answered"] >= 1),
            ("hundred", "💯", "Centurion", "100 bonnes réponses", p["total_correct"] >= 100),
            ("streak10", "🔥", "En feu", "10 bonnes réponses d'affilée", p["best_streak"] >= 10),
            ("flash", "⚡", "Éclair", "20 points au défi chrono", p["chrono_best"] >= 20),
            ("duel", "⚔️", "Duelliste", "Gagner un duel", p["duels_won"] >= 1),
            ("champion", "🏆", "Champion", "Gagner 10 duels", p["duels_won"] >= 10),
            ("stars", "⭐", "Étoile montante", "Gagner 5 étoiles", p["stars"] >= 5),
            ("expert", "🎓", "Expert", "Maîtriser une compétence (5 étoiles)",
             any(s["mastered"] >= 5 for s in p["skills"])),
            ("clean", "📒", "Cahier propre", "Corriger 10 erreurs", resolved >= 10),
            ("daily3", "🍾", "Marin fidèle", "Relever le défi du jour 3 jours de suite", p["daily_best"] >= 3),
            ("daily7", "🧭", "Loup de mer", "Relever le défi du jour 7 jours de suite", p["daily_best"] >= 7),
            ("daily30", "🏴‍☠️", "Capitaine", "Relever le défi du jour 30 jours de suite", p["daily_best"] >= 30),
            ("retrouvailles", "🏝️", "Retrouvailles", "Aborder l'Île Oubliée et apprendre son nom", p.get("ile_oubliee", False)),
        ]
        return [{"key": k, "icon": i, "label": l, "description": d, "earned": bool(e)} for k, i, l, d, e in rules]

    def add_xp(self, pid: int, xp: int) -> None:
        self.db.execute("UPDATE profiles SET xp = xp + ? WHERE id = ?", (xp, pid))

    def update_best_streak(self, pid: int, streak: int) -> None:
        self.db.execute("UPDATE profiles SET best_streak = ? WHERE id = ? AND best_streak < ?", (streak, pid, streak))

    def update_chrono_best(self, pid: int, score: int) -> bool:
        row = self.db.one("SELECT chrono_best FROM profiles WHERE id = ?", (pid,))
        if row and score > row["chrono_best"]:
            self.db.execute("UPDATE profiles SET chrono_best = ? WHERE id = ?", (score, pid))
            return True
        return False

    def record_duel(self, pid: int, won: bool) -> None:
        self.db.execute(
            "UPDATE profiles SET duels_played = duels_played + 1, duels_won = duels_won + ? WHERE id = ?",
            (1 if won else 0, pid))

    # ------------------------------------------------- situations déjà vues
    CULTURE_MAX = 1000  # le stock est fini : on retient toutes les questions de culture déjà vues
    RECENT_MAX = 80  # ≈ 8 séances d'entraînement sans revoir la même situation

    def recent_templates(self, pid: int) -> list[str]:
        row = self.db.one("SELECT recent_templates FROM profiles WHERE id = ?", (pid,))
        try:
            return json.loads(row["recent_templates"]) if row and row["recent_templates"] else []
        except ValueError:
            return []

    def remember_template(self, pid: int, template: str) -> None:
        recent = [t for t in self.recent_templates(pid) if t != template] + [template]
        facts = [t for t in recent if t.startswith(culture.PREFIX)][-self.CULTURE_MAX:]
        maths = [t for t in recent if not t.startswith(culture.PREFIX)][-self.RECENT_MAX:]
        self.db.execute("UPDATE profiles SET recent_templates = ? WHERE id = ?", (json.dumps(facts + maths), pid))

    # -------------------------------------------------------------- progression
    def get_skill_state(self, pid: int, skill: str) -> SkillState:
        row = self.db.one("SELECT * FROM skill_progress WHERE profile_id = ? AND skill = ?", (pid, skill))
        if not row:
            return SkillState(level=max(1, level_bounds(skill)[0]))
        return SkillState(row["level"], row["streak"], row["recent"], row["answered"], row["correct"], row["mastered"])

    def apply_placement(self, pid: int, level: int) -> None:
        """Test de placement : chaque notion de maths qui sait poser ce niveau y démarre (la progression gardée :
        réponses, étoiles). Les notions dont le niveau minimal est plus haut restent comme elles sont."""
        for key in SKILLS:
            lo, _hi = level_bounds(key)
            if level < lo:
                continue
            st = self.get_skill_state(pid, key)
            st.level, st.streak, st.recent = clamp_level(key, level), 0, ""
            self.save_skill_state(pid, key, st)
        self.db.execute("UPDATE profiles SET placed_at = ? WHERE id = ?", (now_iso(), pid))

    def save_skill_state(self, pid: int, skill: str, st: SkillState) -> None:
        self.db.execute(
            """INSERT INTO skill_progress (profile_id, skill, level, streak, recent, answered, correct, mastered)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT(profile_id, skill) DO UPDATE SET
                 level=excluded.level, streak=excluded.streak, recent=excluded.recent,
                 answered=excluded.answered, correct=excluded.correct, mastered=excluded.mastered""",
            (pid, skill, st.level, st.streak, st.recent, st.answered, st.correct, st.mastered))

    # ---------------------------------------------------------- cahier d'erreurs
    def add_mistake(self, pid: int, q: Question, given: Any) -> None:
        self.db.execute(
            "INSERT INTO mistakes (profile_id, skill, level, question_json, given_answer, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            (pid, q.skill, q.level, json.dumps(q.to_dict(), ensure_ascii=False),
             None if given is None else str(given), now_iso()))

    def open_mistakes(self, pid: int, limit: int = 20) -> list[tuple[int, Question]]:
        """Les erreurs à revoir aujourd'hui (les révisions espacées : voir spaced.py), les plus en retard d'abord."""
        rows = self.db.query(
            f"""SELECT id, question_json FROM mistakes WHERE profile_id = ? AND {DUE}
                ORDER BY COALESCE(due_at, created_at), id LIMIT ?""", (pid, now_iso(), limit))
        found = [(r["id"], Question.from_dict(json.loads(r["question_json"]))) for r in rows]
        return [(i, q) for i, q in found if not culture.retired(q)]

    def all_mistakes(self, pid: int, limit: int = 100) -> list[dict[str, Any]]:
        """Tout le cahier : à revoir maintenant, ou plus tard (date de la prochaine révision)."""
        now = now_iso()
        rows = self.db.query(
            """SELECT id, question_json, box, due_at FROM mistakes WHERE profile_id = ? AND resolved_at IS NULL
               ORDER BY COALESCE(due_at, created_at), id LIMIT ?""", (pid, limit))
        out = []
        for r in rows:
            q = Question.from_dict(json.loads(r["question_json"]))
            due = r["due_at"] is None or r["due_at"] <= now
            out.append({"id": r["id"], "skill": q.skill, "level": q.level, "prompt": q.prompt, "box": r["box"],
                        "due": due, "dueAt": None if due else r["due_at"] + "Z"})
        return out

    def get_mistake(self, pid: int, mistake_id: int) -> tuple[Question, int] | None:
        """Une erreur de ce profil à revoir aujourd'hui, avec sa boîte (None sinon)."""
        row = self.db.one(f"SELECT question_json, box FROM mistakes WHERE id = ? AND profile_id = ? AND {DUE}",
                          (mistake_id, pid, now_iso()))
        return (Question.from_dict(json.loads(row["question_json"])), row["box"]) if row else None

    def mistake_box(self, mistake_id: int) -> int:
        row = self.db.one("SELECT box FROM mistakes WHERE id = ?", (mistake_id,))
        return row["box"] if row else 0

    def review_mistake(self, mistake_id: int, correct: bool) -> dict[str, Any]:
        """Une révision : la prochaine date (ou l'erreur maîtrisée, qui quitte le cahier)."""
        box, due, mastered = spaced.after_review(self.mistake_box(mistake_id), correct, _now())
        self.db.execute("UPDATE mistakes SET box = ?, due_at = ?, resolved_at = ? WHERE id = ?",
                        (box, due.strftime("%Y-%m-%dT%H:%M:%S") if due else None, now_iso() if mastered else None, mistake_id))
        return {"box": box, "mastered": mastered, "steps": spaced.MASTERED_AT,
                "inDays": spaced.REVIEW_DAYS[box - 1] if due else 0}

    def wrecks(self, pid: int, rng: random.Random | None = None) -> list[dict[str, Any]]:
        """Les épaves de la carte : les plus anciennes erreurs à revoir, chacune à sa place (fixée la première fois)."""
        # une épave renflouée trop tôt (révision prévue plus tard) disparaît, puis remonte à sa place le jour venu
        rows = self.db.query(
            f"""SELECT id, skill, wreck_x, wreck_y FROM mistakes WHERE profile_id = ? AND {DUE}
                ORDER BY COALESCE(due_at, created_at), id LIMIT ?""", (pid, now_iso(), wrecks.MAX_WRECKS))
        placed = self.db.query("SELECT wreck_x, wreck_y FROM mistakes WHERE profile_id = ? AND resolved_at IS NULL "
                               "AND wreck_x IS NOT NULL", (pid,))
        taken = [(r["wreck_x"], r["wreck_y"]) for r in placed]
        missing = [r for r in rows if r["wreck_x"] is None]
        if missing:
            world = self.get_world(pid)
            rng = rng or random.Random()
            for r in missing:
                r["wreck_x"], r["wreck_y"] = wrecks.place(world["explored"] if world else "", taken, rng,
                                                          home=self.parcours(pid).start)
                taken.append((r["wreck_x"], r["wreck_y"]))
                self.db.execute("UPDATE mistakes SET wreck_x = ?, wreck_y = ? WHERE id = ?", (r["wreck_x"], r["wreck_y"], r["id"]))
        return [{"id": r["id"], "skill": r["skill"], "x": r["wreck_x"], "y": r["wreck_y"]} for r in rows]

    # ------------------------------------------------------- chantier naval
    def get_boat(self, pid: int) -> dict[str, Any]:
        """Le bateau du joueur (une clé par catégorie), ses achats, ses pièces d'or et ses îles terminées
        (elles ouvrent les plus grands bateaux du chantier)."""
        row = self.db.one("SELECT gold, boat, owned FROM profiles WHERE id = ?", (pid,)) or {}
        saved = json.loads(row["boat"]) if row.get("boat") else {}
        look = {**shipyard.DEFAULT_LOOK, **saved}
        owned = [i for i in (row.get("owned") or "").split(",") if i]
        islands = self.parcours(pid).done_count if row else 0
        if row and "bateau" not in saved and islands >= 1 and "bateau:voilier" not in owned:
            # avant les bateaux du chantier, tout le monde naviguait en voilier : qui a déjà terminé une île le garde
            owned.append("bateau:voilier")
            look["bateau"] = "voilier"
            self.db.execute("UPDATE profiles SET boat = ?, owned = ? WHERE id = ?", (json.dumps(look), ",".join(owned), pid))
        return {"gold": row.get("gold", 0), "look": look, "owned": owned, "paint": shipyard.paint(look), "iles": islands}

    def buy(self, pid: int, item_id: str) -> dict[str, Any]:
        item = shipyard.ITEMS.get(item_id)
        if item is None:
            raise ValidationError("Cette décoration n'existe pas.")
        boat = self.get_boat(pid)
        if item_id in boat["owned"] or item["price"] == 0:
            return boat
        if boat["iles"] < item["iles"]:
            raise ValidationError(f"Le chantier ne vend ce bateau qu'aux marins qui ont terminé {item['iles']} îles.")
        if boat["gold"] < item["price"]:
            raise ValidationError(f"Il te manque {item['price'] - boat['gold']} pièces d'or.")
        # le prix n'est retiré que si le joueur a toujours assez de pièces (deux achats en même temps)
        self.db.execute("UPDATE profiles SET gold = gold - ?, owned = ? WHERE id = ? AND gold >= ?",
                        (item["price"], ",".join(boat["owned"] + [item_id]), pid, item["price"]))
        return self.get_boat(pid)

    def set_look(self, pid: int, raw: Any) -> dict[str, Any]:
        boat = self.get_boat(pid)
        try:
            look = shipyard.clean_look(raw, set(boat["owned"]), boat["look"])
        except ValueError as e:
            raise ValidationError(str(e))
        self.db.execute("UPDATE profiles SET boat = ? WHERE id = ?", (json.dumps(look), pid))
        return self.get_boat(pid)

    def logbooks_today(self, pid: int) -> int:
        """Carnets de bord remplis depuis 24 h (seuls les premiers rapportent de l'or)."""
        since = (datetime.now(timezone.utc) - timedelta(days=1)).strftime("%Y-%m-%dT%H:%M:%S")
        row = self.db.one("SELECT COUNT(*) AS n FROM activity WHERE profile_id = ? AND mode = 'carnet' AND created_at >= ?",
                          (pid, since))
        return int(row["n"]) if row else 0

    def add_gold(self, pid: int, gold: int) -> None:
        self.db.execute("UPDATE profiles SET gold = gold + ? WHERE id = ?", (gold, pid))

    def resolve_mistake(self, mistake_id: int) -> None:
        self.db.execute("UPDATE mistakes SET resolved_at = ? WHERE id = ?", (now_iso(), mistake_id))

    # ------------------------------------------------------------ énigmes (bouteilles à la mer)
    def enigma_progress(self, pid: int) -> dict[str, dict[str, Any]]:
        rows = self.db.query("SELECT enigme, step, misses, solved_at, rang FROM enigma_progress WHERE profile_id = ?", (pid,))
        return {r["enigme"]: r for r in rows}

    def save_enigma_progress(self, pid: int, enigme: str, step: int, misses: int, solved: bool,
                             rang: int | None = None) -> None:
        """`rang` : pour une bouteille d'Odile qu'on vient de résoudre, sa place dans l'histoire du profil."""
        solved_at = now_iso() if solved else None
        self.db.execute(
            """INSERT INTO enigma_progress (profile_id, enigme, step, misses, solved_at, rang) VALUES (?, ?, ?, ?, ?, ?)
               ON CONFLICT (profile_id, enigme) DO UPDATE SET step = excluded.step, misses = excluded.misses,
               solved_at = COALESCE(enigma_progress.solved_at, excluded.solved_at),
               rang = COALESCE(enigma_progress.rang, excluded.rang)""",
            (pid, enigme, step, misses, solved_at, rang if solved else None))

    # ------------------------------------------------------------ missions
    def mission_stars(self, pid: int) -> dict[str, int]:
        """Meilleur nombre d'étoiles par étape terminée ("metier/mission/etape" → 1 à 3)."""
        rows = self.db.query("SELECT etape, stars FROM mission_progress WHERE profile_id = ?", (pid,))
        return {r["etape"]: r["stars"] for r in rows}

    def parcours(self, pid: int) -> Parcours:
        """L'ordre des îles du profil, tiré au sort à sa première visite (et complété si des îles ont été ajoutées)."""
        stars = self.mission_stars(pid)
        row = self.db.one("SELECT island_order FROM profiles WHERE id = ?", (pid,))
        raw = (row["island_order"] if row else None) or ""
        saved = [k for k in dict.fromkeys(raw.split(",")) if k in METIERS]
        order = saved
        if not saved:
            order = new_order(stars)
        elif len(saved) < len(METIERS):
            missing = [k for k in METIERS if k not in saved]
            random.shuffle(missing)
            order = saved + missing
        if order != saved and row:
            self.db.execute("UPDATE profiles SET island_order = ? WHERE id = ?", (",".join(order), pid))
        return Parcours(order, stars)

    def save_etape_result(self, pid: int, etape: str, stars: int) -> bool:
        """Garde le meilleur score. Renvoie True si c'est un nouveau record pour cette étape."""
        before = self.mission_stars(pid).get(etape, 0)
        self.db.execute(
            """INSERT INTO mission_progress (profile_id, etape, stars, plays, completed_at) VALUES (?, ?, ?, 1, ?)
               ON CONFLICT(profile_id, etape) DO UPDATE SET
                 stars = CASE WHEN excluded.stars > mission_progress.stars THEN excluded.stars ELSE mission_progress.stars END,
                 plays = mission_progress.plays + 1, completed_at = excluded.completed_at""",
            (pid, etape, stars, now_iso()))
        return stars > before

    # ----------------------------------------------------------- archipel
    def get_world(self, pid: int) -> dict[str, Any] | None:
        """Où en est le bateau du profil : position, île où il est amarré, îles déjà visitées."""
        row = self.db.one("SELECT x, y, dock, visited, explored, updated_at FROM world_state WHERE profile_id = ?", (pid,))
        if not row:
            return None
        return {"x": row["x"], "y": row["y"], "dock": row["dock"],
                "visited": [k for k in row["visited"].split(",") if k], "explored": row["explored"],
                "updatedAt": row["updated_at"]}

    def save_world(self, pid: int, x: int, y: int, dock: str | None, visited: list[str], explored: str) -> dict[str, Any]:
        """La position est celle du dernier appareil ; les îles visitées et la carte explorée s'additionnent
        (un appareil qui n'a pas encore vu ce qu'un autre a exploré n'efface rien)."""
        before = self.get_world(pid)
        if before:
            visited = list(dict.fromkeys(before["visited"] + visited))
            explored = merge_explored(before["explored"], explored)
        self.db.execute(
            """INSERT INTO world_state (profile_id, x, y, dock, visited, explored, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT(profile_id) DO UPDATE SET
                 x = excluded.x, y = excluded.y, dock = excluded.dock, visited = excluded.visited,
                 explored = excluded.explored, updated_at = excluded.updated_at""",
            (pid, x, y, dock, ",".join(visited), explored, now_iso()))
        return self.get_world(pid)  # type: ignore[return-value]

    # ------------------------------------------------------------- historique
    def add_activity(self, pid: int, mode: str, skill: str | None, answered: int, correct: int, score: int = 0,
                     seconds: int = 0) -> None:
        if answered <= 0 and score <= 0:
            return
        self.db.execute(
            "INSERT INTO activity (profile_id, mode, skill, answered, correct, score, seconds, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (pid, mode, skill, answered, correct, score, seconds, now_iso()))

    def log_answer(self, pid: int, skill: str, correct: bool) -> None:
        """Journal des réponses, notion par notion (pour le suivi des parents)."""
        self.db.execute("INSERT INTO answer_log (profile_id, skill, correct, created_at) VALUES (?, ?, ?, ?)",
                        (pid, skill, 1 if correct else 0, now_iso()))

    # ------------------------------------------------- code de l'espace parents
    PIN_TRIES = 5                       # essais avant blocage
    PIN_LOCK = timedelta(minutes=5)
    PIN_RESET_DELAY = timedelta(hours=24)

    def _pin_row(self, pid: int) -> dict[str, Any]:
        row = self.db.one("SELECT parent_pin, parent_fails, parent_locked, parent_reset FROM profiles WHERE id = ?", (pid,)) or {}
        # code oublié : il est effacé 24 h après la demande (si personne ne l'a annulée en l'utilisant)
        if row.get("parent_pin") and row.get("parent_reset") and _when(row["parent_reset"]) + self.PIN_RESET_DELAY <= _now():
            self.db.execute("UPDATE profiles SET parent_pin = NULL, parent_fails = 0, parent_locked = NULL, parent_reset = NULL "
                            "WHERE id = ?", (pid,))
            return {"parent_pin": None, "parent_fails": 0, "parent_locked": None, "parent_reset": None}
        return row

    def parent_status(self, pid: int) -> dict[str, Any]:
        row = self._pin_row(pid)
        reset = row.get("parent_reset")
        return {"hasPin": bool(row.get("parent_pin")),
                "resetAt": (_when(reset) + self.PIN_RESET_DELAY).strftime("%Y-%m-%dT%H:%M:%SZ") if reset else None}

    def set_parent_pin(self, pid: int, pin: str, current: str | None = None) -> None:
        if not (isinstance(pin, str) and len(pin) == 4 and pin.isdigit()):
            raise ValidationError("Le code doit faire 4 chiffres.")
        if self._pin_row(pid).get("parent_pin"):
            self.check_parent_pin(pid, current)  # changer le code : il faut l'ancien
        self.db.execute("UPDATE profiles SET parent_pin = ?, parent_fails = 0, parent_locked = NULL, parent_reset = NULL "
                        "WHERE id = ?", (generate_password_hash(pin), pid))

    def check_parent_pin(self, pid: int, pin: Any) -> dict[str, Any]:
        """Vérifie le code ; renvoie {"cancelledReset": …} si une demande « code oublié » vient d'être annulée."""
        row = self._pin_row(pid)
        if not row.get("parent_pin"):
            raise PinRequired("Choisissez d'abord un code parent.")
        if row.get("parent_locked") and _when(row["parent_locked"]) > _now():
            minutes = max(1, round((_when(row["parent_locked"]) - _now()).total_seconds() / 60))
            raise PinLocked(f"Trop d'essais. Réessayez dans {minutes} minute{'s' if minutes > 1 else ''}.")
        if not (isinstance(pin, str) and check_password_hash(row["parent_pin"], pin)):
            fails = (row.get("parent_fails") or 0) + 1
            if fails >= self.PIN_TRIES:
                until = (_now() + self.PIN_LOCK).strftime("%Y-%m-%dT%H:%M:%S")
                self.db.execute("UPDATE profiles SET parent_fails = 0, parent_locked = ? WHERE id = ?", (until, pid))
                raise PinLocked("Trop d'essais. Réessayez dans 5 minutes.")
            self.db.execute("UPDATE profiles SET parent_fails = ? WHERE id = ?", (fails, pid))
            left = self.PIN_TRIES - fails
            raise PinWrong(f"Code incorrect ({left} essai{'s' if left > 1 else ''} restant{'s' if left > 1 else ''}).")
        cancelled = row.get("parent_reset") is not None
        self.db.execute("UPDATE profiles SET parent_fails = 0, parent_locked = NULL, parent_reset = NULL WHERE id = ?", (pid,))
        return {"cancelledReset": cancelled}

    def forget_parent_pin(self, pid: int) -> dict[str, Any]:
        """« Code oublié » : le code sera effacé dans 24 h, sauf si quelqu'un l'utilise d'ici là."""
        row = self._pin_row(pid)
        if row.get("parent_pin") and not row.get("parent_reset"):
            self.db.execute("UPDATE profiles SET parent_reset = ? WHERE id = ?", (now_iso(), pid))
        return self.parent_status(pid)

    # ------------------------------------------------------- suivi des parents
    def parent_report(self, pid: int, today: str) -> dict[str, Any]:
        from datetime import date, timedelta
        start, prev_start, end = report.week_bounds(today)
        pseudo = (self.db.one("SELECT pseudo FROM profiles WHERE id = ?", (pid,)) or {}).get("pseudo", "")

        def week(since: str, until: str) -> dict[str, Any]:
            rows = self.db.query(
                "SELECT answered, correct, seconds, created_at FROM activity WHERE profile_id = ? AND created_at >= ? AND created_at < ?",
                (pid, since, until))
            answered = sum(r["answered"] for r in rows)
            correct = sum(r["correct"] for r in rows)
            return {"answered": answered, "correct": correct,
                    "accuracy": round(100 * correct / answered) if answered else None,
                    "minutes": round(sum(r["seconds"] for r in rows) / 60),
                    "days_played": len({r["created_at"][:10] for r in rows}), "rows": rows}

        this, prev = week(start, end), week(prev_start, start)
        days = []
        for i in range(7):
            d = (date.fromisoformat(start) + timedelta(days=i)).isoformat()
            mine = [r for r in this["rows"] if r["created_at"][:10] == d]
            days.append({"day": d, "answered": sum(r["answered"] for r in mine),
                         "minutes": round(sum(r["seconds"] for r in mine) / 60)})
        for w in (this, prev):
            w.pop("rows")

        recent_since = (date.fromisoformat(today) - timedelta(days=report.RECENT_DAYS - 1)).isoformat()
        recent = {r["skill"]: r for r in self.db.query(
            """SELECT skill, COUNT(*) AS n, SUM(correct) AS ok FROM answer_log
               WHERE profile_id = ? AND created_at >= ? GROUP BY skill""", (pid, recent_since))}
        skills = []
        states = {key: self.get_skill_state(pid, key) for key in SKILLS}
        opened = set(open_skills(lambda k: states[k].level))
        for key, sk in SKILLS.items():
            st = states[key]
            if key not in opened and not st.answered:
                continue
            r = recent.get(key, {"n": 0, "ok": 0})
            status = report.skill_status(st.level, st.answered, st.correct, r["n"], r["ok"] or 0, max(1, sk.min_level))
            skills.append({"key": key, "label": sk.label, "icon": sk.icon, "level": st.level, "mastered": st.mastered,
                           "answered": st.answered, "accuracy": round(100 * st.correct / st.answered) if st.answered else None,
                           "recent_answered": r["n"],
                           "recent_accuracy": round(100 * (r["ok"] or 0) / r["n"]) if r["n"] else None,
                           "status": status, "status_label": report.STATUS_LABELS[status]})

        month = (date.fromisoformat(today) - timedelta(days=29)).isoformat()
        rows = []
        for r in self.db.query(
                """SELECT skill, question_json, given_answer, resolved_at FROM mistakes
                   WHERE profile_id = ? AND created_at >= ? ORDER BY created_at, id""", (pid, month)):
            q = Question.from_dict(json.loads(r["question_json"]))
            given = r["given_answer"]
            if q.choices and given is not None and given.isdigit() and int(given) < len(q.choices):
                given = q.choices[int(given)]
            expected = q.expected_label() + (f" {q.unit}" if q.unit and not q.choices else "")
            rows.append({"skill": r["skill"], "prompt": q.prompt, "given": given, "expected": expected,
                         "resolved": r["resolved_at"] is not None})
        mistakes = report.frequent_mistakes(rows, {k: s.label for k, s in [*SKILLS.items(), *culture.SUBJECTS.items()]})
        return {"pseudo": pseudo, "from": start, "to": today, "week": this, "previous": prev, "days": days,
                "skills": skills, "mistakes": mistakes, "advice": report.advice(pseudo, skills, this, mistakes)}

    # ----------------------------------------------------------- défi du jour
    def daily_days(self, pid: int) -> list[str]:
        """Les jours (date locale de l'enfant, AAAA-MM-JJ) où le défi du jour a été relevé, du plus ancien au plus récent."""
        return [r["day"] for r in self.db.query(
            "SELECT day FROM daily_challenge WHERE profile_id = ? ORDER BY day", (pid,))]

    def daily_status(self, pid: int, today: str) -> dict[str, Any]:
        """Défi du jour : fait aujourd'hui ? série en cours, meilleure série, et les 7 derniers jours."""
        days = set(self.daily_days(pid))
        t = datetime.strptime(today, "%Y-%m-%d")
        # la série compte encore si le défi d'aujourd'hui n'est pas fait mais celui d'hier oui
        start = t if today in days else t - timedelta(days=1)
        streak = 0
        while (start - timedelta(days=streak)).strftime("%Y-%m-%d") in days:
            streak += 1
        week = [{"day": d, "done": d in days}
                for d in ((t - timedelta(days=i)).strftime("%Y-%m-%d") for i in range(6, -1, -1))]
        row = self.db.one("SELECT correct, total FROM daily_challenge WHERE profile_id = ? AND day = ?", (pid, today))
        return {"today": today, "done": row is not None, "score": row and row["correct"], "total": row and row["total"],
                "streak": streak, "best": best_streak(sorted(days)), "week": week}

    def save_daily(self, pid: int, day: str, correct: int, total: int) -> bool:
        """Enregistre le défi du jour ; False s'il était déjà fait ce jour-là."""
        if self.db.one("SELECT 1 FROM daily_challenge WHERE profile_id = ? AND day = ?", (pid, day)):
            return False
        self.db.execute("INSERT INTO daily_challenge (profile_id, day, correct, total, created_at) VALUES (?, ?, ?, ?, ?)",
                        (pid, day, correct, total, now_iso()))
        return True


def best_streak(days: list[str]) -> int:
    """Plus longue suite de jours consécutifs (jours triés)."""
    best = run = 0
    prev = None
    for d in days:
        cur = datetime.strptime(d, "%Y-%m-%d")
        run = run + 1 if prev is not None and cur - prev == timedelta(days=1) else 1
        best, prev = max(best, run), cur
    return best


def local_day(value: Any) -> str:
    """La date locale envoyée par l'appareil (AAAA-MM-JJ), à un jour près de la date du serveur ; sinon celle du serveur."""
    today = datetime.now(timezone.utc)
    try:
        day = datetime.strptime(str(value), "%Y-%m-%d").replace(tzinfo=timezone.utc)
    except ValueError:
        return today.strftime("%Y-%m-%d")
    return day.strftime("%Y-%m-%d") if abs((day - today).total_seconds()) <= 36 * 3600 else today.strftime("%Y-%m-%d")
