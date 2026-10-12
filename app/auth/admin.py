import secrets
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, ConfigDict, StrictBool
from sqlalchemy import delete, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from sqlalchemy.orm.exc import StaleDataError

from app.auth.dependencies import admin_user
from app.auth.models import AccessRequest, User
from app.auth.security import hash_password
from app.db import get_session
from app.simulations.models import Simulation

router = APIRouter(prefix="/api/v1/admin", tags=["admin"], dependencies=[Depends(admin_user)])


class RequestView(BaseModel):
    id: int
    first_name: str
    last_name: str
    email: str
    created_at: datetime
    user_id: int | None
    account_active: bool | None


class RequestPage(BaseModel):
    items: list[RequestView]
    next_offset: int | None


class Credentials(BaseModel):
    user_id: int
    email: str
    password: str


@router.get("/access-requests", response_model=RequestPage)
def requests(
    response: Response, offset: int = Query(0, ge=0), session: Session = Depends(get_session)
):
    response.headers["Cache-Control"] = "no-store"
    rows = session.execute(
        select(AccessRequest, User.is_active)
        .outerjoin(User, User.id == AccessRequest.user_id)
        .order_by(AccessRequest.created_at.desc(), AccessRequest.id.desc())
        .offset(offset)
        .limit(51)
    ).all()
    return RequestPage(
        items=[
            RequestView(
                id=r.id,
                first_name=r.first_name,
                last_name=r.last_name,
                email=r.email,
                created_at=r.created_at,
                user_id=r.user_id,
                account_active=active,
            )
            for r, active in rows[:50]
        ],
        next_offset=offset + 50 if len(rows) > 50 else None,
    )


def find_request(request_id: int, session: Session, *, lock: bool = True) -> AccessRequest:
    query = select(AccessRequest).where(AccessRequest.id == request_id)
    row = session.scalar(query.with_for_update() if lock else query)
    if row is None:
        raise HTTPException(404, "Demande introuvable.")
    return row


@router.post("/access-requests/{request_id}/account", response_model=Credentials, status_code=201)
def create_account(request_id: int, response: Response, session: Session = Depends(get_session)):
    response.headers["Cache-Control"] = "no-store"
    row = find_request(request_id, session)
    if row.user_id is not None or session.scalar(select(User.id).where(User.email == row.email)):
        raise HTTPException(409, "Un compte existe déjà pour cette demande.")
    password = secrets.token_urlsafe(18)
    user = User(
        name=f"{row.first_name} {row.last_name}",
        email=row.email,
        password_hash=hash_password(password),
        role="user",
    )
    session.add(user)
    try:
        session.flush()
        row.user_id = user.id
        session.commit()
    except (IntegrityError, StaleDataError) as exc:
        session.rollback()
        raise HTTPException(409, "Un compte existe déjà pour cette adresse.") from exc
    return Credentials(user_id=user.id, email=row.email, password=password)


@router.post("/access-requests/{request_id}/password", response_model=Credentials)
def reset_password(request_id: int, response: Response, session: Session = Depends(get_session)):
    response.headers["Cache-Control"] = "no-store"
    # Seul User est modifié ici. Ne pas verrouiller la demande puis le compte :
    # la suppression prend ces verrous dans l'autre sens sur PostgreSQL.
    row = find_request(request_id, session, lock=False)
    user = session.get(User, row.user_id) if row.user_id is not None else None
    if user is None:
        raise HTTPException(409, "Créez d'abord le compte.")
    if user.role != "user":
        raise HTTPException(
            403, "Ce compte ne peut pas être réinitialisé depuis une demande d'accès."
        )
    if not user.is_active:
        raise HTTPException(409, "Réactivez ce compte avant de préparer de nouveaux identifiants.")
    password = secrets.token_urlsafe(18)
    result = session.execute(
        update(User)
        .where(User.id == user.id, User.role == "user", User.is_active.is_(True))
        .values(password_hash=hash_password(password), token_version=User.token_version + 1)
    )
    if result.rowcount != 1:
        session.rollback()
        raise HTTPException(409, "Ce compte vient d'être modifié. Actualisez la liste.")
    session.commit()
    return Credentials(user_id=user.id, email=user.email, password=password)


class UserView(BaseModel):
    id: int
    name: str
    email: str
    is_active: bool
    created_at: datetime


class UserPage(BaseModel):
    items: list[UserView]
    next_offset: int | None


class AccountStatus(BaseModel):
    model_config = ConfigDict(extra="forbid")
    is_active: StrictBool


@router.get("/users", response_model=UserPage)
def users(offset: int = Query(0, ge=0), session: Session = Depends(get_session)):
    rows = session.scalars(
        select(User)
        .where(User.role == "user")
        .order_by(User.created_at.desc(), User.id.desc())
        .offset(offset)
        .limit(51)
    ).all()
    return UserPage(
        items=[UserView.model_validate(user, from_attributes=True) for user in rows[:50]],
        next_offset=offset + 50 if len(rows) > 50 else None,
    )


def manageable_user(user_id: int, session: Session) -> User:
    user = session.scalar(select(User).where(User.id == user_id).with_for_update())
    if user is None:
        raise HTTPException(404, "Compte introuvable.")
    if user.role != "user":
        raise HTTPException(403, "Les comptes administrateurs sont protégés contre cette action.")
    return user


@router.patch("/users/{user_id}/status", response_model=UserView)
def change_status(user_id: int, payload: AccountStatus, session: Session = Depends(get_session)):
    user = manageable_user(user_id, session)
    if user.is_active != payload.is_active:
        result = session.execute(
            update(User)
            .where(User.id == user_id, User.role == "user")
            .values(is_active=payload.is_active, token_version=User.token_version + 1)
        )
        if result.rowcount != 1:
            session.rollback()
            raise HTTPException(409, "Ce compte vient d'être modifié. Actualisez la liste.")
        session.commit()
        session.refresh(user)
    return UserView.model_validate(user, from_attributes=True)


@router.delete("/users/{user_id}", status_code=204)
def delete_user(user_id: int, session: Session = Depends(get_session)):
    user = manageable_user(user_id, session)
    # Une seule transaction, même sur une ancienne base SQLite sans cascades actives.
    session.execute(delete(Simulation).where(Simulation.user_id == user_id))
    session.execute(
        delete(AccessRequest).where(
            or_(AccessRequest.user_id == user_id, AccessRequest.email == user.email)
        )
    )
    result = session.execute(delete(User).where(User.id == user_id, User.role == "user"))
    if result.rowcount != 1:
        session.rollback()
        raise HTTPException(409, "Ce compte vient d'être modifié. Actualisez la liste.")
    session.commit()
    return Response(status_code=204)


@router.delete("/access-requests/{request_id}", status_code=204)
def reject_request(request_id: int, session: Session = Depends(get_session)):
    row = find_request(request_id, session)
    if row.user_id is not None or session.scalar(select(User.id).where(User.email == row.email)):
        raise HTTPException(409, "Un compte existe déjà. Gérez-le dans l'onglet Comptes.")
    result = session.execute(
        delete(AccessRequest).where(AccessRequest.id == request_id, AccessRequest.user_id.is_(None))
    )
    if result.rowcount != 1:
        session.rollback()
        raise HTTPException(409, "Cette demande vient d'être traitée. Actualisez la liste.")
    session.commit()
    return Response(status_code=204)
