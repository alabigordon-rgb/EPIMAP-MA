from __future__ import annotations

import secrets
from datetime import UTC, datetime, timedelta
from functools import lru_cache

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError

from app.config import ALGORITHM, SECRET_KEY, TOKEN_TTL_HOURS

_hasher = PasswordHasher()


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password_hash: str, password: str) -> bool:
    try:
        _hasher.verify(password_hash, password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False
    return True


def needs_rehash(password_hash: str) -> bool:
    """True when the digest was produced with weaker parameters than today's.

    Raising the Argon2 cost over time is only useful if existing accounts
    follow; the login endpoint re-hashes on the fly, since that is the one
    moment the clear password is available.
    """
    try:
        return _hasher.check_needs_rehash(password_hash)
    except InvalidHashError:
        return True


@lru_cache(maxsize=1)
def _decoy_hash() -> str:
    return _hasher.hash(secrets.token_urlsafe(32))


def waste_time_like_a_verification() -> None:
    """Spend roughly the time a real verification would take.

    Without this, an unknown address answers measurably faster than a known one
    with a wrong password, which turns the login endpoint into a way of
    enumerating registered users.
    """
    verify_password(_decoy_hash(), "")


def create_token(user_id: int, version: int = 0) -> tuple[str, int]:
    """Return a signed token and its lifetime in seconds."""
    now = datetime.now(UTC)
    ttl = timedelta(hours=TOKEN_TTL_HOURS)
    payload = {
        "sub": str(user_id),
        "iat": int(now.timestamp()),
        "exp": int((now + ttl).timestamp()),
        "ver": version,
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM), int(ttl.total_seconds())


def read_token(token: str) -> tuple[int, int] | None:
    """Identifier and session version carried by a valid token, or ``None``.

    ``algorithms`` is pinned: accepting whatever the token announces is how the
    ``alg: none`` forgery works.
    """
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        # Les sessions antérieures à cette colonne restent valables jusqu'au
        # prochain changement d'identifiants (version initiale 0).
        version = payload.get("ver", 0)
        if type(version) is not int or version < 0:
            return None
        return int(payload["sub"]), version
    except (jwt.InvalidTokenError, KeyError, TypeError, ValueError):
        return None
