from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.auth.dependencies import protected
from app.auth.models import User
from app.db import get_session
from app.schemas import NationalSimulationRequest
from app.simulations import service as historique
from app.services.model_adapter import (
    contact_matrix_payload,
    model_metadata,
    run_national_simulation,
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


@router.post("/national/simulate")
def simulate_national(
    payload: NationalSimulationRequest,
    user: User | None = Depends(protected),
    session: Session = Depends(get_session),
):
    """Run a national simulation and keep it.

    Requires an account: it is the call that costs CPU and the one whose
    results belong to someone. ``/model/metadata`` and ``/contacts`` stay
    public -- they are reference data, and the public landing page reads them.

    ``user`` is ``None`` only in the transition mode that still lets the old
    Jinja page through; there is nobody to file the run under, so it is not
    stored.
    """
    try:
        result = run_national_simulation(payload)
    except (KeyError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=f"Simulation failed: {exc}") from exc

    if user is not None:
        enregistree = historique.record(
            session, user, "national", payload.model_dump(), result
        )
        result["simulation_id"] = enregistree.id
    return result
