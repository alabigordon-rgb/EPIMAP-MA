from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query

from app.auth.dependencies import protected
from app.auth.models import User
from app.schemas import NationalSimulationRequest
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
    _user: User | None = Depends(protected),
):
    """Run a national simulation.

    The only endpoint requiring an account: it is the one that costs CPU and
    the one whose results belong to someone. ``/model/metadata`` and
    ``/contacts`` stay public -- they are reference data, and the public landing
    page reads them.
    """
    try:
        return run_national_simulation(payload)
    except (KeyError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=f"Simulation failed: {exc}") from exc
