"""Ce que le serveur propose, en accord avec `frontend/src/features.ts`.

AnliQuiz est pour l'instant un quiz sur Mayotte : les maths (calcul, logique, sciences, défi chrono) sont masquées
dans l'appli. Le serveur sait toujours les poser ; seuls le défi du jour et les réglages par défaut des parties à
plusieurs en tiennent compte. `PVPMATHS_MATHS=1` les remet.
"""
from __future__ import annotations

import os

MATHS: bool = os.environ.get("PVPMATHS_MATHS", "0") == "1"
