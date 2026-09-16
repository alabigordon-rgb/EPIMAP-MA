from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.auth.dependencies import current_user
from app.auth.models import User
from app.db import get_session
from app.schemas import RegionalSimulationRequest
from app.simulations import service as historique
from app.services.regional_adapter import regions_reference, run_regional_simulation


router = APIRouter(prefix="/api/v1/regional", tags=["regional"])


@router.get("/regions")
def get_regions_reference():
    """The 12 regions a simulation runs on, with their sources.

    Public, like the contact matrices: these are inputs one must be able to
    inspect before trusting a result.
    """
    return regions_reference()


@router.post("/simulate")
def simulate_regional(
    payload: RegionalSimulationRequest,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
):
    """Run the metapopulation over the 12 regions and keep it.

    Requires an account, like the national endpoint: it is the call that costs
    CPU. No transition switch here -- nothing predating accounts calls it.
    """
    try:
        result = run_regional_simulation(payload)
    except (KeyError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=f"Simulation failed: {exc}") from exc

    enregistree = historique.record(session, user, "regional", payload.model_dump(), result)
    result["simulation_id"] = enregistree.id
    return result
