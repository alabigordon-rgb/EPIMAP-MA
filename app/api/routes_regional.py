from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from app.auth.dependencies import current_user
from app.auth.models import User
from app.schemas import RegionalSimulationRequest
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
    _user: User = Depends(current_user),
):
    """Run the metapopulation over the 12 regions.

    Requires an account, like the national endpoint: it is the call that costs
    CPU. No transition switch here -- nothing predating accounts calls it.
    """
    try:
        return run_regional_simulation(payload)
    except (KeyError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=f"Simulation failed: {exc}") from exc
