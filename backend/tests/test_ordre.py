"""« Remettre dans l'ordre » : questions de culture (`ordre` dans les TOML) et rangements de nombres (ranger.py)."""
import random
from collections import deque

from app.pedagogy import culture, ranger, timing, topics
from app.pedagogy.generators import Question, check_answer, generate_classic, order_question
from app.realtime.rooms import round_question, sanitize_settings


def test_order_question_encoding_and_checking():
    rng = random.Random(1)
    for _ in range(200):
        items = ["a", "b", "c", "d", "e"]
        q = order_question("histoire", 2, "Range", items, rng, ["x"])
        assert q.order != items and sorted(q.order) == items  # mélangé, jamais déjà rangé
        answer = str(int(q.answer))
        assert [q.order[int(d) - 1] for d in answer] == items
        assert check_answer(q, answer) and not check_answer(q, answer[::-1]) and not check_answer(q, "")
        assert q.expected_label() == "a → b → c → d → e"
        assert "order" in q.public() and "answer" not in q.public()
        # survit à l'enregistrement (défis, cahier d'erreurs)
        assert Question.from_dict(q.to_dict()).order == q.order


def test_culture_order_facts():
    rng = random.Random(2)
    facts = [f for f in culture.FACTS if f.order]
    assert len(facts) >= 12
    for f in facts:
        q = culture.to_question(f, f.level, rng)
        assert q.order and sorted(q.order) == sorted(f.order) and q.template == f.id
        assert check_answer(q, str(int(q.answer)))
        assert all(s in culture.SOURCES for s in f.sources)


def test_ranging_numbers_is_in_the_right_order():
    rng = random.Random(3)
    for skill, gen in ranger.GENERATORS.items():
        for level in ranger.LEVELS[skill]:
            for _ in range(200):
                q = gen(level, rng)
                values = [float(x.replace("−", "-").replace(",", ".")) if "/" not in x
                          else int(x.split("/")[0]) / int(x.split("/")[1]) for x in q.expected_label().split(" → ")]
                up = "du plus petit" in q.prompt
                assert values == sorted(values, reverse=not up), (skill, level, q.expected_label())
                assert len(set(values)) == len(values) >= 4


def test_ranging_shows_up_in_training_and_has_a_topic():
    rng = random.Random(4)
    seen = {k: 0 for k in ranger.GENERATORS}
    for skill in seen:
        for _ in range(300):
            q = generate_classic(skill, 7, rng)
            if q.order:
                seen[skill] += 1
                assert q.topic == ("comparer" if skill == "decimaux" else "ranger")
                assert timing.MIN_S <= timing.time_for(q) <= timing.MAX_S
    assert all(n > 10 for n in seen.values())
    # le sous-thème « Comparer et ranger » se règle dans un duel
    s = sanitize_settings({"skill": "relatifs", "topic": "ranger", "level": 8})
    q = round_question(s, rng, deque(maxlen=5))
    assert q.order and q.topic == "ranger"
    assert "ranger" in dict(topics.TOPICS["fractions"])
