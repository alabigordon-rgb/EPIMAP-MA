from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, field_validator


InitialState = float | list[float]
ContactSet = Literal["normal", "id_045m", "pd_122m", "sd_200m", "polymod"]
Solver = Literal["BDF", "RK45", "Radau", "LSODA"]


class NationalSimulationRequest(BaseModel):
    """Inputs accepted by the national simulation endpoint.

    A scalar initial value means "the same value in each of the 16 age classes".
    A list must contain exactly 16 non-negative values.

    ``context`` controls the contact matrix used by the simulation itself. ``all``
    reproduces the package's static scenario (sum of available contexts). Choosing
    a single context deliberately isolates that contact environment and must be
    interpreted as a scenario, not as observed surveillance data.
    """

    t_end: float = Field(180.0, gt=0, le=3650)
    output_step_days: float = Field(1.0, gt=0, le=30)
    beta: float = Field(0.0962, ge=0, le=1)
    gammaE: float = Field(1.0 / 14.0, gt=0)
    gammaI: float = Field(6.19e-4, ge=0)
    initial_exposed_per_age: InitialState = 0.0
    initial_infectious_per_age: InitialState = 1.0
    initial_recovered_per_age: InitialState = 0.0
    contact_set: ContactSet = "normal"
    context: str = "all"
    solver: Solver = "BDF"

    @field_validator(
        "initial_exposed_per_age",
        "initial_infectious_per_age",
        "initial_recovered_per_age",
    )
    @classmethod
    def validate_initial_state(cls, value: InitialState) -> InitialState:
        if isinstance(value, list):
            if len(value) != 16:
                raise ValueError("A per-age initial vector must contain exactly 16 values.")
            if any(v < 0 for v in value):
                raise ValueError("Initial values must be non-negative.")
            return value
        if value < 0:
            raise ValueError("Initial values must be non-negative.")
        return value

    @field_validator("context")
    @classmethod
    def validate_context_name(cls, value: str) -> str:
        allowed = {"all", "home", "school", "work", "public", "shop", "other"}
        if value not in allowed:
            raise ValueError(f"Unknown contact context: {value}")
        return value
