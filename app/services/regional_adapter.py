from __future__ import annotations

from typing import Any

import numpy as np
from scipy.integrate import trapezoid

from app.schemas import RegionalSimulationRequest
from app.services.indicators import (
    ALERTE,
    NOTE,
    build_kpis,
    incidence_last_days,
    remarque,
    shared_notices,
)
from app.services.model_adapter import (
    CONTACT_LABELS,
    _contact_matrix,
    _contexts_for_set,
    get_project_data,
)
from app.services.regional_data import get_regions
from model.seir_regional import RegionalConfig, simulate_regions

#: Below this many infectious, a region is not considered reached. One person is
#: the smallest unit that means anything; the compartments are continuous and
#: would otherwise report an "arrival" at a fraction of a person on day one.
ARRIVAL_THRESHOLD = 1.0


def _arrival_day(t: np.ndarray, infectious: np.ndarray) -> float | None:
    """First day the region carries at least one infectious person."""
    reached = np.flatnonzero(infectious >= ARRIVAL_THRESHOLD)
    return float(t[reached[0]]) if reached.size else None


def _region_breakdown(
    result: dict[str, Any], request: RegionalSimulationRequest, gammaE: float
) -> list[dict[str, Any]]:
    """Per-region indicators, on the same definitions as the national ones."""
    t = np.asarray(result["t"], dtype=float)
    by_region = result["by_context"]  # temps x compartiment x région
    regions = result["regions"]
    beta = result["beta_by_region_resolved"]
    exchanges = result["exchange_matrix"]
    populations = np.array([r.population for r in regions], dtype=float)

    lignes = []
    for k, region in enumerate(regions):
        S = by_region[:, 0, k]
        E = by_region[:, 1, k]
        I = by_region[:, 2, k]
        initial_population = float(by_region[0, :, k].sum())

        peak_index = int(np.argmax(I))
        incidence_7d = incidence_last_days(t, E, gammaE, 7.0)
        # The attack rate compares to the region's own starting population, so
        # a small region is not flattened by the national scale.
        attack = 100.0 * (initial_population - float(S[-1])) / max(initial_population, 1.0)

        lignes.append(
            {
                "id": region.id,
                "nom": region.name,
                "population": float(region.population),
                "peak_infectious": float(I[peak_index]),
                "peak_day": float(t[peak_index]),
                "peak_prevalence_percent": (
                    100.0 * float(I[peak_index]) / max(initial_population, 1.0)
                ),
                "attack_rate_percent": attack,
                "cumulative_incidence": float(trapezoid(gammaE * E, t)),
                "incidence_7d": incidence_7d,
                "incidence_7d_per_100k": 100000.0 * incidence_7d / max(initial_population, 1.0),
                "arrival_day": _arrival_day(t, I),
                "infectious_final": float(I[-1]),
                "beta": float(beta[k]),
                "daily_departure_rate": float(exchanges[k].sum()),
                "daily_departures": float(exchanges[k].sum() * populations[k]),
            }
        )
    return lignes


def _build_config(request: RegionalSimulationRequest) -> RegionalConfig:
    model_config = request.model_dump(
        exclude={
            "contact_set",
            "context",
            "regions",
            "mobility_rate",
            "gravity_attraction",
            "gravity_decay",
            "initial_distribution",
            "seed_region",
        }
    )
    cfg = RegionalConfig(**model_config)
    cfg.mobility_rate = request.mobility_rate
    cfg.gravity_attraction = request.gravity_attraction
    cfg.gravity_decay = request.gravity_decay
    cfg.initial_distribution = request.initial_distribution
    cfg.seed_region = request.seed_region
    cfg.beta_by_region = {o.region: o.beta for o in request.regions if o.beta is not None}
    cfg.mobility_by_region = {
        o.region: o.mobility for o in request.regions if o.mobility is not None
    }
    return cfg


def validate_request(request: RegionalSimulationRequest) -> None:
    known = {r.id for r in get_regions()}
    unknown = sorted({o.region for o in request.regions} - known)
    if unknown:
        raise ValueError(f"Unknown region(s): {', '.join(unknown)}")
    if request.initial_distribution == "focus":
        if request.seed_region is None:
            raise ValueError("A focus scenario requires seed_region.")
        if request.seed_region not in known:
            raise ValueError(f"Unknown seed region: {request.seed_region}")


