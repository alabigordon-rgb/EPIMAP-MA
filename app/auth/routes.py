from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth.dependencies import admin_user, current_user
from app.auth.limiter import SlidingWindow
from app.auth.models import AccessRequest, User
from app.auth.schemas import (
    AccessRequestInput,
    AccountResponse,
    AccountUpdate,
    LoginRequest,
    TokenResponse,
)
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
_modifications = SlidingWindow(LOGIN_ATTEMPTS_PER_ACCOUNT, ACCOUNT_WINDOW_SECONDS)


def reinitialiser_les_plafonds() -> None:
    """Remet les compteurs à zéro. Réservé aux tests."""
    for compteur in (_par_adresse, _par_compte, _inscriptions, _modifications):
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
    return AccountResponse(id=user.id, name=user.name, email=user.email, role=user.role)


def _issue(user: User) -> TokenResponse:
    token, expires_in = create_token(user.id, user.token_version)
    return TokenResponse(access_token=token, expires_in=expires_in, account=_account(user))


@router.post("/signup", include_in_schema=False)
def signup_closed():
    raise HTTPException(status.HTTP_403_FORBIDDEN, detail="Demandez un accès à un administrateur.")


@router.post("/access-requests", status_code=status.HTTP_202_ACCEPTED)
def request_access(
    payload: AccessRequestInput, request: Request, session: Session = Depends(get_session)
):
    _refuser_si_trop_de_tentatives(_inscriptions.verifier(_adresse(request)), "demandes d'accès")
    # Même réponse pour une nouvelle demande, un doublon ou un compte existant.
    if not session.scalar(select(User.id).where(User.email == payload.email)):
        session.add(AccessRequest(**payload.model_dump()))
        try:
            session.commit()
        except IntegrityError:
            session.rollback()
    return {
        "message": (
            "Votre demande a été prise en compte. Un administrateur vous contactera par e-mail."
        )
    }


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

    if not user.is_active:
        raise HTTPException(403, "Ce compte est désactivé. Contactez l'administration.")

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


@router.patch("/me", response_model=TokenResponse)
def update_account(
    payload: AccountUpdate,
    user: User = Depends(admin_user),
    session: Session = Depends(get_session),
) -> TokenResponse:
    """L'administrateur modifie son propre compte après réauthentification."""
    key = str(user.id)
    _refuser_si_trop_de_tentatives(_modifications.verifier(key), "tentatives de modification")
    if not verify_password(user.password_hash, payload.current_password.get_secret_value()):
        # Une faute de saisie n'invalide pas la session JWT déjà authentifiée.
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Le mot de passe actuel est incorrect.")

    values = {
        "name": payload.name,
        "email": payload.email,
        "token_version": user.token_version + 1,
    }
    if payload.new_password is not None:
        values["password_hash"] = hash_password(payload.new_password.get_secret_value())
    try:
        result = session.execute(
            update(User)
            .where(User.id == user.id, User.token_version == user.token_version)
            .values(**values)
        )
        if result.rowcount != 1:
            session.rollback()
            raise HTTPException(409, "Ce compte vient d'être modifié. Rechargez la page.")
        session.commit()
    except IntegrityError as exc:
        session.rollback()
        raise HTTPException(409, "Cette adresse e-mail est déjà utilisée.") from exc

    session.refresh(user)
    _modifications.oublier(key)
    return _issue(user)
