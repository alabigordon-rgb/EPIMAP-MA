from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, field_validator


class SimulationSummary(BaseModel):
    """What the listing needs, and nothing more.

    A stored result weighs about 60 kB; returning twenty of them to draw a list
    of six lines would be paid on every visit to the dashboard.
    """

    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime
    scope: str
    contact_set_label: str
    context_label: str
    #: Absents pour les calculs instantanés — matrice de contacts, force
    #: d'infection — qui n'ont pas d'axe temporel.
    horizon_days: float | None = None
    solver: str | None = None
    peak_infectious: float | None = None
    peak_day: float | None = None
    attack_rate_percent: float | None = None

    @field_validator("created_at")
    @classmethod
    def utc_timestamp(cls, value: datetime) -> datetime:
        return value if value.tzinfo else value.replace(tzinfo=UTC)


class SimulationDetail(SimulationSummary):
    """One run, as it was run and as it was shown."""

    request: dict[str, Any]
    result: dict[str, Any]


class SimulationPage(BaseModel):
    items: list[SimulationSummary]
    next_cursor: str | None = None
