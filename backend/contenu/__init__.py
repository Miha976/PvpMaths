"""Les questions sur Mayotte : format, règles de contrôle, lecture et écriture.

Partagé par le jeu et par l'outil d'édition : ce paquet n'utilise que la bibliothèque standard (ni Flask, ni base).
"""
from .format import Banque, Question, Source, depuis_json, ecrire_toml, lire_toml, vers_json
from .regles import CHOIX_MIN, MATIERES, MAX_CHOIX, MAX_ENONCE, NIVEAUX, ContenuError, controler, problemes, problemes_source

__all__ = ["Banque", "Question", "Source", "depuis_json", "ecrire_toml", "lire_toml", "vers_json", "CHOIX_MIN", "MATIERES",
           "MAX_CHOIX", "MAX_ENONCE", "NIVEAUX", "ContenuError", "controler", "problemes", "problemes_source"]
