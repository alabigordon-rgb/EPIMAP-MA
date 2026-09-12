from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Any

import numpy as np
from scipy.integrate import trapezoid

from app.schemas import NationalSimulationRequest
from model.seir16_morocco import (
    Config,
    ProjectData,
    load_project_data,
    simulate_single_population,
)


MODEL_DATA_DIR = Path(__file__).resolve().parents[2] / "model" / "data"

CONTACT_LABELS = {
    "normal": "Normal (SFM)",
    "id_045m": "Distance 0,45 m (SFM)",
    "pd_122m": "Distance 1,22 m (SFM)",
    "sd_200m": "Distance 2,00 m (SFM)",
    "polymod": "POLYMOD Maroc",
}

SFM_CONTEXTS = {
    "all": "Tous les contextes",
    "home": "Ménages",
    "school": "Écoles",
    "work": "Travail",
    "public": "Espaces publics",
    "shop": "Centres commerciaux",
}

POLYMOD_CONTEXTS = {
    "all": "Tous les contextes",
    "home": "Ménages",
    "school": "Écoles",
    "work": "Travail",
    "other": "Autres",
}

SOLVERS = ["BDF", "RK45", "Radau", "LSODA"]


@lru_cache(maxsize=1)
def get_project_data() -> ProjectData:
    return load_project_data(MODEL_DATA_DIR)


def _contexts_for_set(contact_set: str) -> dict[str, str]:
    if contact_set == "polymod":
        return POLYMOD_CONTEXTS
    if contact_set in {"normal", "id_045m", "pd_122m", "sd_200m"}:
        return SFM_CONTEXTS
    raise ValueError(f"Unknown contact set: {contact_set}")


def _contact_matrix(data: ProjectData, contact_set: str, context: str) -> np.ndarray:
    """Return a 16x16 matrix for both simulation and display.

    ``context='all'`` reproduces the package static scenario by summing contexts.
    A single context isolates that environment as a deliberate scenario.
    """
    labels = _contexts_for_set(contact_set)
    if context not in labels:
        raise ValueError(
            f"Context '{context}' is unavailable for {CONTACT_LABELS.get(contact_set, contact_set)}."
        )

    if contact_set == "polymod":
        choices = {
            "all": data.Cpolymod_all,
            "home": data.Cpolymod_home,
            "school": data.Cpolymod_school,
            "work": data.Cpolymod_work,
            "other": data.Cpolymod_other,
        }
        return choices[context]

    cube = {
        "normal": data.Cnormal,
        "id_045m": data.Cid045,
        "pd_122m": data.Cpd122,
        "sd_200m": data.Csd200,
    }[contact_set]
    if context == "all":
        return cube.sum(axis=2)
    idx_by_name = {name: idx for idx, name in enumerate(data.context_names)}
    return cube[:, :, idx_by_name[context]]


def model_metadata() -> dict[str, Any]:
    data = get_project_data()
    return {
        "model": "SEIR à 4 compartiments, structuré en 16 classes d'âge",
        "population_total": data.population_total,
        "population_by_age": data.Nage.tolist(),
        "age_labels": data.age_labels,
        "contact_sets": [
            {"value": key, "label": label} for key, label in CONTACT_LABELS.items()
        ],
        "contexts_by_contact_set": {
            "sfm": [{"value": k, "label": v} for k, v in SFM_CONTEXTS.items()],
            "polymod": [{"value": k, "label": v} for k, v in POLYMOD_CONTEXTS.items()],
        },
        "solvers": SOLVERS,
        "defaults": {
            "t_end": 180.0,
            "output_step_days": 1.0,
            "beta": data.paper_beta,
            "gammaE": data.paper_gammaE,
            "gammaI": data.paper_gammaI,
            "initial_exposed_per_age": 0.0,
            "initial_infectious_per_age": 1.0,
            "initial_recovered_per_age": 0.0,
            "contact_set": "normal",
            "context": "all",
            "solver": "BDF",
        },
        "capabilities": {
            "national_seir": True,
            "contact_heatmap": True,
            "context_scenarios": True,
            "risk_by_age": True,
            "regional_geometry": False,
            "hospital_pressure": False,
            "observed_case_surveillance": False,
            "network_scenarios": False,
        },
        "scientific_notes": [
            "Le modèle fourni est national et ne contient pas de géométrie/données régionales.",
            "La pression hospitalière n'est pas une sortie du modèle SEIR fourni.",
            "Les courbes sont des résultats de simulation, pas des cas confirmés observés.",
            "R effectif est un diagnostic dérivé de plateforme, non une sortie explicitement définie dans l'article.",
            "Une valeur initiale scalaire est appliquée à chacune des 16 classes d'âge.",
            "Le contexte 'Tous' reproduit le scénario statique du package; un contexte unique l'isole comme scénario exploratoire.",
        ],
        "input_groups": [
            {
                "id": "initial",
                "label": "Conditions initiales",
                "summary": "E₀, I₀, R₀; S₀ est calculé automatiquement.",
            },
            {
                "id": "epidemiology",
                "label": "Épidémiologie",
                "summary": "β, γE et γI contrôlent la transmission et les transitions SEIR.",
            },
            {
                "id": "time",
                "label": "Temps",
                "summary": "Horizon de projection et pas de sortie.",
            },
            {
                "id": "contacts",
                "label": "Contacts",
                "summary": "Jeu de matrices et contexte social utilisés par la simulation.",
            },
        ],
    }


def contact_matrix_payload(contact_set: str, context: str) -> dict[str, Any]:
    data = get_project_data()
    matrix = _contact_matrix(data, contact_set, context)
    labels = _contexts_for_set(contact_set)
    return {
        "contact_set": contact_set,
        "contact_set_label": CONTACT_LABELS[contact_set],
        "context": context,
        "context_label": labels[context],
        "age_labels": data.age_labels,
        "matrix": matrix.tolist(),
        "max_value": float(np.max(matrix)),
    }


