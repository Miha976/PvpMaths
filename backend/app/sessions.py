"""Sessions de jeu solo (entraînement adaptatif, défi chrono, cahier d'erreurs, missions métiers).

Le serveur reste l'arbitre : la réponse attendue n'est jamais envoyée avant la correction
et le temps de réponse est mesuré côté serveur.
"""
from __future__ import annotations

import random
import threading
import time
import uuid
from dataclasses import dataclass, field
from typing import Any

from . import features
from .pedagogy import bank, campaigns
from .pedagogy import placement
from .pedagogy.adaptive import apply_answer, xp_for
from .pedagogy.placement import Placement
from .pedagogy.diagnosis import diagnose
from .pedagogy import culture
from .pedagogy.generators import (MENTAL_SKILLS, SCHOOL_SKILLS, SKILLS, Question, check_answer, clamp_level, open_skills,
                                  read_answer)
from .pedagogy.forms import vary
from .pedagogy.guide import guide_steps
from .pedagogy.questions import REAL_LIFE, instantiate_near, pick_question
from .pedagogy.race import Race
from .pedagogy.logbook import LOGBOOK_GOLD, LOGBOOKS_PER_DAY, logbook
from .pedagogy import crew
from .pedagogy.spaced import twin
from .pedagogy.shipyard import GOLD_PER_STAR, daily_gold
from .pedagogy.wrecks import WRECK_GOLD, WRECK_XP
from .repositories import Repository, local_day

TRAINING_LENGTH = 10
CHRONO_DURATION_MS = 60_000
SESSION_TTL_S = 2 * 3600
MODES = ("training", "chrono", "review", "mission", "daily", "epave", "carnet", "placement")
# défi du jour : 5 questions variées, une fois par jour
DAILY_LENGTH = 5
DAILY_PLAN = ("mayotte", "mental", "mayotte", "fragile", "erreur")
DAILY_PLAN_MAYOTTE = ("mayotte", "mayotte", "mayotte", "mayotte", "erreur")  # sans les maths (features.MATHS)


def daily_bonus(streak: int) -> int:
    """XP du défi du jour : plus la série est longue, plus le bonus grandit (plafonné à une semaine)."""
    return 10 + 5 * min(streak, 7)


class SessionError(Exception):
    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.status = status


@dataclass
class Session:
    id: str
    profile_id: int
    mode: str
    skill: str
    created: float = field(default_factory=time.monotonic)
    deadline: float | None = None
    question: Question | None = None
    question_started: float = 0.0
    mistake_id: int | None = None
    old_mistakes: list[int] = field(default_factory=list)  # défi du jour : les erreurs d'avant le défi
    answered: int = 0
    correct: int = 0
    streak: int = 0
    best_streak: int = 0
    xp: int = 0
    finished: bool = False
    summary: dict[str, Any] | None = None
    # mode mission
    etape: str | None = None
    race: Race | None = None
    is_relance: bool = False
    relance_used: set[str] = field(default_factory=set)
    replay: bool = False                    # étape déjà réussie : des questions racontées autrement (modèles)
    # les îles où se passent les modèles (celles que l'enfant a trouvées)
    decors: list[str] = field(default_factory=list)
    # défi du jour : la date locale de l'enfant
    day: str | None = None
    # épave : la question du cahier d'erreurs qu'elle contient, et si on l'a renflouée
    wreck: Question | None = None
    wreck_raised: bool = False
    review: dict[str, Any] | None = None    # la dernière révision d'une erreur du cahier
    # carnet de bord : les questions de la traversée, sa distance réelle, l'or gagné (seulement s'il est payé aujourd'hui)
    logbook: list[Question] = field(default_factory=list)
    logbook_km: int = 0
    logbook_paid: bool = False
    gold: int = 0
    # test de placement : le niveau visé et les réponses
    placement: Placement | None = None


