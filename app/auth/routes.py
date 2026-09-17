from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth.dependencies import current_user
from app.auth.limiter import SlidingWindow
from app.auth.models import User
from app.auth.schemas import AccountResponse, LoginRequest, SignupRequest, TokenResponse
from app.auth.security import (
    create_token,
    hash_password,
    needs_rehash,
    verify_password,
    waste_time_like_a_verification,
)
from app.config import (
    ACCOUNT_WINDOW_SECONDS,
    LOGIN_ATTEMPTS_PER_ACCOUNT,
    LOGIN_ATTEMPTS_PER_IP,
    LOGIN_WINDOW_SECONDS,
    SIGNUP_WINDOW_SECONDS,
    SIGNUPS_PER_IP,
)
from app.db import get_session

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])

# One message for both failure cases. Telling the caller which half was wrong
# would say whether an address is registered.
_BAD_CREDENTIALS = "Adresse e-mail ou mot de passe incorrect."

# Deux compteurs, deux menaces distinctes : l'un contre celui qui essaie
# beaucoup de comptes depuis un poste, l'autre contre celui qui vise un compte
# depuis beaucoup d'adresses. Un seul des deux laisserait l'autre passer.
_par_adresse = SlidingWindow(LOGIN_ATTEMPTS_PER_IP, LOGIN_WINDOW_SECONDS)
_par_compte = SlidingWindow(LOGIN_ATTEMPTS_PER_ACCOUNT, ACCOUNT_WINDOW_SECONDS)
_inscriptions = SlidingWindow(SIGNUPS_PER_IP, SIGNUP_WINDOW_SECONDS)


def reinitialiser_les_plafonds() -> None:
    """Remet les compteurs à zéro. Réservé aux tests."""
    for compteur in (_par_adresse, _par_compte, _inscriptions):
        compteur.reinitialiser()


def _adresse(request: Request) -> str:
    """Adresse du client.

    Derrière un reverse proxy, uvicorn ne la renseigne correctement qu'avec
    --proxy-headers et --forwarded-allow-ips. Interpréter X-Forwarded-For ici
    serait pire que de s'en passer : n'importe qui peut poser cet en-tête et
    contourner le plafond en le faisant varier.
    """
    return request.client.host if request.client else "inconnu"


def _refuser_si_trop_de_tentatives(delai: float | None, quoi: str) -> None:
    if delai is None:
        return
    raise HTTPException(
        status.HTTP_429_TOO_MANY_REQUESTS,
        detail=f"Trop de {quoi}. Réessayez dans {int(delai // 60) + 1} minute(s).",
        headers={"Retry-After": str(int(delai))},
    )


def _account(user: User) -> AccountResponse:
    return AccountResponse(id=user.id, name=user.name, email=user.email)


def _issue(user: User) -> TokenResponse:
    token, expires_in = create_token(user.id)
    return TokenResponse(access_token=token, expires_in=expires_in, account=_account(user))


@router.post("/signup", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def signup(
    payload: SignupRequest,
    request: Request,
    session: Session = Depends(get_session),
) -> TokenResponse:
    _refuser_si_trop_de_tentatives(_inscriptions.verifier(_adresse(request)), "créations de compte")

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
def login(
    payload: LoginRequest,
    request: Request,
    session: Session = Depends(get_session),
) -> TokenResponse:
    # Les deux plafonds sont éprouvés avant toute lecture en base : refuser tôt
    # évite de payer un accès disque par tentative.
    _refuser_si_trop_de_tentatives(_par_adresse.verifier(_adresse(request)), "tentatives")
    _refuser_si_trop_de_tentatives(_par_compte.verifier(payload.email), "tentatives sur ce compte")

    user = session.scalar(select(User).where(User.email == payload.email))

    if user is None:
        waste_time_like_a_verification()
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail=_BAD_CREDENTIALS)

    if not verify_password(user.password_hash, payload.password):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail=_BAD_CREDENTIALS)

    if needs_rehash(user.password_hash):
        user.password_hash = hash_password(payload.password)
        session.commit()

    # Quelqu'un qui retrouve son mot de passe au quatrième essai n'a pas à
    # rester pénalisé pour les trois précédents.
    _par_compte.oublier(payload.email)

    return _issue(user)


@router.get("/me", response_model=AccountResponse)
def me(user: User = Depends(current_user)) -> AccountResponse:
    """Used by the interface at startup to confirm a stored token is still valid."""
    return _account(user)
