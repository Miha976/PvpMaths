"""Contrôle la banque de questions sur Mayotte, compte les questions et liste celles à mettre à jour."""
from app.pedagogy.culture import FACTS, LEVELS, SOURCES, SUBJECTS


if __name__ == "__main__":
    for s in SUBJECTS.values():
        mine = [f for f in FACTS if f.subject == s.key]
        print(f"{s.label} : {len(mine)} questions", {n: sum(f.level == n for f in mine) for n in LEVELS})
    print("Total :", len(FACTS), "| sources :", len(SOURCES), "| inutilisées :", sorted(set(SOURCES) - {s for f in FACTS for s in f.sources}))
    for f in sorted((f for f in FACTS if f.until), key=lambda f: f.until):
        print(f"  à revoir avant le {f.until} : {f.prompt}")