def _regional_notices(
    request: RegionalSimulationRequest, breakdown: list[dict[str, Any]]
) -> list[dict[str, str]]:
    """Remarques propres à l'échelle régionale.

    Les deux premières sont des limites du modèle, vraies à chaque exécution :
    les afficher comme des alertes reviendrait à crier en permanence. Ce qui
    dépend du scénario — une mobilité nulle choisie par l'utilisateur — reste
    une alerte.
    """
    remarques: list[dict[str, str]] = [
        remarque(
            "pyramide-nationale",
            NOTE,
            "Chaque région reçoit la pyramide des âges nationale : le paquet scientifique ne "
            "fournit pas de pyramide régionale. Une région plus jeune que la moyenne verrait un "
            "retrait mortalité plus faible que celui affiché.",
        )
    ]

    if not any(o.beta is not None for o in request.regions):
        remarques.append(
            remarque(
                "beta-national-partout",
                NOTE,
                "Aucun β régional n'a été renseigné : la transmission est celle du modèle "
                "national dans les 12 régions. Les écarts observés ne viennent donc que de la "
                "mobilité et du foyer initial, pas de différences locales de transmission.",
            )
        )

    if request.mobility_rate == 0:
        remarques.append(
            remarque(
                "mobilite-nulle",
                ALERTE,
                "La mobilité est nulle : les 12 régions évoluent côte à côte sans aucun échange. "
                "Une région non amorcée reste indemne quoi qu'il arrive ailleurs.",
            )
        )

    jamais = [r["nom"] for r in breakdown if r["arrival_day"] is None]
    if jamais:
        remarques.append(
            remarque(
                "regions-jamais-atteintes",
                NOTE,
                f"Épidémie jamais établie dans : {', '.join(jamais)} (moins d'un cas infectieux "
                "sur tout l'horizon).",
            )
        )

    return remarques


def regions_reference() -> dict[str, Any]:
    from app.services.regional_data import regions_payload

    charge = regions_payload()
    charge["defaults"] = {
        "mobility_rate": 0.005,
        "gravity_attraction": 1.0,
        "gravity_decay": 2.0,
        "initial_distribution": "focus",
        "seed_region": "casablanca-settat",
    }
    return charge


def run_regional_simulation(request: RegionalSimulationRequest) -> dict[str, Any]:
    """A metapopulation run, reported exactly like a national one.

    The national indicators are computed on the sum over regions, through the
    same ``build_kpis`` the national endpoint uses -- the tiles of the results
    page therefore cannot drift between the two scales. What is specific to this
    endpoint sits in ``regional``.
    """
    validate_request(request)

    data = get_project_data()
    regions = list(get_regions())
    cfg = _build_config(request)
    matrix = _contact_matrix(data, request.contact_set, request.context)

    result = simulate_regions(
        cfg=cfg,
        data=data,
        C=matrix,
        regions=regions,
        label=f"regional:{request.contact_set}:{request.context}",
    )

    dashboard = result["dashboard"]
    metrics = result["metrics"]
    kpis = build_kpis(dashboard, metrics, cfg.gammaE, float(data.population_total), data.Nage)

    breakdown = _region_breakdown(result, request, cfg.gammaE)
    warnings = shared_notices(request.context, kpis, dashboard.get("R_effective_derived", []))
    warnings.extend(_regional_notices(request, breakdown))

    t = np.asarray(result["t"], dtype=float)
    by_region = result["by_context"]
    exchanges = result["exchange_matrix"]
    context_labels = _contexts_for_set(request.contact_set)

    return {
        "scenario": {
            "contact_set": request.contact_set,
            "contact_set_label": CONTACT_LABELS[request.contact_set],
            "context": request.context,
            "context_label": context_labels[request.context],
            "horizon_days": request.t_end,
            "solver": request.solver,
            "scope": "regional",
        },
        "inputs": {
            "beta": request.beta,
            "gammaE": request.gammaE,
            "gammaI": request.gammaI,
            "initial_exposed_per_age": request.initial_exposed_per_age,
            "initial_infectious_per_age": request.initial_infectious_per_age,
            "initial_recovered_per_age": request.initial_recovered_per_age,
        },
        "kpis": kpis,
        "curves": {
            "time_days": dashboard["time_days"],
            "S": dashboard["S"],
            "E": dashboard["E"],
            "I": dashboard["I"],
            "R": dashboard["R"],
            "R_effective_derived": dashboard.get("R_effective_derived", []),
        },
        "risk_by_age": dashboard["risk_by_age"],
        "quality": {
            "mass_balance_relative_error": result["mass_balance_relative_error"],
            "minimum_state": result["minimum_state"],
        },
        "warnings": warnings,
        "regional": {
            "mobility_rate": request.mobility_rate,
            "gravity_attraction": request.gravity_attraction,
            "gravity_decay": request.gravity_decay,
            "initial_distribution": request.initial_distribution,
            "seed_region": request.seed_region if request.initial_distribution == "focus" else None,
            "daily_movers": float(
                (exchanges.sum(axis=1) * np.array([r.population for r in regions])).sum()
            ),
            "regions": breakdown,
            # Une seule courbe par région : la prévalence est ce qu'on cartographie,
            # et les quatre compartiments quadrupleraient le poids de l'historique.
            "infectious_by_region": {
                region.id: by_region[:, 2, k].tolist() for k, region in enumerate(regions)
            },
            "time_days": t.tolist(),
        },
    }
