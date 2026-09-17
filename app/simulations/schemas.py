from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict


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
    horizon_days: float
    solver: str
    peak_infectious: float
    peak_day: float
    attack_rate_percent: float


class SimulationDetail(SimulationSummary):
    """One run, as it was run and as it was shown."""

    request: dict[str, Any]
    result: dict[str, Any]
