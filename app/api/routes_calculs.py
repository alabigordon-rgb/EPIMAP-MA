from __future__ import annotations

from fastapi import APIRouter, Depends, status
from rq import Queue

from app.api.deposer import deposer
from app.auth.dependencies import current_user
from app.auth.models import User
from app.jobs.queue import get_queue
from app.jobs.schemas import TacheAcceptee
from app.jobs.tasks import (
    executer_force_infection,
    executer_matrice_de_contact,
    executer_simulation_reseau,
)
from app.schemas import (
    ContactMatrixRequest,
    ForceOfInfectionRequest,
    NetworkSimulationRequest,
)

router = APIRouter(prefix="/api/v1", tags=["calculs"])


@router.post(
    "/contact-matrix/run",
    status_code=status.HTTP_202_ACCEPTED,
    response_model=TacheAcceptee,
)
def lancer_matrice_de_contact(
    payload: ContactMatrixRequest,
    user: User = Depends(current_user),
    file: Queue = Depends(get_queue),
) -> TacheAcceptee:
    """La matrice de contacts choisie, et ce qu'on en lit directement.

    Passe par la file comme le reste, bien que le calcul soit instantané : une
    seule voie de dépôt et de suivi vaut mieux que deux, et l'interface n'a
    ainsi qu'un cas à traiter. La tâche est terminée dès le premier sondage.
    """
    return deposer(executer_matrice_de_contact, payload, user, file)


@router.post(
    "/force-of-infection/run",
    status_code=status.HTTP_202_ACCEPTED,
    response_model=TacheAcceptee,
)
def lancer_force_infection(
    payload: ForceOfInfectionRequest,
    user: User = Depends(current_user),
    file: Queue = Depends(get_queue),
) -> TacheAcceptee:
    """λᵢ = β · Σⱼ Cᵢⱼ · (Iⱼ/Nⱼ), pour la prévalence fournie."""
    return deposer(executer_force_infection, payload, user, file)


@router.post(
    "/network/simulate",
    status_code=status.HTTP_202_ACCEPTED,
    response_model=TacheAcceptee,
)
def lancer_simulation_reseau(
    payload: NetworkSimulationRequest,
    user: User = Depends(current_user),
    file: Queue = Depends(get_queue),
) -> TacheAcceptee:
    """Compare huit scénarios d'intervention sur les cinq contextes sociaux.

    Le seul des trois à être une vraie simulation, et le plus lourd : environ
    vingt secondes pour les huit scénarios.
    """
    return deposer(executer_simulation_reseau, payload, user, file)
