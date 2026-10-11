from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.api.deposer import deposer
from app.auth.dependencies import current_user
from app.auth.models import User
from app.jobs.queue import File, get_queue
from app.jobs.schemas import TacheAcceptee
from app.jobs.tasks import executer_simulation_nationale
from app.modeles.routes import modele_ouvert
from app.schemas import NationalSimulationRequest
from app.services.model_adapter import (
    contact_matrix_payload,
    model_metadata,
    validate_request,
)

router = APIRouter(prefix="/api/v1", tags=["national"])


@router.get("/model/metadata")
def get_model_metadata():
    return model_metadata()


@router.get("/contacts")
def get_contact_matrix(
    contact_set: str = Query("normal"),
    context: str = Query("school"),
):
    try:
        return contact_matrix_payload(contact_set, context)
    except (KeyError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post(
    "/national/simulate",
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(modele_ouvert("national"))],
    response_model=TacheAcceptee,
)
def simulate_national(
    payload: NationalSimulationRequest,
    user: User = Depends(current_user),
    file: File = Depends(get_queue),
) -> TacheAcceptee:
    """Déposer une simulation nationale en file.

    202 et non 200 : la requête est *acceptée*, pas honorée. Le calcul aura
    lieu dans un worker, et l'interface suivra son avancement sur
    /api/v1/jobs/{job_id}.

    Requiert un compte : c'est l'appel qui consomme du calcul et dont les
    résultats appartiennent à quelqu'un. ``/model/metadata`` et ``/contacts``
    restent publics — ce sont des données de référence, lues par la page
    d'accueil publique.
    """
    try:
        validate_request(payload)
    except (KeyError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    return deposer(executer_simulation_nationale, payload, user, file)
