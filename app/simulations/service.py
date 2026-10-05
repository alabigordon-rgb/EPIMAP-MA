from __future__ import annotations

from base64 import urlsafe_b64decode, urlsafe_b64encode
from datetime import datetime
from typing import Any

from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session, load_only

from app.auth.models import User
from app.simulations.models import Simulation

#: Ce que la liste renvoie par défaut. Assez pour le tableau de bord, assez peu
#: pour que la requête reste légère quand l'historique s'allonge.
DEFAULT_LIMIT = 20
MAX_LIMIT = 100


def record(
    session: Session,
    user: User,
    scope: str,
    request: dict[str, Any],
    result: dict[str, Any],
) -> Simulation:
    """Store a finished run and return it.

    Called from the simulation endpoints once the computation succeeded: a run
    that raised has nothing to keep.
    """
    scenario = result["scenario"]
    # Les colonnes résumées ne sont renseignées que pour ce qui en a. Un calcul
    # instantané n'a pas de pic : la colonne reste vide plutôt que de porter un
    # zéro qu'on lirait comme un résultat.
    # « kpis » pour ce qui déroule une trajectoire, « resume » pour ce qui
    # compare des scénarios. Un calcul instantané n'a ni l'un ni l'autre, et
    # ses colonnes restent vides plutôt que de porter un zéro.
    kpis = result.get("kpis") or result.get("resume") or {}

    def nombre(valeur: Any) -> float | None:
        return None if valeur is None else float(valeur)

    simulation = Simulation(
        user_id=user.id,
        scope=scope,
        contact_set_label=scenario["contact_set_label"],
        context_label=scenario["context_label"],
        horizon_days=nombre(scenario.get("horizon_days")),
        solver=scenario.get("solver"),
        peak_infectious=nombre(kpis.get("peak_infectious")),
        peak_day=nombre(kpis.get("peak_day")),
        attack_rate_percent=nombre(kpis.get("attack_rate_percent")),
        request=request,
        result=result,
    )
    session.add(simulation)
    session.commit()
    session.refresh(simulation)
    return simulation


def list_for(
    session: Session, user: User, limit: int = DEFAULT_LIMIT, cursor: str | None = None
) -> list[Simulation]:
    """Most recent first."""
    limite = max(1, min(limit, MAX_LIMIT))
    requete = (
        select(Simulation)
        .options(
            load_only(
                Simulation.id,
                Simulation.created_at,
                Simulation.scope,
                Simulation.contact_set_label,
                Simulation.context_label,
                Simulation.horizon_days,
                Simulation.solver,
                Simulation.peak_infectious,
                Simulation.peak_day,
                Simulation.attack_rate_percent,
            )
        )
        .where(Simulation.user_id == user.id)
        .order_by(Simulation.created_at.desc(), Simulation.id.desc())
        .limit(limite)
    )
    if cursor:
        try:
            date, identifiant = urlsafe_b64decode(cursor.encode()).decode().rsplit("|", 1)
            before_date, before_id = datetime.fromisoformat(date), int(identifiant)
            if not 1 <= before_id <= 2**63 - 1:
                raise ValueError("Identifiant de curseur hors limites.")
        except (ValueError, UnicodeError) as exc:
            raise ValueError("Curseur d'historique invalide.") from exc
        requete = requete.where(
            or_(
                Simulation.created_at < before_date,
                and_(Simulation.created_at == before_date, Simulation.id < before_id),
            )
        )
    return list(session.scalars(requete))


def encode_cursor(simulation: Simulation) -> str:
    return urlsafe_b64encode(
        f"{simulation.created_at.isoformat()}|{simulation.id}".encode()
    ).decode()


def get_for(session: Session, user: User, simulation_id: int) -> Simulation | None:
    """One run, on condition that it belongs to the caller.

    The ownership test is part of the query rather than a check afterwards:
    an unknown identifier and someone else's identifier must be
    indistinguishable, or the endpoint says which runs exist.
    """
    requete = select(Simulation).where(
        Simulation.id == simulation_id, Simulation.user_id == user.id
    )
    return session.scalar(requete)


def delete_for(session: Session, user: User, simulation_id: int) -> bool:
    simulation = get_for(session, user, simulation_id)
    if simulation is None:
        return False
    session.delete(simulation)
    session.commit()
    return True
