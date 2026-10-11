"""Suivi des simulations par l'administration : la file en cours et l'historique de tous.

Ni requête ni résultat dans ces réponses : l'administration voit qui calcule
quoi et quand, pas le contenu des scénarios de chacun.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, Query, Response
from pydantic import BaseModel, field_validator
from sqlalchemy import distinct, func, select
from sqlalchemy.orm import Session

from app.auth.dependencies import admin_user
from app.auth.models import User
from app.db import get_session
from app.jobs.queue import File, get_queue
from app.simulations.models import Simulation

router = APIRouter(prefix="/api/v1/admin", tags=["admin"], dependencies=[Depends(admin_user)])

#: Une tâche « terminée » dont le modèle a refusé les paramètres n'a pas abouti
#: pour autant : le suivi la distingue d'une réussite comme d'une panne.
StatutSuivi = Literal["en_attente", "en_cours", "terminee", "refusee", "echouee"]


def _utc(value: datetime) -> datetime:
    # SQLite rend les horodatages sans fuseau ; ils ont été écrits en UTC.
    return value if value.tzinfo else value.replace(tzinfo=UTC)


class TacheSuivie(BaseModel):
    job_id: str
    status: StatutSuivi
    scope: str
    user_email: str | None
    submitted_at: datetime


class Suivi(BaseModel):
    jobs: list[TacheSuivie]
    total: int
    last_7_days: int
    accounts: int
    by_scope: dict[str, int]


class SimulationSuivie(BaseModel):
    id: int
    created_at: datetime
    scope: str
    contact_set_label: str
    context_label: str
    peak_infectious: float | None
    user_name: str
    user_email: str

    @field_validator("created_at")
    @classmethod
    def utc_timestamp(cls, value: datetime) -> datetime:
        return _utc(value)


class PageSimulationsSuivies(BaseModel):
    items: list[SimulationSuivie]
    next_offset: int | None


@router.get("/monitoring", response_model=Suivi)
def monitoring(
    response: Response,
    session: Session = Depends(get_session),
    file: File = Depends(get_queue),
) -> Suivi:
    response.headers["Cache-Control"] = "no-store"
    taches = file.instantane()
    comptes = {t.user_id for _, t in taches}
    emails = dict(session.execute(select(User.id, User.email).where(User.id.in_(comptes))).all())

    def statut(tache) -> StatutSuivi:
        if tache.statut == "terminee" and not (tache.resultat or {}).get("ok"):
            return "refusee"
        return tache.statut

    depuis = datetime.now(UTC) - timedelta(days=7)
    return Suivi(
        jobs=[
            TacheSuivie(
                job_id=job_id,
                status=statut(t),
                scope=t.portee,
                user_email=emails.get(t.user_id),
                submitted_at=datetime.fromtimestamp(t.depose_a, UTC),
            )
            for job_id, t in taches
        ],
        total=session.scalar(select(func.count(Simulation.id))) or 0,
        last_7_days=session.scalar(
            select(func.count(Simulation.id)).where(Simulation.created_at >= depuis)
        )
        or 0,
        accounts=session.scalar(select(func.count(distinct(Simulation.user_id)))) or 0,
        by_scope=dict(
            session.execute(
                select(Simulation.scope, func.count(Simulation.id)).group_by(Simulation.scope)
            ).all()
        ),
    )


@router.get("/simulations", response_model=PageSimulationsSuivies)
def all_simulations(
    response: Response,
    offset: int = Query(0, ge=0),
    session: Session = Depends(get_session),
) -> PageSimulationsSuivies:
    response.headers["Cache-Control"] = "no-store"
    rows = session.execute(
        select(
            Simulation.id,
            Simulation.created_at,
            Simulation.scope,
            Simulation.contact_set_label,
            Simulation.context_label,
            Simulation.peak_infectious,
            User.name.label("user_name"),
            User.email.label("user_email"),
        )
        .join(User, User.id == Simulation.user_id)
        .order_by(Simulation.created_at.desc(), Simulation.id.desc())
        .offset(offset)
        .limit(51)
    ).all()
    return PageSimulationsSuivies(
        items=[SimulationSuivie.model_validate(r, from_attributes=True) for r in rows[:50]],
        next_offset=offset + 50 if len(rows) > 50 else None,
    )