def _incidence_last_days(t: np.ndarray, E: np.ndarray, gammaE: float, days: float) -> float:
    lower = max(float(t[0]), float(t[-1]) - days)
    mask = t >= lower - 1e-12
    if int(mask.sum()) < 2:
        return 0.0
    return float(trapezoid(gammaE * E[mask], t[mask]))


def _expanded_initial(value: float | list[float], n: int) -> np.ndarray:
    if isinstance(value, list):
        return np.asarray(value, dtype=float)
    return np.full(n, float(value), dtype=float)


def _validate_initial_population(request: NationalSimulationRequest, data: ProjectData) -> None:
    e0 = _expanded_initial(request.initial_exposed_per_age, len(data.age_labels))
    i0 = _expanded_initial(request.initial_infectious_per_age, len(data.age_labels))
    r0 = _expanded_initial(request.initial_recovered_per_age, len(data.age_labels))
    if np.any(e0 + i0 + r0 > data.Nage + 1e-9):
        bad = int(np.argmax(e0 + i0 + r0 - data.Nage))
        raise ValueError(
            f"Initial E0+I0+R0 exceeds the population of age group {data.age_labels[bad]}."
        )


def run_national_simulation(request: NationalSimulationRequest) -> dict[str, Any]:
    data = get_project_data()
    _validate_initial_population(request, data)

    model_config = request.model_dump(exclude={"contact_set", "context"})
    cfg = Config.from_mapping(model_config)
    matrix = _contact_matrix(data, request.contact_set, request.context)

    result = simulate_single_population(
        cfg=cfg,
        data=data,
        C=matrix,
        label=f"{request.contact_set}:{request.context}",
    )

    metrics = result["metrics"]
    dashboard = result["dashboard"]
    t = np.asarray(dashboard["time_days"], dtype=float)
    S = np.asarray(dashboard["S"], dtype=float)
    E = np.asarray(dashboard["E"], dtype=float)
    I = np.asarray(dashboard["I"], dtype=float)
    R = np.asarray(dashboard["R"], dtype=float)
    population = float(data.population_total)
    incidence_7d = _incidence_last_days(t, E, cfg.gammaE, 7.0)

    attack_age = np.asarray(dashboard["risk_by_age"]["attack_rate_percent"], dtype=float)
    age_pop = np.asarray(data.Nage, dtype=float)
    older = np.arange(len(data.age_labels)) >= 13  # 65-69, 70-74, 75-79
    attack_65 = float(np.average(attack_age[older], weights=age_pop[older]))

    rt_series = dashboard.get("R_effective_derived", [])
    rt_initial = float(rt_series[0]) if rt_series else None
    rt_final = float(rt_series[-1]) if rt_series else None
    rt_peak = float(max(rt_series)) if rt_series else None

    warnings: list[str] = []
    if request.context != "all":
        warnings.append(
            "Un seul contexte de contacts est actif dans cette simulation. Il s'agit d'un scénario exploratoire isolant ce contexte, pas d'une situation sociale complète."
        )
    if rt_series and max(rt_series) > 50:
        warnings.append(
            "Le diagnostic R effectif dérivé atteint des valeurs très élevées avec les paramètres du package; "
            "il ne doit pas être interprété comme une mesure de surveillance observée sans validation scientifique supplémentaire."
        )
    if metrics["attack_rate_percent"] > 95:
        warnings.append(
            "Le scénario simulé conduit à un taux d'attaque supérieur à 95 %. Vérifier que les paramètres correspondent bien au scénario étudié."
        )

    context_labels = _contexts_for_set(request.contact_set)
    return {
        "scenario": {
            "contact_set": request.contact_set,
            "contact_set_label": CONTACT_LABELS[request.contact_set],
            "context": request.context,
            "context_label": context_labels[request.context],
            "horizon_days": request.t_end,
            "solver": request.solver,
        },
        "inputs": {
            "beta": request.beta,
            "gammaE": request.gammaE,
            "gammaI": request.gammaI,
            "initial_exposed_per_age": request.initial_exposed_per_age,
            "initial_infectious_per_age": request.initial_infectious_per_age,
            "initial_recovered_per_age": request.initial_recovered_per_age,
        },
        "kpis": {
            "peak_infectious": metrics["peak_infectious"],
            "peak_day": metrics["peak_day"],
            "cumulative_incidence": metrics["cumulative_incidence"],
            "incidence_7d": incidence_7d,
            "incidence_7d_per_100k": 100000.0 * incidence_7d / population,
            "attack_rate_percent": metrics["attack_rate_percent"],
            "attack_rate_65plus_percent": attack_65,
            "cumulative_mortality_removal": metrics["cumulative_mortality_removal"],
            "r_effective_initial_derived": rt_initial,
            "r_effective_final_derived": rt_final,
            "r_effective_peak_derived": rt_peak,
            "infectious_final": float(I[-1]),
            "susceptible_final": float(S[-1]),
            "exposed_final": float(E[-1]),
            "recovered_final": float(R[-1]),
        },
        "curves": {
            "time_days": dashboard["time_days"],
            "S": dashboard["S"],
            "E": dashboard["E"],
            "I": dashboard["I"],
            "R": dashboard["R"],
            "R_effective_derived": rt_series,
        },
        "risk_by_age": dashboard["risk_by_age"],
        "quality": {
            "mass_balance_relative_error": result["mass_balance_relative_error"],
            "minimum_state": result["minimum_state"],
        },
        "warnings": warnings,
    }
