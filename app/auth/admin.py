import secrets
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth.dependencies import admin_user
from app.auth.models import AccessRequest, User
from app.auth.security import hash_password
from app.db import get_session

router = APIRouter(prefix="/api/v1/admin", tags=["admin"], dependencies=[Depends(admin_user)])


class RequestView(BaseModel):
    id: int
    first_name: str
    last_name: str
    email: str
    created_at: datetime
    user_id: int | None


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
    rows = session.scalars(
        select(AccessRequest)
        .order_by(AccessRequest.created_at.desc(), AccessRequest.id.desc())
        .offset(offset)
        .limit(51)
    ).all()
    return RequestPage(
        items=[RequestView.model_validate(r, from_attributes=True) for r in rows[:50]],
        next_offset=offset + 50 if len(rows) > 50 else None,
    )


def find_request(request_id: int, session: Session) -> AccessRequest:
    row = session.scalar(
        select(AccessRequest).where(AccessRequest.id == request_id).with_for_update()
    )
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
    except IntegrityError as exc:
        session.rollback()
        raise HTTPException(409, "Un compte existe déjà pour cette adresse.") from exc
    return Credentials(user_id=user.id, email=row.email, password=password)


@router.post("/access-requests/{request_id}/password", response_model=Credentials)
def reset_password(request_id: int, response: Response, session: Session = Depends(get_session)):
    response.headers["Cache-Control"] = "no-store"
    row = find_request(request_id, session)
    user = session.get(User, row.user_id) if row.user_id is not None else None
    if user is None:
        raise HTTPException(409, "Créez d'abord le compte.")
    if user.role != "user":
        raise HTTPException(
            403, "Ce compte ne peut pas être réinitialisé depuis une demande d'accès."
        )
    password = secrets.token_urlsafe(18)
    user.password_hash = hash_password(password)
    user.token_version += 1
    session.commit()
    return Credentials(user_id=user.id, email=user.email, password=password)
