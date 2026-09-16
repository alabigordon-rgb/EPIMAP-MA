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
                "\"import secrets; print(secrets.token_urlsafe(48))\""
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


def _read_require_auth() -> bool:
    """Whether the protected endpoints actually reject anonymous callers.

    Transition switch. The Jinja page still served at ``/`` predates accounts
    and calls ``/api/v1/national/simulate`` anonymously; setting
    ``EPIMAP_REQUIRE_AUTH=0`` keeps it working while the React interface is
    being rolled out. Enforcement is the default -- opting out has to be a
    deliberate act, and it is logged at startup.
    """
    return os.environ.get("EPIMAP_REQUIRE_AUTH", "1").strip().lower() not in {
        "0",
        "false",
        "no",
        "off",
    }


SECRET_KEY = _read_secret_key()
TOKEN_TTL_HOURS = _read_token_ttl_hours()
REQUIRE_AUTH = _read_require_auth()

#: A single SQLite file, kept out of version control. Point ``EPIMAP_DB_URL`` at
#: PostgreSQL the day several processes need to share the accounts.
DATABASE_URL = os.environ.get("EPIMAP_DB_URL") or f"sqlite:///{REPO_ROOT / 'data' / 'epimap.db'}"
