"""Le tableau de suivi des parents : ce qui est solide, ce qui est fragile, le temps de jeu, les erreurs fréquentes.

Tout est calculé à partir de ce que la base retient déjà : l'état de chaque notion (niveau, étoiles),
le journal des réponses (notion, juste ou faux, date), l'activité (sessions et temps) et le cahier d'erreurs.
"""
from __future__ import annotations

from collections import Counter
from datetime import date, timedelta
from typing import Any

RECENT_DAYS = 14

STATUS_LABELS = {
    "solide": "Solide",
    "en_cours": "En progrès",
    "fragile": "Fragile",
    "pas_vu": "Pas encore travaillé",
}


def skill_status(level: int, answered: int, correct: int, recent_n: int, recent_ok: int, first_level: int = 1) -> str:
    """Solide, en progrès ou fragile : d'abord d'après les 14 derniers jours, sinon d'après tout l'historique.

    `first_level` : le premier niveau de la notion (hors CP). « Solide » à 3 niveaux au-dessus : le CM2 pour les
    notions de l'école, la 3e pour celles qui commencent en 5e."""
    if answered == 0 and recent_n == 0:
        return "pas_vu"
    n, ok = (recent_n, recent_ok) if recent_n >= 5 else (answered, correct)
    rate = ok / n if n else 0
    if level >= first_level + 3 or (n >= 8 and rate >= 0.85):
        return "solide"
    if n >= 5 and rate < 0.6:
        return "fragile"
    return "en_cours"


def week_bounds(today: str) -> tuple[str, str, str]:
    """(début de cette semaine, début de la semaine d'avant, lendemain d'aujourd'hui) : 7 jours glissants."""
    d = date.fromisoformat(today)
    return (d - timedelta(days=6)).isoformat(), (d - timedelta(days=13)).isoformat(), (d + timedelta(days=1)).isoformat()


def advice(pseudo: str, skills: list[dict[str, Any]], week: dict[str, Any], mistakes: list[dict[str, Any]]) -> list[str]:
    """Deux ou trois conseils concrets pour la semaine qui vient."""
    tips = []
    fragile = [s for s in skills if s["status"] == "fragile"]
    if fragile:
        names = " et ".join(f"« {s['label']} »" for s in fragile[:2])
        tips.append(f"Proposez à {pseudo} quelques entraînements courts en {names} : 10 questions par jour suffisent.")
    if week["days_played"] < 3:
        tips.append("Mieux vaut un peu chaque jour que beaucoup d'un coup : le défi du jour (5 questions) est fait pour ça.")
    if mistakes and mistakes[0]["open"] >= 3:
        tips.append(f"{mistakes[0]['open']} erreurs en « {mistakes[0]['label']} » attendent dans le cahier : "
                    "les renflouer (les épaves sur la carte) les corrige une par une.")
    solid = [s for s in skills if s["status"] == "solide"]
    if solid and len(tips) < 3:
        tips.append(f"Félicitez {pseudo} : la notion « {solid[0]['label']} » est acquise.")
    if not tips:
        tips.append(f"{pseudo} avance bien : continuez à jouer régulièrement.")
    return tips


def frequent_mistakes(rows: list[dict[str, Any]], labels: dict[str, str], limit: int = 3) -> list[dict[str, Any]]:
    """Les notions où les erreurs sont les plus nombreuses (30 derniers jours), avec deux exemples."""
    count = Counter(r["skill"] for r in rows)
    out = []
    for skill, n in count.most_common(limit):
        mine = [r for r in rows if r["skill"] == skill]
        out.append({
            "skill": skill, "label": labels.get(skill, skill), "count": n,
            "open": sum(1 for r in mine if not r["resolved"]),
            "examples": [{"prompt": r["prompt"], "given": r["given"], "expected": r["expected"]} for r in mine[-2:]][::-1],
        })
    return out
