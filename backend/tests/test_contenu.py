"""Le format partagé avec l'outil d'édition : les questions en ressortent identiques, et une erreur bloque tout."""
import copy
import json
import subprocess
import sys
from dataclasses import replace
from datetime import date
from pathlib import Path

import pytest

import contenu
from app.pedagogy import culture

BANQUE = contenu.lire_toml(culture.DIRECTORY)


def test_toml_round_trip(tmp_path):
    contenu.ecrire_toml(BANQUE, tmp_path)
    assert contenu.lire_toml(tmp_path) == BANQUE
    assert culture.load(tmp_path) == culture.FACTS


def test_json_round_trip():
    assert contenu.depuis_json(json.loads(json.dumps(contenu.vers_json(BANQUE)))) == BANQUE


def test_awkward_text_survives(tmp_path):
    q = replace(BANQUE.questions[0], question='Un "guillemet", un \\ et 🐢\n\x7f ?', jusqu_au=date(2030, 1, 2))
    banque = contenu.Banque((q,), BANQUE.sources)
    contenu.ecrire_toml(banque, tmp_path)
    assert contenu.lire_toml(tmp_path) == banque


def test_all_problems_are_listed():
    q = replace(BANQUE.questions[0], niveau=9, choix=("a", "A "), explication=" ", source="x", question="?" * 141)
    assert len(contenu.problemes(q, BANQUE.sources)) == 6


@pytest.mark.parametrize("change", [
    lambda d: d.update(format=99),
    lambda d: d.pop("sources"),
    lambda d: d["questions"].append(d["questions"][0]),
    lambda d: d["questions"].append(None),
    lambda d: d["questions"][0].update(matiere="cuisine"),
    lambda d: d["questions"][0].update(jusqu_au="bientôt"),
    lambda d: d["questions"][0].update(choix="abcd"),
    lambda d: d["questions"][0].update(id=["a"]),
    lambda d: d["sources"]["cnes"].update(url="http://a.fr"),
    lambda d: d["sources"]["cnes"].update(verifie=None),
])
def test_bad_publication_is_refused(change):
    data = copy.deepcopy(contenu.vers_json(BANQUE))
    change(data)
    with pytest.raises(contenu.ContenuError):
        contenu.depuis_json(data)


def test_package_does_not_need_the_game():
    code = "import sys, contenu; assert not {'flask', 'app', 'psycopg'} & set(sys.modules)"
    subprocess.run([sys.executable, "-c", code], cwd=Path(__file__).parent.parent, check=True)
