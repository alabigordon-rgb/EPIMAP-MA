from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status

from app.api.deposer import deposer
from app.auth.dependencies import current_user
from app.auth.models import User
from app.jobs.queue import File, get_queue
from app.jobs.schemas import TacheAcceptee
from app.jobs.tasks import executer_simulation_regionale
from app.modeles.routes import modele_ouvert
from app.schemas import RegionalSimulationRequest
from app.services.regional_adapter import regions_reference, validate_request

router = APIRouter(prefix="/api/v1/regional", tags=["regional"])


@router.get("/regions")
def get_regions_reference():
    """The 12 regions a simulation runs on, with their sources.

    Public, like the contact matrices: these are inputs one must be able to
    inspect before trusting a result.
    """
    return regions_reference()


@router.post(
    "/simulate",
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(modele_ouvert("regional"))],
    response_model=TacheAcceptee,
)
def simulate_regional(
    payload: RegionalSimulationRequest,
    user: User = Depends(current_user),
    file: File = Depends(get_queue),
) -> TacheAcceptee:
    """Déposer une simulation régionale en file.

    C'est l'échelle qui motive la file : selon le solveur et l'horizon, le
    calcul va de 0,3 à 22 secondes.
    """
    try:
        validate_request(payload)
    except (KeyError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    return deposer(executer_simulation_regionale, payload, user, file)
