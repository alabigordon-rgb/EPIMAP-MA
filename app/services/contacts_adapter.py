from __future__ import annotations

from typing import Any

import numpy as np

from app.schemas import ContactMatrixRequest, ForceOfInfectionRequest
from app.services.model_adapter import (
    CONTACT_LABELS,
    _contact_matrix,
    _contexts_for_set,
    get_project_data,
)

#: Jeu de référence auquel toute distanciation est comparée. Afficher une
#: matrice sous distanciation sans dire ce qu'elle réduit ne renseigne sur rien.
REFERENCE = "normal"


def _scenario(request: ContactMatrixRequest, scope: str) -> dict[str, Any]:
    labels = _contexts_for_set(request.contact_set)
    return {
        "contact_set": request.contact_set,
        "contact_set_label": CONTACT_LABELS[request.contact_set],
        "context": request.context,
        "context_label": labels[request.context],
        "scope": scope,
    }


def run_contact_matrix(request: ContactMatrixRequest) -> dict[str, Any]:
    """La matrice de contacts choisie, et ce qu'on en lit directement.

    Pas de trajectoire ici : une matrice de contacts est une donnée d'entrée
    des modèles, pas un résultat de simulation. Ce que l'on peut en tirer sans
    rien intégrer — le nombre de contacts par classe d'âge, le maximum, et la
    réduction apportée par la distanciation — est calculé ici.
    """
    data = get_project_data()
    matrice = _contact_matrix(data, request.contact_set, request.context)

    # Somme d'une ligne : le nombre total de contacts quotidiens d'une personne
    # de cette classe d'âge, toutes classes confondues.
    contacts_par_age = matrice.sum(axis=1)

    sorties: dict[str, Any] = {
        "age_labels": data.age_labels,
        "matrix": matrice.tolist(),
        "contacts_par_age": contacts_par_age.tolist(),
        "total": float(matrice.sum()),
        "max_value": float(matrice.max()),
        "moyenne_contacts": float(contacts_par_age.mean()),
        "classe_la_plus_exposee": data.age_labels[int(np.argmax(contacts_par_age))],
    }

    if request.contact_set != REFERENCE:
        reference = _contact_matrix(data, REFERENCE, request.context)
        ref_par_age = reference.sum(axis=1)
        with np.errstate(divide="ignore", invalid="ignore"):
            reduction = 100.0 * (1.0 - contacts_par_age / ref_par_age)
        sorties["comparaison"] = {
            "reference": REFERENCE,
            "reference_label": CONTACT_LABELS[REFERENCE],
            "contacts_par_age": ref_par_age.tolist(),
            "reduction_par_age_percent": np.where(np.isfinite(reduction), reduction, 0.0).tolist(),
            "reduction_totale_percent": float(100.0 * (1.0 - matrice.sum() / reference.sum())),
        }

    return {
        "scenario": _scenario(request, "contacts"),
        "inputs": request.model_dump(),
        "outputs": sorties,
        "warnings": [],
    }


def run_force_of_infection(request: ForceOfInfectionRequest) -> dict[str, Any]:
    """λᵢ = β · Σⱼ Cᵢⱼ · (Iⱼ/Nⱼ) — la force d'infection, à un instant.

    C'est le terme que les modèles SEIR intègrent dans le temps ; ici on le
    regarde figé, pour une prévalence donnée. La sortie répond à « qui est le
    plus exposé en ce moment », pas à « que se passe-t-il ensuite ».
    """
    data = get_project_data()
    matrice = _contact_matrix(data, request.contact_set, request.context)

    prevalence = np.asarray(
        request.prevalence_per_age
        if isinstance(request.prevalence_per_age, list)
        else [request.prevalence_per_age] * len(data.age_labels),
        dtype=float,
    )

    lam = request.beta * (matrice @ prevalence)

    sorties: dict[str, Any] = {
        "age_labels": data.age_labels,
        "prevalence_par_age": prevalence.tolist(),
        "lambda_par_age": lam.tolist(),
        "lambda_max": float(lam.max()),
        "lambda_moyenne": float(lam.mean()),
        "classe_la_plus_exposee": data.age_labels[int(np.argmax(lam))],
    }

    # Une force d'infection seule ne se lit pas : c'est sa comparaison à l'autre
    # jeu de contacts qui dit ce que la distanciation change.
    autre = REFERENCE if request.contact_set != REFERENCE else "sd_200m"
    matrice_autre = _contact_matrix(data, autre, request.context)
    lam_autre = request.beta * (matrice_autre @ prevalence)
    with np.errstate(divide="ignore", invalid="ignore"):
        reduction = 100.0 * (1.0 - np.minimum(lam, lam_autre) / np.maximum(lam, lam_autre))

    sorties["comparaison"] = {
        "contact_set": autre,
        "contact_set_label": CONTACT_LABELS[autre],
        "lambda_par_age": lam_autre.tolist(),
        "ecart_par_age_percent": np.where(np.isfinite(reduction), reduction, 0.0).tolist(),
    }

    return {
        "scenario": _scenario(request, "lambda"),
        "inputs": request.model_dump(),
        "outputs": sorties,
        "warnings": [
            "La force d'infection est calculée à un instant donné, pour la prévalence "
            "fournie. Elle ne dit pas comment l'épidémie évolue : c'est une photographie, "
            "pas une trajectoire.",
        ],
    }
