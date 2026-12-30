"""Sous-thèmes des notions (réglages des duels et des défis)."""
import random
from collections import deque

from app.pedagogy import topics
from app.pedagogy.generators import SKILLS, can_generate, generate_classic, setting_levels
from app.realtime.rooms import round_question, sanitize_settings


def test_every_classic_question_of_a_topic_skill_has_a_known_topic():
    rng = random.Random(1)
    for skill, entries in topics.TOPICS.items():
        keys = {k for k, _ in entries}
        s = SKILLS[skill]
        for lv in range(s.min_level, s.max_level + 1):
            if not can_generate(skill, lv):
                continue
            for _ in range(80):
                q = generate_classic(skill, lv, rng)
                assert q.topic in keys, (skill, lv, q.prompt)


def test_each_topic_exists_somewhere():
    for skill, entries in topics.TOPICS.items():
        assert set(topics.topic_levels(skill)) == {k for k, _ in entries}, skill


def test_round_question_respects_the_topic_and_the_closest_level():
    rng = random.Random(2)
    for skill in topics.TOPICS:
        for topic, levels in topics.topic_levels(skill).items():
            settings = sanitize_settings({"skill": skill, "topic": topic, "level": 9})
            assert settings["topic"] == topic and settings["level"] in levels
            for _ in range(5):
                q = round_question(settings, rng, deque(maxlen=20))
                assert q.topic == topic and q.level == settings["level"], (skill, topic, q.prompt)


def test_topic_settings_are_validated():
    assert sanitize_settings({"skill": "sciences", "topic": "inconnu"})["topic"] is None
    assert sanitize_settings({"skill": "equations", "topic": "plus"})["topic"] is None
    s = sanitize_settings({"skill": "posees", "topic": "division", "level": 0})
    assert s["topic"] == "division" and s["level"] == 5
    # changer de notion efface le sous-thème qui n'existe pas pour elle
    assert sanitize_settings({"skill": "tables"}, base=s)["topic"] is None
    # un seul niveau par cran : de 1 à 9, les niveaux 4 et 5 sont tous deux « moyen »
    assert setting_levels(1, 9, (4, 5, 6)) == [4, 6]
