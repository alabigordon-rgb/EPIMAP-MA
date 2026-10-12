from __future__ import annotations

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.auth.models import User
from app.auth.security import read_token
from app.db import get_session

# ``auto_error=False`` so a missing header reaches us as ``None``: the endpoint
# then answers with its own message rather than Starlette's.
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

    identity = read_token(credentials.credentials)
    if identity is None:
        raise _refuse("Session expirée ou jeton invalide. Reconnectez-vous.")

    user_id, version = identity
    user = session.get(User, user_id)
    if user is None:
        # A valid token pointing at a deleted account.
        raise _refuse("Ce compte n'existe plus.")

    if not user.is_active:
        raise _refuse("Ce compte est désactivé. Contactez l'administration.")

    if user.token_version != version:
        raise _refuse("Les identifiants ont changé. Reconnectez-vous.")

    return user


def admin_user(user: User = Depends(current_user)) -> User:
    if user.role != "admin":
        raise HTTPException(status.HTTP_403_FORBIDDEN, detail="Accès réservé aux administrateurs.")
    return user
