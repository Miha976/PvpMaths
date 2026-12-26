"""Qui fait la demande ? Neon Auth prouve l'adresse e-mail ; la table `membre` décide qui peut entrer."""
from __future__ import annotations

from functools import lru_cache
from urllib.parse import urlsplit

import jwt
from flask import request

from .config import Config
from .erreurs import Refus

RANGS = {"auteur": 1, "relecteur": 2, "admin": 3}   # chaque rôle a aussi les droits des précédents


@lru_cache(maxsize=4)
def _cles(url: str) -> jwt.PyJWKClient:
    return jwt.PyJWKClient(f"{url}/.well-known/jwks.json", cache_keys=True, timeout=10)


def _email(cfg: Config, jeton: str) -> str:
    if cfg.dev:
        return jeton.removeprefix("dev:") if jeton.startswith("dev:") else ""
    u = urlsplit(cfg.auth_url)
    origine = f"{u.scheme}://{u.netloc}"
    try:
        cle = _cles(cfg.auth_url).get_signing_key_from_jwt(jeton).key
        infos = jwt.decode(jeton, cle, algorithms=["EdDSA"], issuer=origine, audience=origine,
                           options={"require": ["exp", "iss", "aud"]})
    except jwt.PyJWKClientConnectionError:
        raise Refus("Le service de connexion ne répond pas. Réessaie dans un instant.", 503) from None
    except jwt.PyJWTError:
        return ""
    # l'inscription est ouverte chez Neon : sans adresse vérifiée, on pourrait s'inscrire avec celle d'un membre
    if infos.get("emailVerified") is not True or infos.get("banned"):
        return ""
    return str(infos.get("email") or "")


def membre_courant(c, cfg: Config, role: str = "auteur") -> dict:
    jeton = request.headers.get("Authorization", "").removeprefix("Bearer ").strip()
    email = _email(cfg, jeton).lower() if jeton else ""
    if not email:
        raise Refus("Connecte-toi pour continuer.", 401)
    m = c.execute("SELECT id, email, nom, role FROM contenu.membre WHERE email = %s AND actif", (email,)).fetchone()
    if not m:
        raise Refus("Cette adresse n'est pas invitée dans l'outil.", 403)
    if RANGS[m["role"]] < RANGS[role]:
        raise Refus("Ton rôle ne permet pas de faire cela.", 403)
    return m
