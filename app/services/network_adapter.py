from __future__ import annotations

from typing import Any

import numpy as np

from app.schemas import NetworkSimulationRequest
from app.services.model_adapter import CONTACT_LABELS, get_project_data
from model.seir16_morocco import (
    Config,
    apply_superspreader_restrictions,
    build_context_occupancy_shares,
    build_flow_tensor,
    close_context_scenario,
    select_contact_cube,
    simulate_network,
)

#: Le solveur n'est pas un choix offert. Mesuré sur le scénario de restriction
#: des superpropagateurs, à 180 jours : BDF, Radau et LSODA dépassent deux
#: minutes, RK45 le traite en trois secondes. Le système devient raide au pic,
#: et les pas minuscules que prennent les implicites coûtent plus que
#: l'intégration explicite. Laisser choisir reviendrait à proposer une option
#: qui bloque.
SOLVEUR = "RK45"

#: Scénario auquel tous les autres sont comparés.
REFERENCE = "contacts_normaux"

#: Noms lisibles. Ceux du paquet sont des identifiants, pas des libellés.
LIBELLES = {
    "contacts_normaux": "Contacts normaux",
    "distanciation": "Distanciation",
    "restriction_deplacements": "Restriction des déplacements",
    "distanciation_et_restriction": "Distanciation + restriction",
    "fermeture_travail": "Fermeture des lieux de travail",
    "fermeture_ecoles": "Fermeture des écoles",
    "fermeture_public": "Fermeture des espaces publics",
    "fermeture_commerces": "Fermeture des commerces",
}

_FERMETURES = [
    ("work", "fermeture_travail"),
    ("school", "fermeture_ecoles"),
    ("public", "fermeture_public"),
    ("shop", "fermeture_commerces"),
]


def _reduction(reference: float, valeur: float) -> float | None:
    """Baisse relative par rapport à la référence, en pourcentage."""
    if reference <= 0:
        return None
    return float(100.0 * (1.0 - valeur / reference))


def run_network_simulation(request: NetworkSimulationRequest) -> dict[str, Any]:
    """Compare huit scénarios d'intervention sur le réseau des cinq contextes.

    Ce mode existait dans le paquet du laboratoire sans avoir jamais été
    exposé. Contrairement aux échelles nationale et régionale, il ne déroule
    pas un scénario mais les met en regard : ce qui s'y lit est l'écart entre
    interventions, pas une trajectoire isolée.

    Les cinq contextes — ménages, écoles, travail, espaces publics, commerces —
    échangent des personnes à chaque pas de temps. Fermer un contexte y
    réaffecte ses occupants au lieu de les faire disparaître.
    """
    data = get_project_data()

    cfg = Config(
        t_end=request.t_end,
        output_step_days=request.output_step_days,
        beta=request.beta,
        gammaE=request.gammaE,
        gammaI=request.gammaI,
        solver=SOLVEUR,
        base_flow_rate=request.base_flow_rate,
        distancing_contact_set=request.distancing_contact_set,
    )

    parts = build_context_occupancy_shares(data.context_demography_pct)
    population = data.Nage[:, None] * parts
    flux = build_flow_tensor(cfg, parts)
    contacts_distanciation = select_contact_cube(data, request.distancing_contact_set)

    scenarios: list[tuple[str, np.ndarray, np.ndarray, np.ndarray]] = [
        (REFERENCE, data.Cnormal, flux, population),
        ("distanciation", contacts_distanciation, flux, population),
    ]

    flux_restreint, population_restreinte = apply_superspreader_restrictions(
        flux, population, data.context_names, cfg.relocate_restricted_at_initial_time
    )
    scenarios += [
        ("restriction_deplacements", data.Cnormal, flux_restreint, population_restreinte),
        (
            "distanciation_et_restriction",
            contacts_distanciation,
            flux_restreint,
            population_restreinte,
        ),
    ]

    for contexte, nom in _FERMETURES:
        f, n, c = close_context_scenario(
            flux,
            population,
            contacts_distanciation,
            data.context_names,
            contexte,
            cfg.relocate_closed_context_at_initial_time,
        )
        scenarios.append((nom, c, f, n))

    resultats = {
        nom: simulate_network(cfg, data, contacts, f, n, nom) for nom, contacts, f, n in scenarios
    }

    base = resultats[REFERENCE]["metrics"]
    lignes = []
    for nom, r in resultats.items():
        m = r["metrics"]
        # La référence ne se compare pas à elle-même : une case vide dit « sans
        # objet », là où « 0,0 % » se lirait comme une mesure.
        est_reference = nom == REFERENCE
        lignes.append(
            {
                "id": nom,
                "nom": LIBELLES[nom],
                "reference": est_reference,
                "peak_infectious": m["peak_infectious"],
                "peak_day": m["peak_day"],
                "cumulative_incidence": m["cumulative_incidence"],
                "attack_rate_percent": m["attack_rate_percent"],
                "infectious_person_days": m["infectious_person_days"],
                "reduction_incidence_percent": None
                if est_reference
                else _reduction(base["cumulative_incidence"], m["cumulative_incidence"]),
                "reduction_pic_percent": None
                if est_reference
                else _reduction(base["peak_infectious"], m["peak_infectious"]),
                "mass_balance_relative_error": r["mass_balance_relative_error"],
            }
        )

    reference_result = resultats[REFERENCE]
    return {
        "scenario": {
            "scope": "network",
            "contact_set": "normal",
            "contact_set_label": CONTACT_LABELS["normal"],
            "context": "all",
            "context_label": "Cinq contextes sociaux",
            "horizon_days": request.t_end,
            "solver": SOLVEUR,
            "distancing_contact_set": request.distancing_contact_set,
            "distancing_label": CONTACT_LABELS[request.distancing_contact_set],
        },
        "inputs": request.model_dump(),
        # Résumé pour la ligne d'historique. Pas sous « kpis » : cette clef dit
        # « ce résultat porte une trajectoire », et l'interface s'en sert pour
        # choisir la page. Le réseau compare huit scénarios, il n'en déroule
        # pas un — c'est celui de référence qui le résume.
        "resume": {
            "peak_infectious": base["peak_infectious"],
            "peak_day": base["peak_day"],
            "attack_rate_percent": base["attack_rate_percent"],
        },
        "outputs": {
            "context_labels": list(data.context_long_names),
            "scenarios": lignes,
            "time_days": reference_result["dashboard"]["time_days"],
            # Une courbe par scénario, pour qui veut regarder au-delà du
            # tableau. Les quatre compartiments la quadrupleraient sans rien
            # apprendre de plus sur une comparaison d'interventions.
            "infectious_by_scenario": {nom: r["dashboard"]["I"] for nom, r in resultats.items()},
        },
        "warnings": [
            "Les occupations de contextes proviennent d'une répartition par âge normalisée, "
            "faute de données d'occupation observées. Le paquet scientifique le signale comme "
            "une hypothèse opérationnelle, à remplacer le jour où ces données existent.",
            f"Le solveur est fixé à {SOLVEUR} : les solveurs implicites ne convergent pas en "
            "temps raisonnable sur le scénario de restriction des déplacements.",
        ],
    }
