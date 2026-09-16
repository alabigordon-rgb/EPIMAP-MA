from __future__ import annotations

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.auth.config import REQUIRE_AUTH
from app.auth.database import get_session
from app.auth.models import User
from app.auth.security import read_token


# ``auto_error=False`` so a missing header reaches us as ``None``: it lets the
# endpoint answer with its own message, and lets the transition switch below
# let the call through.
_bearer = HTTPBearer(auto_error=False, description="Jeton délivré par /api/v1/auth/login")

_UNAUTHORIZED = {"WWW-Authenticate": "Bearer"}


def _refuse(detail: str) -> HTTPException:
    return HTTPException(status.HTTP_401_UNAUTHORIZED, detail=detail, headers=_UNAUTHORIZED)


def current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    session: Session = Depends(get_session),
) -> User:
    """The account behind the request, or 401.

    Use it on any endpoint that must know who is calling.
    """
    if credentials is None:
        raise _refuse("Authentification requise.")

    user_id = read_token(credentials.credentials)
    if user_id is None:
        raise _refuse("Session expirée ou jeton invalide. Reconnectez-vous.")

    user = session.get(User, user_id)
    if user is None:
        # A valid token pointing at a deleted account.
        raise _refuse("Ce compte n'existe plus.")

    return user


def protected(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    session: Session = Depends(get_session),
) -> User | None:
    """Same check, but skipped when ``EPIMAP_REQUIRE_AUTH=0``.

    Reserved for the endpoints the pre-accounts Jinja page still calls. A token
    is still honoured when one is present, so the React interface behaves
    identically in both modes.
    """
    if not REQUIRE_AUTH and credentials is None:
        return None
    return current_user(credentials, session)
