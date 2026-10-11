from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.dependencies import admin_user
from app.db import get_session
from app.jobs.tasks import CALCULS
from app.modeles.models import ReglageModele

router = APIRouter(prefix="/api/v1", tags=["modeles"])


class Disponibilite(BaseModel):
    enabled: bool


def disponibilites(session: Session) -> dict[str, bool]:
    fermes = set(
        session.scalars(select(ReglageModele.scope).where(ReglageModele.enabled.is_(False)))
    )
    return {portee: portee not in fermes for portee in CALCULS}


@router.get("/models/availability")
def availability(session: Session = Depends(get_session)) -> dict[str, bool]:
    """Public, comme le catalogue : l'interface grise ce qui ne peut pas être lancé."""
    return disponibilites(session)


@router.put("/admin/models/{scope}", dependencies=[Depends(admin_user)])
def set_availability(
    scope: str, body: Disponibilite, session: Session = Depends(get_session)
) -> dict[str, bool]:
    if scope not in CALCULS:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Modèle inconnu.")
    reglage = session.get(ReglageModele, scope) or ReglageModele(scope=scope)
    reglage.enabled = body.enabled
    session.add(reglage)
    session.commit()
    return disponibilites(session)


def modele_ouvert(portee: str):
    """Dépendance des routes de calcul : un modèle fermé n'entre pas dans la file."""

    def verifier(session: Session = Depends(get_session)) -> None:
        reglage = session.get(ReglageModele, portee)
        if reglage is not None and not reglage.enabled:
            raise HTTPException(
                status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Ce modèle est momentanément désactivé par l'administration.",
            )

    return verifier
