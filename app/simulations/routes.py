from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from app.auth.dependencies import current_user
from app.auth.models import User
from app.db import get_session
from app.simulations import service
from app.simulations.schemas import SimulationDetail, SimulationPage, SimulationSummary

router = APIRouter(prefix="/api/v1/simulations", tags=["simulations"])


@router.get("", response_model=list[SimulationSummary])
def list_simulations(
    limit: int = Query(service.DEFAULT_LIMIT, ge=1, le=service.MAX_LIMIT),
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> list[SimulationSummary]:
    """The caller's own runs, most recent first, without their payloads."""
    return [SimulationSummary.model_validate(s) for s in service.list_for(session, user, limit)]


@router.get("/page", response_model=SimulationPage)
def page_simulations(
    limit: int = Query(service.DEFAULT_LIMIT, ge=1, le=service.MAX_LIMIT - 1),
    cursor: str | None = Query(None, max_length=256),
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> SimulationPage:
    try:
        rows = service.list_for(session, user, limit + 1, cursor)
    except ValueError as exc:
        raise HTTPException(422, detail=str(exc)) from exc
    items = rows[:limit]
    return SimulationPage(
        items=[SimulationSummary.model_validate(s) for s in items],
        next_cursor=service.encode_cursor(items[-1]) if len(rows) > limit else None,
    )


@router.get("/{simulation_id}", response_model=SimulationDetail)
def get_simulation(
    simulation_id: int,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> SimulationDetail:
    simulation = service.get_for(session, user, simulation_id)
    if simulation is None:
        # Même réponse pour un identifiant inconnu et pour celui d'un autre
        # compte : distinguer les deux dirait quelles simulations existent.
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Simulation introuvable.")
    return SimulationDetail.model_validate(simulation)


@router.delete("/{simulation_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_simulation(
    simulation_id: int,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> Response:
    if not service.delete_for(session, user, simulation_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Simulation introuvable.")
    return Response(status_code=status.HTTP_204_NO_CONTENT)
