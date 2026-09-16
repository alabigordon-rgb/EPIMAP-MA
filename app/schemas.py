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


class RegionOverride(BaseModel):
    """What a user may correct for one region before launching.

    The scientific package carries no regional transmission estimate, and the
    interface's ``r0Local`` values are placeholders. Rather than pick a number
    on the user's behalf, the model runs on the national beta everywhere and
    lets whoever has better information say so, region by region.
    """

    region: str
    #: Local transmission rate. ``None`` keeps the national ``beta``.
    beta: float | None = Field(None, ge=0, le=1)
    #: Multiplier in [0, 1] on this region's exchanges. 0 isolates it entirely,
    #: which is how a regional travel restriction is expressed.
    mobility: float | None = Field(None, ge=0, le=1)


class RegionalSimulationRequest(NationalSimulationRequest):
    """Inputs of the metapopulation endpoint.

    Inherits every national field: the epidemiology is the same model, so it
    keeps one definition. What is added describes only the coupling between
    regions and where the epidemic starts.
    """

    #: Daily share of the national population changing region. 0 runs the 12
    #: regions side by side without any contact between them.
    mobility_rate: float = Field(0.005, ge=0, le=0.5)
    #: Gravity exponents. 1 and 2 are the classic form: attraction grows with
    #: the product of populations, and falls with the square of distance.
    gravity_attraction: float = Field(1.0, ge=0, le=3)
    gravity_decay: float = Field(2.0, ge=0, le=4)

    #: ``focus`` puts the whole national initial state in ``seed_region``;
    #: ``proportional`` spreads it by population share.
    initial_distribution: Literal["proportional", "focus"] = "focus"
    seed_region: str | None = "casablanca-settat"

    regions: list[RegionOverride] = Field(default_factory=list)

    @field_validator("regions")
    @classmethod
    def validate_unique_regions(cls, value: list[RegionOverride]) -> list[RegionOverride]:
        seen = [r.region for r in value]
        duplicates = {r for r in seen if seen.count(r) > 1}
        if duplicates:
            raise ValueError(f"A region appears more than once: {sorted(duplicates)}")
        return value
