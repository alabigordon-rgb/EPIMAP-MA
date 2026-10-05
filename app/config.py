"""Configuration de l'application, lue une fois à l'import.

Tout vient de l'environnement. Rien de sensible n'a de valeur par défaut
dans les sources : une constante partagée dans le dépôt serait la même pour
tout le monde, ce qui vide la signature des jetons de son sens.
"""

from __future__ import annotations

import logging
import os
import secrets
from pathlib import Path

logger = logging.getLogger("epimap")

REPO_ROOT = Path(__file__).resolve().parents[1]

#: JWT signature algorithm. HS256 is symmetric, which is what a single backend
#: signing and verifying its own tokens needs.
ALGORITHM = "HS256"

#: Argon2id is the current password-hashing recommendation (OWASP, RFC 9106).
#: The defaults of ``argon2-cffi`` follow that RFC and are used as-is.
MIN_PASSWORD_LENGTH = 10


def _read_secret_key() -> str:
    """Signing key, read from the environment.

    No default value is hard-coded on purpose: a shared constant in the source
    tree would let anyone forge a valid token. When the variable is missing we
    generate a random key for this process, which keeps development working
    while making every restart invalidate the tokens it issued -- a visible
    symptom rather than a silent hole.
    """
    key = os.environ.get("EPIMAP_SECRET_KEY", "").strip()
    if key:
        # RFC 7518 §3.2: an HMAC-SHA256 key shorter than the digest weakens the
        # signature. PyJWT warns about it; saying so here points at the cause.
        if len(key.encode()) < 32:
            logger.warning(
                "EPIMAP_SECRET_KEY is shorter than 32 bytes, which weakens the "
                "signature. Generate one with: python -c "
                '"import secrets; print(secrets.token_urlsafe(48))"'
            )
        return key
    logger.warning(
        "EPIMAP_SECRET_KEY is not set: a random key is generated for this "
        "process and every session will be lost on restart. Set the variable "
        "before deploying."
    )
    return secrets.token_urlsafe(48)


def _read_token_ttl_hours() -> float:
    raw = os.environ.get("EPIMAP_TOKEN_HOURS", "12")
    try:
        hours = float(raw)
    except ValueError:
        logger.warning("EPIMAP_TOKEN_HOURS=%r is not a number, falling back to 12.", raw)
        return 12.0
    return hours if hours > 0 else 12.0


def _read_int(nom: str, defaut: int) -> int:
    brut = os.environ.get(nom, "")
    try:
        valeur = int(brut)
    except ValueError:
        if brut:
            logger.warning("%s=%r is not an integer, falling back to %d.", nom, brut, defaut)
        return defaut
    return valeur if valeur > 0 else defaut


#: Plafonds des tentatives d'authentification. Les deux axes sont nécessaires :
#: par adresse contre celui qui essaie beaucoup de comptes depuis un poste, par
#: compte contre celui qui vise un compte depuis beaucoup d'adresses.
LOGIN_ATTEMPTS_PER_IP = _read_int("EPIMAP_LOGIN_ATTEMPTS_PER_IP", 20)
LOGIN_ATTEMPTS_PER_ACCOUNT = _read_int("EPIMAP_LOGIN_ATTEMPTS_PER_ACCOUNT", 8)
LOGIN_WINDOW_SECONDS = _read_int("EPIMAP_LOGIN_WINDOW_SECONDS", 300)
ACCOUNT_WINDOW_SECONDS = _read_int("EPIMAP_ACCOUNT_WINDOW_SECONDS", 900)

#: Créations de compte par adresse et par heure.
SIGNUPS_PER_IP = _read_int("EPIMAP_SIGNUPS_PER_IP", 5)
SIGNUP_WINDOW_SECONDS = _read_int("EPIMAP_SIGNUP_WINDOW_SECONDS", 3600)

#: File de tâches. En développement, un Redis local ; dans la pile Docker, le
#: service `file`, qui n'est pas publié sur l'hôte.
REDIS_URL = os.environ.get("EPIMAP_REDIS_URL") or "redis://127.0.0.1:6379/0"

#: Au-delà, la tâche est tuée. Radau sur 720 jours prend une vingtaine de
#: secondes ; cinq minutes laissent de la marge sans laisser un worker
#: immobilisé indéfiniment par un calcul parti en vrille.
JOB_TIMEOUT_SECONDS = _read_int("EPIMAP_JOB_TIMEOUT_SECONDS", 300)

#: Durée pendant laquelle le résultat d'une tâche reste lisible dans Redis. Il
#: n'a pas à être long : ce qui compte est écrit en base, pas dans la file.
RESULT_TTL_SECONDS = _read_int("EPIMAP_RESULT_TTL_SECONDS", 900)
QUEUE_TTL_SECONDS = _read_int("EPIMAP_QUEUE_TTL_SECONDS", 600)
MAX_ACTIVE_JOBS = _read_int("EPIMAP_MAX_ACTIVE_JOBS", 100)
MAX_ACCOUNT_JOBS = _read_int("EPIMAP_MAX_ACCOUNT_JOBS", 3)
SUBMISSIONS_PER_HOUR = _read_int("EPIMAP_SUBMISSIONS_PER_HOUR", 20)

SECRET_KEY = _read_secret_key()
TOKEN_TTL_HOURS = _read_token_ttl_hours()

#: A single SQLite file, kept out of version control. Point ``EPIMAP_DB_URL`` at
#: PostgreSQL the day several processes need to share the accounts.
DATABASE_URL = os.environ.get("EPIMAP_DB_URL") or f"sqlite:///{REPO_ROOT / 'data' / 'epimap.db'}"
