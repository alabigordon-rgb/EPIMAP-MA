from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth.database import get_session
from app.auth.dependencies import current_user
from app.auth.models import User
from app.auth.schemas import AccountResponse, LoginRequest, SignupRequest, TokenResponse
from app.auth.security import (
    create_token,
    hash_password,
    needs_rehash,
    verify_password,
    waste_time_like_a_verification,
)


router = APIRouter(prefix="/api/v1/auth", tags=["auth"])

# One message for both failure cases. Telling the caller which half was wrong
# would say whether an address is registered.
_BAD_CREDENTIALS = "Adresse e-mail ou mot de passe incorrect."


def _account(user: User) -> AccountResponse:
    return AccountResponse(id=user.id, name=user.name, email=user.email)


def _issue(user: User) -> TokenResponse:
    token, expires_in = create_token(user.id)
    return TokenResponse(access_token=token, expires_in=expires_in, account=_account(user))


@router.post("/signup", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def signup(payload: SignupRequest, session: Session = Depends(get_session)) -> TokenResponse:
    user = User(
        email=payload.email,
        name=payload.name,
        password_hash=hash_password(payload.password),
    )
    session.add(user)
    try:
        session.commit()
    except IntegrityError as exc:
        # The unique index is what actually decides, not a prior SELECT: two
        # simultaneous signups would both pass such a check.
        session.rollback()
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            detail="Un compte existe déjà pour cette adresse.",
        ) from exc

    session.refresh(user)
    return _issue(user)


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, session: Session = Depends(get_session)) -> TokenResponse:
    user = session.scalar(select(User).where(User.email == payload.email))

    if user is None:
        waste_time_like_a_verification()
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail=_BAD_CREDENTIALS)

    if not verify_password(user.password_hash, payload.password):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail=_BAD_CREDENTIALS)

    if needs_rehash(user.password_hash):
        user.password_hash = hash_password(payload.password)
        session.commit()

    return _issue(user)


@router.get("/me", response_model=AccountResponse)
def me(user: User = Depends(current_user)) -> AccountResponse:
    """Used by the interface at startup to confirm a stored token is still valid."""
    return _account(user)
