from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import JSON, DateTime, Float, ForeignKey, Index, String
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


class Simulation(Base):
    """One run, kept in full so it can be reopened as it was.

    ``request`` and ``result`` hold the exact payloads exchanged with the
    client. Keeping the whole result rather than recomputing it matters: the
    model, its data and its defaults will change, and a stored result must stay
    the one that was shown -- otherwise reopening a past run would quietly
    rewrite history.

    The few columns beside them are duplicated out of ``result`` on purpose:
    they let the listing be served without reading a 60 kB document per row.
    """

    __tablename__ = "simulations"
    __table_args__ = (Index("ix_simulations_user_created", "user_id", "created_at"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    # Horodaté côté Python, en UTC explicite : `now()` du serveur renvoie un
    # instant avec fuseau sous PostgreSQL et sans sous SQLite, ce qui ferait
    # deux tris différents pour la même application.
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        index=True,
    )

    scope: Mapped[str] = mapped_column(String(16))
    contact_set_label: Mapped[str] = mapped_column(String(64))
    context_label: Mapped[str] = mapped_column(String(64))
    horizon_days: Mapped[float] = mapped_column(Float)
    solver: Mapped[str] = mapped_column(String(16))

    peak_infectious: Mapped[float] = mapped_column(Float)
    peak_day: Mapped[float] = mapped_column(Float)
    attack_rate_percent: Mapped[float] = mapped_column(Float)

    request: Mapped[dict[str, Any]] = mapped_column(JSON)
    result: Mapped[dict[str, Any]] = mapped_column(JSON)