class SessionService:
    def __init__(self, repo: Repository, rng: random.Random | None = None):
        self.repo = repo
        self.rng = rng or random.Random()
        self._sessions: dict[str, Session] = {}
        self._lock = threading.Lock()

    # ------------------------------------------------------------------ utils
    def _get(self, sid: str) -> Session:
        with self._lock:
            s = self._sessions.get(sid)
        if not s:
            raise SessionError("Session introuvable ou expirée.", 404)
        return s

    def _purge(self) -> None:
        now = time.monotonic()
        with self._lock:
            for sid in [k for k, s in self._sessions.items() if now - s.created > SESSION_TTL_S]:
                del self._sessions[sid]

    def _pick_auto_skill(self, pid: int) -> str:
        """Choisit en priorité les compétences les moins maîtrisées."""
        states = {key: self.repo.get_skill_state(pid, key) for key in SKILLS}
        keys = open_skills(lambda k: states[k].level)
        weights = [max(1, 7 - states[k].level - states[k].mastered // 2) for k in keys]
        return self.rng.choices(keys, weights=weights)[0]

    def _remaining_ms(self, s: Session) -> int | None:
        if s.deadline is None:
            return None
        return max(0, int((s.deadline - time.monotonic()) * 1000))

    # --------------------------------------------------------------- lifecycle
    def start(self, profile_id: int, mode: str, skill: str | None, etape: str | None = None,
              day: str | None = None) -> dict[str, Any]:
        self._purge()
        if mode not in MODES:
            raise SessionError("Mode inconnu.")
        if not self.repo.profile_exists(profile_id):
            raise SessionError("Profil introuvable.", 404)
        found = None
        if mode == "mission":
            found = campaigns.find_etape(etape or "")
            if not found:
                raise SessionError("Étape de mission inconnue.", 404)
            parcours = self.repo.parcours(profile_id)
            if not parcours.etape_unlocked(found[2].key):
                raise SessionError("Cette étape n'est pas encore débloquée.", 409)
            skill = "mission"
        elif mode == "training":
            skill = skill or "auto"
            if skill not in ("auto", REAL_LIFE) and skill not in SKILLS and not culture.is_culture(skill):
                raise SessionError("Compétence inconnue.")
        elif mode == "epave":
            try:
                wreck_id = int(skill or "")
            except ValueError:
                raise SessionError("Épave inconnue.", 404)
            wreck = self.repo.get_mistake(profile_id, wreck_id)
            if wreck is None:
                raise SessionError("Cette épave a déjà été renflouée.", 404)
            skill = "epave"
        elif mode == "carnet":
            a, _, b = (skill or "").partition(":")
            level = self.repo.get_skill_state(profile_id, "proportion").level
            book = logbook(a, b, self.rng, level)
            if book is None:
                raise SessionError("Pas de carnet de bord pour ce trajet.", 404)
        elif mode == "placement":
            skill = "placement"
        elif mode == "daily":
            skill = "daily"
            day = local_day(day)
            if self.repo.daily_status(profile_id, day)["done"]:
                raise SessionError("Tu as déjà relevé le défi du jour. Reviens demain !", 409)
        else:
            skill = "mental" if mode == "chrono" else "review"
        if mode == "review" and not self.repo.open_mistakes(profile_id, 1):
            raise SessionError("Rien à revoir pour l'instant, bravo ! Les erreurs déjà revues reviendront au bon moment.", 409)

        s = Session(uuid.uuid4().hex, profile_id, mode, skill, day=day if mode == "daily" else None)
        if mode == "placement":
            s.placement = Placement()
        if mode in ("training", "daily", "epave", "review"):
            s.decors = self._found_islands(profile_id)
        if mode == "daily":
            s.old_mistakes = [i for i, _ in self.repo.open_mistakes(profile_id, 20)]
        if mode == "epave":
            s.wreck, s.mistake_id = twin(wreck[0], wreck[1], self.rng), wreck_id
        if mode == "carnet":
            s.logbook, s.logbook_km = book
            s.logbook_paid = self.repo.logbooks_today(profile_id) < LOGBOOKS_PER_DAY
        info: dict[str, Any] = {}
        if found:
            metier, mission, et = found
            s.etape, s.race = et.key, Race(min(len(et.questions), parcours.questions(metier.key)))
            s.replay = parcours.stars.get(et.key, 0) > 0
            info = {"mission": {
                "metier": metier.key, "metierTitre": metier.titre, "metierIcone": metier.icone,
                "mission": mission.id, "missionTitre": mission.titre, "etape": et.key, "etapeTitre": et.titre,
                "contexte": et.contexte, "decor": mission.decor, "ambiance": mission.ambiance, "poursuivant": mission.poursuivant,
                "ile": metier.ile.as_dict(),
            }, "race": s.race.public()}
        with self._lock:
            self._sessions[s.id] = s
        return {
            "sessionId": s.id, "mode": mode, "skill": skill,
            "total": TRAINING_LENGTH if mode == "training" else placement.LENGTH if mode == "placement" else DAILY_LENGTH if mode == "daily" else 1 if mode == "epave"
            else len(s.logbook) if mode == "carnet" else (s.race.length if s.race else None),
            "durationMs": CHRONO_DURATION_MS if mode == "chrono" else None,
            **info,
        }

    @staticmethod
    def _public_question(s: Session) -> dict[str, Any]:
        """La question envoyée au client. Racontée sur une île que l'enfant connaît, elle en porte le nom ;
        sinon (une erreur de duel, tirée sur n'importe quelle île) rien ne trahit une île encore dans la brume."""
        assert s.question is not None
        out = s.question.public(with_hints=s.mode != "chrono")
        d = s.question.decor
        if d and (s.mode == "mission" or d in s.decors):
            m = campaigns.METIERS[d]
            out["ile"] = {"nom": m.ile.nom, "icone": m.icone}
        return out

    def _found_islands(self, pid: int) -> list[str]:
        """Les îles que l'enfant connaît : son île de départ et celles où il a déjà réussi une étape."""
        p = self.repo.parcours(pid)
        return [k for k in p.order if k == p.start or p.started(k)]

    def _modele(self, s: Session, skill: str | None, level: int) -> bank.Situation | None:
        """Un modèle pas encore vu dans cette course, de cette notion (ou de n'importe laquelle), près du niveau."""
        pool = [m for m in bank.MODELES if (skill is None or m.skill == skill) and m.id not in s.relance_used
                and any(abs(lv - level) <= 1 for lv in m.levels)]
        return self.rng.choice(pool) if pool else None

    def _advanced(self, s: Session, metier: campaigns.Metier, sit: bank.Situation, level: int) -> bank.Situation:
        """Au-delà de la 6e, une question de l'étape trop facile est remplacée par une situation avancée du métier,
        de la même notion si possible, pas encore vue dans cette course."""
        if level < campaigns.ADVANCED_LEVEL or max(sit.levels) >= campaigns.ADVANCED_LEVEL:
            return sit
        pool = [a for a in metier.avances if a.id not in s.relance_used]
        same = [a for a in pool if a.skill == sit.skill]
        if not (same or pool):
            return sit
        chosen = self.rng.choice(same or pool)
        s.relance_used.add(chosen.id)
        return chosen

    def _mission_question(self, s: Session) -> Question | None:
        """Question principale suivante de l'étape, ou question de relance (un niveau plus facile).

        La relance mêle les questions du métier et des modèles racontés sur l'île. Quand l'étape est rejouée,
        une question sur deux est remplacée par un modèle de la même notion : l'histoire change, pas la maths."""
        assert s.race is not None and s.etape is not None
        metier, mission, etape = campaigns.find_etape(s.etape)  # type: ignore[misc]
        s.is_relance = s.race.in_relance
        sit: bank.Situation | None
        if s.is_relance:
            fresh = [q for q in mission.relance if q not in s.relance_used]
            sit = metier.situations[self.rng.choice(fresh)] if fresh and self.rng.random() < 0.5 else None
            if sit is None:
                rough_skill = self.rng.choice(SCHOOL_SKILLS)
                rough = self.repo.get_skill_state(s.profile_id, rough_skill).level
                sit = self._modele(s, None, clamp_level(rough_skill, rough - 1))
            if sit is None:
                sit = metier.situations[self.rng.choice(fresh or mission.relance)]
            s.relance_used.add(sit.id)
            level = clamp_level(sit.skill, self.repo.get_skill_state(s.profile_id, sit.skill).level - 1)
            sit = self._advanced(s, metier, sit, level)
        elif s.race.position < s.race.length:
            sit = metier.situations[etape.questions[s.race.position]]
            level = self.repo.get_skill_state(s.profile_id, sit.skill).level
            sit = self._advanced(s, metier, sit, level)
            if s.replay and max(sit.levels) < campaigns.ADVANCED_LEVEL and self.rng.random() < 0.5:
                other = self._modele(s, sit.skill, level)
                if other is not None:
                    sit = other
                    s.relance_used.add(sit.id)
        else:
            return None
        q = instantiate_near(sit, level, self.rng, decor=metier.key)
        return q if s.is_relance else vary(q, self.rng)  # la relance reste simple

    def _daily_question(self, s: Session) -> Question:
        """Le défi du jour mélange : deux questions sur Mayotte, un calcul mental, une notion de maths fragile,
        et une erreur du cahier à corriger (sans erreur à revoir : une situation de la vie)."""
        plan = DAILY_PLAN if features.MATHS else DAILY_PLAN_MAYOTTE
        pid, kind = s.profile_id, plan[s.answered % len(plan)]
        recent = self.repo.recent_templates(pid)
        level = lambda k: self.repo.get_skill_state(pid, k).level  # noqa: E731
        s.mistake_id = None
        if kind == "erreur":
            # pas une question ratée il y a une minute, dans ce même défi
            pending = [m for m in self.repo.open_mistakes(pid, 20) if m[0] in s.old_mistakes
                       and (features.MATHS or culture.is_culture(m[1].skill))]
            if pending:
                s.mistake_id, q = self.rng.choice(pending)
                return twin(q, self.repo.mistake_box(s.mistake_id), self.rng)
        if kind == "mayotte" or not features.MATHS:
            return culture.pick(culture.MIXED, self.rng, recent, level)
        if kind == "mental":
            skill = self.rng.choice(MENTAL_SKILLS)
            return pick_question(skill, level(skill), self.rng, mode="classic")
        if kind == "fragile":
            skill = self._pick_auto_skill(pid)
            return pick_question(skill, level(skill), self.rng, recent, decors=s.decors)
        levels = {k: level(k) for k in SKILLS}
        return pick_question(REAL_LIFE, 1, self.rng, recent, mode="bank", level_of=levels.__getitem__, decors=s.decors)

    def next_question(self, sid: str) -> dict[str, Any]:
        s = self._get(sid)
        if s.finished:
            return {"done": True, "summary": s.summary}

        if s.mode == "chrono":
            if s.deadline is None:  # le chrono démarre à la 1re question
                s.deadline = time.monotonic() + CHRONO_DURATION_MS / 1000
            if self._remaining_ms(s) == 0:
                return {"done": True, "summary": self.finish(sid)}
            skill = self.rng.choice(MENTAL_SKILLS)
            level = self.repo.get_skill_state(s.profile_id, skill).level
            s.question = pick_question(skill, level, self.rng, mode="classic")
        elif s.mode == "training":
            if s.answered >= TRAINING_LENGTH:
                return {"done": True, "summary": self.finish(sid)}
            recent = self.repo.recent_templates(s.profile_id)
            if culture.is_culture(s.skill):
                s.question = culture.pick(s.skill, self.rng, recent, lambda k: self.repo.get_skill_state(s.profile_id, k).level)
            elif s.skill == REAL_LIFE:
                # situations de toutes les notions, chacune au niveau atteint par l'enfant
                levels = {k: self.repo.get_skill_state(s.profile_id, k).level for k in SKILLS}
                s.question = pick_question(REAL_LIFE, 1, self.rng, recent, mode="bank", level_of=levels.__getitem__, decors=s.decors)
            else:
                skill = self._pick_auto_skill(s.profile_id) if s.skill == "auto" else s.skill
                level = self.repo.get_skill_state(s.profile_id, skill).level
                s.question = pick_question(skill, level, self.rng, recent, decors=s.decors)
            s.question = vary(s.question, self.rng)
            if s.question.template:
                self.repo.remember_template(s.profile_id, s.question.template)
        elif s.mode == "placement":
            assert s.placement is not None
            if s.placement.done:
                return {"done": True, "summary": self.finish(sid)}
            s.question = pick_question(s.placement.skill(), s.placement.level, self.rng, mode="classic")
        elif s.mode == "epave":
            if s.answered >= 1:
                return {"done": True, "summary": self.finish(sid)}
            s.question = s.wreck
        elif s.mode == "carnet":
            if s.answered >= len(s.logbook):
                return {"done": True, "summary": self.finish(sid)}
            s.question = s.logbook[s.answered]
        elif s.mode == "daily":
            if s.answered >= DAILY_LENGTH:
                return {"done": True, "summary": self.finish(sid)}
            s.question = self._daily_question(s)
            if s.question.template:
                self.repo.remember_template(s.profile_id, s.question.template)
        elif s.mode == "mission":
            q = self._mission_question(s)
            if q is None:
                return {"done": True, "summary": self.finish(sid)}
            s.question = q
        else:  # review
            pending = self.repo.open_mistakes(s.profile_id, 50)
            # on ne repose pas tout de suite une question ratée dans cette session
            pending = [p for p in pending if p[0] != s.mistake_id] or pending
            if not pending or s.answered >= 15:
                return {"done": True, "summary": self.finish(sid)}
            s.mistake_id, q = pending[0]
            s.question = twin(q, self.repo.mistake_box(s.mistake_id), self.rng)

        s.question_started = time.monotonic()
        out = {
            "done": False,
            "question": self._public_question(s),
            "index": s.answered + 1,
            "remainingMs": self._remaining_ms(s),
            "stats": self._stats(s),
        }
        if s.race:
            out.update(relance=s.is_relance, race=s.race.public())
        return out

    def answer(self, sid: str, question_id: str, raw_answer: Any, hints_used: int = 0) -> dict[str, Any]:
        s = self._get(sid)
        q = s.question
        if s.finished or q is None or q.id != question_id:
            raise SessionError("Cette question n'est plus active.", 409)
        elapsed_ms = int((time.monotonic() - s.question_started) * 1000)
        late = s.mode == "chrono" and self._remaining_ms(s) == 0
        correct = check_answer(q, raw_answer) and not late
        hints_used = max(0, min(int(hints_used or 0), len(q.hints) + (1 if q.schema else 0)))  # le schéma compte comme un indice

        s.question = None
        s.answered += 1
        result: dict[str, Any] = {"correct": correct, "late": late}

        if correct:
            s.correct += 1
            s.streak += 1
            s.best_streak = max(s.best_streak, s.streak)
        else:
            s.streak = 0

        if s.mode in ("daily", "epave", "review") and s.mistake_id is not None:
            # une révision du cahier d'erreurs : elle revient plus tard (juste), ou tout de suite (faux)
            result["review"] = s.review = self.repo.review_mistake(s.mistake_id, correct)
        self.repo.log_answer(s.profile_id, q.skill, correct)
        if s.mode == "carnet" and correct and s.logbook_paid:
            self.repo.add_gold(s.profile_id, LOGBOOK_GOLD)
            s.gold += LOGBOOK_GOLD
        if s.mode in ("training", "mission", "daily", "carnet"):
            # en mission aussi, chaque réponse fait progresser la notion et alimente le cahier d'erreurs
            state = self.repo.get_skill_state(s.profile_id, q.skill)
            t = apply_answer(state, correct, q.skill)
            self.repo.save_skill_state(s.profile_id, q.skill, state)
            result.update(leveledUp=t.leveled_up, leveledDown=t.leveled_down, starGained=t.star_gained,
                          level=state.level, mastered=state.mastered)
            if not correct and s.mistake_id is None:
                self.repo.add_mistake(s.profile_id, q, raw_answer)
        elif s.mode == "chrono":
            if not correct and not late:
                self.repo.add_mistake(s.profile_id, q, raw_answer)
        elif s.mode == "epave":
            if correct and s.mistake_id is not None:
                # épave renflouée : le trésor est à bord (l'erreur reviendra peut-être, avec d'autres nombres)
                self.repo.add_gold(s.profile_id, WRECK_GOLD)
                s.wreck_raised = True

        gained = xp_for(correct, elapsed_ms, q.level, hints_used) + (WRECK_XP if s.wreck_raised else 0)
        if s.mode == "chrono":
            gained = 3 if correct else 0
        s.xp += gained
        self.repo.add_xp(s.profile_id, gained)

        result.update(
            expected=q.expected_label(), unit=None if q.choices else q.unit, explanation=q.explanation,
            # réponse fausse : l'erreur probable ; réponse juste écrite autrement (« 1 h 30 ») : une remarque
            diagnostic=None if late else read_answer(q, raw_answer).note if correct else diagnose(q, raw_answer),
            schema=q.schema,
            # « On le fait ensemble ? » : le problème découpé en étapes (problèmes en plusieurs calculs)
            guide=None if correct or late or s.mode == "chrono" else guide_steps(q),
            value=float(q.answer) if q.visual and q.visual.get("kind") == "droite" else None,
            xpGained=gained, elapsedMs=elapsed_ms, remainingMs=self._remaining_ms(s), stats=self._stats(s),
        )
        if s.placement:
            s.placement.answer(correct)  # le test cherche le niveau : pas de cahier d'erreurs ni de progression
        if s.race:
            s.race.answer(correct)  # la course ne dépend que de la justesse, jamais du temps
            result.update(relance=s.is_relance, race=s.race.public())
        return result

    def finish(self, sid: str) -> dict[str, Any]:
        s = self._get(sid)
        if s.finished and s.summary:
            return s.summary
        s.finished = True
        new_record = False
        if s.mode == "chrono":
            new_record = self.repo.update_chrono_best(s.profile_id, s.correct)
        self.repo.update_best_streak(s.profile_id, s.best_streak)
        # temps de jeu : une pause trop longue (appli laissée ouverte) ne compte pas
        seconds = int(min(time.monotonic() - s.created, 60 + 180 * s.answered, 3600))
        self.repo.add_activity(s.profile_id, s.mode, s.etape or s.skill, s.answered, s.correct, s.correct, seconds)
        s.summary = {**self._stats(s), "mode": s.mode, "newRecord": new_record}
        if s.mode == "carnet":
            s.summary["carnet"] = {"km": s.logbook_km, "gold": s.gold, "paid": s.logbook_paid}
        if s.placement and s.placement.done:
            self.repo.apply_placement(s.profile_id, s.placement.result())
            s.summary["placement"] = s.placement.summary()
        if s.mode == "epave":
            s.summary["epave"] = {"raised": s.wreck_raised, "gold": WRECK_GOLD if s.wreck_raised else 0, "review": s.review}
        if s.mode == "daily" and s.day and s.answered >= DAILY_LENGTH and self.repo.save_daily(s.profile_id, s.day, s.correct, s.answered):
            status = self.repo.daily_status(s.profile_id, s.day)
            bonus, gold = daily_bonus(status["streak"]), daily_gold(status["streak"])
            self.repo.add_xp(s.profile_id, bonus)
            self.repo.add_gold(s.profile_id, gold)
            s.xp += bonus
            s.summary.update(xp=s.xp, daily={**status, "bonus": bonus, "gold": gold})
        if s.race and s.etape:
            # une étape abandonnée en route n'est pas enregistrée et ne débloque rien
            arrived = s.race.arrived
            if arrived:
                crew_before = set(crew.recruited(self.repo.parcours(s.profile_id)))
                before = self.repo.mission_stars(s.profile_id).get(s.etape, 0)
                new_record = self.repo.save_etape_result(s.profile_id, s.etape, s.race.stars())
                # île terminée : un nouveau membre d'équipage monte à bord (et l'île suivante sort du brouillard)
                after = self.repo.parcours(s.profile_id)
                recrues = [k for k in crew.recruited(after) if k not in crew_before]
                if recrues:
                    self.repo.add_gold(s.profile_id, crew.RECRUIT_GOLD * len(recrues))
                    s.summary["recrue"] = {**crew.member(recrues[0]), "gold": crew.RECRUIT_GOLD}
                    s.summary["ileSuivante"] = after.current is not None
                gold = GOLD_PER_STAR * max(0, s.race.stars() - before)  # chaque nouvelle étoile rapporte de l'or
                if gold:
                    self.repo.add_gold(s.profile_id, gold)
                s.summary["gold"] = gold
            s.summary.update(
                newRecord=arrived and new_record, etape=s.etape, arrived=arrived,
                stars=s.race.stars() if arrived else 0, penalties=s.race.penalties,
                next=self._next_etape(s.profile_id, s.etape) if arrived else None,
            )
        return s.summary

    def _next_etape(self, pid: int, key: str) -> str | None:
        """Étape suivante du métier si elle est maintenant ouverte (pour enchaîner directement)."""
        found = campaigns.find_etape(key)
        if not found:
            return None
        parcours = self.repo.parcours(pid)
        order = [e.key for e in parcours.etapes(found[0].key)]
        i = order.index(key) if key in order else len(order)
        if i + 1 < len(order) and parcours.etape_unlocked(order[i + 1]):
            return order[i + 1]
        return None

    @staticmethod
    def _stats(s: Session) -> dict[str, Any]:
        return {"answered": s.answered, "correct": s.correct, "streak": s.streak,
                "bestStreak": s.best_streak, "xp": s.xp}
