"""Le temps de chaque question dans les parties à plusieurs (timing.py)."""
import random
from collections import deque

from app.pedagogy import bank, culture, timing
from app.pedagogy.generators import SKILLS, Question, can_generate, generate_classic
from app.realtime.rooms import Room, round_question, sanitize_settings
from app.challenges import _limit


def _all_written(rng):
    for f in culture.FACTS:
        yield culture.to_question(f, f.level, rng)
    for s in bank.BANK:
        for lv in {s.levels[0], s.levels[-1]}:
            yield bank.instantiate(s, lv, rng)


def test_every_question_gets_a_time_in_bounds_and_in_steps_of_5():
    rng = random.Random(1)
    qs = list(_all_written(rng))
    for k, s in SKILLS.items():
        for lv in range(s.min_level, s.max_level + 1):
            if can_generate(k, lv):
                qs += [generate_classic(k, lv, rng) for _ in range(20)]
    for q in qs:
        t = timing.time_for(q)
        assert timing.MIN_S <= t <= timing.MAX_S and t % 5 == 0, (q.skill, q.prompt, t)


def test_harder_and_longer_questions_get_more_time():
    rng = random.Random(2)
    easy = generate_classic("tables", 1, rng)
    hard = generate_classic("equations", 9, rng)
    assert timing.time_for(easy) < timing.time_for(hard)
    short = Question(skill="problemes", level=3, prompt="12 + 5", answer=17, explanation=[])
    long = Question(skill="problemes", level=3, prompt="Un très long énoncé de problème " * 6, answer=17, explanation=[])
    assert timing.time_for(short) < timing.time_for(long)


def test_a_question_can_fix_its_own_time():
    q = Question(skill="tables", level=1, prompt="2 × 3", answer=6, explanation=[], time_s=60)
    assert timing.time_for(q) == 60


def test_rooms_use_the_time_of_the_current_question():
    room = Room(code="TEST", host_id=1, settings=sanitize_settings({"skill": "posees", "level": 9}))
    q = room.next_question(random.Random(3))
    assert q.time_s == timing.time_for(q)
    assert room.round_duration_ms() == q.time_s * 1000
    # le réglage « temps par question » d'avant est ignoré
    assert "roundTime" not in sanitize_settings({"roundTime": 10})


def test_round_question_sets_the_time_and_old_challenges_keep_their_setting():
    q = round_question(sanitize_settings({"skill": "tables"}), random.Random(4), deque(maxlen=5))
    assert q.time_s and _limit({}, q.to_dict()) == q.time_s
    assert _limit({"roundTime": 30}, {"prompt": "?"}) == 30
