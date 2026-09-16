from __future__ import annotations

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.models import User
from app.simulations.models import Simulation


#: Ce que la liste renvoie par défaut. Assez pour le tableau de bord, assez peu
#: pour que la requête reste légère quand l'historique s'allonge.
DEFAULT_LIMIT = 20
MAX_LIMIT = 100


def record(
    session: Session,
    user: User,
    scope: str,
    request: dict[str, Any],
    result: dict[str, Any],
) -> Simulation:
    """Store a finished run and return it.

    Called from the simulation endpoints once the computation succeeded: a run
    that raised has nothing to keep.
    """
    scenario = result["scenario"]
    kpis = result["kpis"]

    simulation = Simulation(
        user_id=user.id,
        scope=scope,
        contact_set_label=scenario["contact_set_label"],
        context_label=scenario["context_label"],
        horizon_days=float(scenario["horizon_days"]),
        solver=scenario["solver"],
        peak_infectious=float(kpis["peak_infectious"]),
        peak_day=float(kpis["peak_day"]),
        attack_rate_percent=float(kpis["attack_rate_percent"]),
        request=request,
        result=result,
    )
    session.add(simulation)
    session.commit()
    session.refresh(simulation)
    return simulation


def list_for(session: Session, user: User, limit: int = DEFAULT_LIMIT) -> list[Simulation]:
    """Most recent first."""
    limite = max(1, min(limit, MAX_LIMIT))
    requete = (
        select(Simulation)
        .where(Simulation.user_id == user.id)
        .order_by(Simulation.created_at.desc(), Simulation.id.desc())
        .limit(limite)
    )
    return list(session.scalars(requete))


def get_for(session: Session, user: User, simulation_id: int) -> Simulation | None:
    """One run, on condition that it belongs to the caller.

    The ownership test is part of the query rather than a check afterwards:
    an unknown identifier and someone else's identifier must be
    indistinguishable, or the endpoint says which runs exist.
    """
    requete = select(Simulation).where(
        Simulation.id == simulation_id, Simulation.user_id == user.id
    )
    return session.scalar(requete)


def delete_for(session: Session, user: User, simulation_id: int) -> bool:
    simulation = get_for(session, user, simulation_id)
    if simulation is None:
        return False
    session.delete(simulation)
    session.commit()
    return True
