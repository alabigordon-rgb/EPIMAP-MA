from __future__ import annotations

from datetime import UTC, datetime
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
        default=lambda: datetime.now(UTC),
        index=True,
    )

    scope: Mapped[str] = mapped_column(String(16))
    contact_set_label: Mapped[str] = mapped_column(String(64))
    context_label: Mapped[str] = mapped_column(String(64))

    # Nullables depuis que toutes les exécutions ne sont pas des trajectoires.
    # Une matrice de contacts et une force d'infection se calculent à un
    # instant : elles n'ont ni horizon, ni solveur, ni pic. Mettre un zéro à la
    # place d'une valeur absente ferait croire à un résultat.
    horizon_days: Mapped[float | None] = mapped_column(Float, nullable=True)
    solver: Mapped[str | None] = mapped_column(String(16), nullable=True)

    peak_infectious: Mapped[float | None] = mapped_column(Float, nullable=True)
    peak_day: Mapped[float | None] = mapped_column(Float, nullable=True)
    attack_rate_percent: Mapped[float | None] = mapped_column(Float, nullable=True)

    request: Mapped[dict[str, Any]] = mapped_column(JSON)
    result: Mapped[dict[str, Any]] = mapped_column(JSON)
