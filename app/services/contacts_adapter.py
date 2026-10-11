from __future__ import annotations

from typing import Any

import numpy as np

from app.schemas import ContactMatrixRequest, CrowdContactsRequest, ForceOfInfectionRequest
from app.services.indicators import remarque
from app.services.model_adapter import (
    CONTACT_LABELS,
    _contact_matrix,
    _contexts_for_set,
    get_project_data,
)
from model.seir16_morocco import select_contact_cube

#: Jeu de référence auquel toute distanciation est comparée. Afficher une
#: matrice sous distanciation sans dire ce qu'elle réduit ne renseigne sur rien.
REFERENCE = "normal"

#: Les lieux dans l'ordre des figures de l'article, sous les noms de son
#: infographie. « Autres espaces » est le contexte « public » du paquet.
LIEUX_FOULE = {
    "work": "Travail",
    "school": "École",
    "home": "Domicile / résidentiel",
    "shop": "Centre commercial",
    "public": "Autres espaces",
}
ENSEMBLE = "ensemble"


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


def _par_lieu(cube: np.ndarray, context_names: list[str]) -> dict[str, np.ndarray]:
    """Les cinq matrices d'un jeu, et leur ensemble tel que l'article le trace.

    L'ensemble est la **moyenne** des lieux (sd_effect.py, « Average across
    categories ») : les échelles des figures 1 et 2 de l'article l'attestent.
    La somme qu'utilisent les simulations SEIR multiplierait l'échelle par cinq.
    """
    index = {nom: i for i, nom in enumerate(context_names)}
    matrices = {lieu: cube[:, :, index[lieu]] for lieu in LIEUX_FOULE}
    matrices[ENSEMBLE] = cube.mean(axis=2)
    return matrices


def _decroissance(normale: np.ndarray, reduite: np.ndarray) -> list[float | None]:
    """100 · (1 - ⟨C_sd⟩ᵢ / ⟨C⟩ᵢ) par classe d'âge, comme sd_effect.py.

    Une classe qui n'a aucun contact dans un lieu n'a rien qui puisse baisser :
    ``None``, et non zéro — l'article n'y place pas de point.
    """
    reference, valeur = normale.mean(axis=1), reduite.mean(axis=1)
    return [
        None if r <= 0 else float(100.0 * (1.0 - v / r))
        for r, v in zip(reference, valeur, strict=True)
    ]


def _arrondi(matrice: np.ndarray) -> list[list[float]]:
    # Quatre décimales suffisent à une heatmap et divisent le résultat par trois.
    return np.round(matrice, 4).tolist()


def run_crowd_contacts(request: CrowdContactsRequest) -> dict[str, Any]:
    """Les figures de Kanté et al. (2024), à partir des matrices du paquet.

    Le simulateur de foule lui-même n'a pas été remis : les matrices sont
    celles que l'article a produites — elles reproduisent ses figures à la
    deuxième décimale. Ce qui se calcule ici, ce sont leurs lectures : par
    lieu, sous distanciation, et face à POLYMOD projetée sur le Maroc.
    """
    data = get_project_data()
    jeu = request.distancing_contact_set
    normales = _par_lieu(data.Cnormal, data.context_names)
    reduites = _par_lieu(select_contact_cube(data, jeu), data.context_names)
    # Même convention pour POLYMOD : la moyenne de ses quatre lieux, ce que
    # confirme l'échelle de la figure 3 (B) de l'article.
    polymod = (
        data.Cpolymod_home + data.Cpolymod_school + data.Cpolymod_work + data.Cpolymod_other
    ) / 4.0

    noms = {**LIEUX_FOULE, ENSEMBLE: "Moyenne des cinq lieux"}
    par_lieu = []
    for lieu, nom in noms.items():
        # Somme d'une ligne : les contacts d'une personne de cette classe.
        normal = normales[lieu].sum(axis=1)
        reduit = reduites[lieu].sum(axis=1)
        par_lieu.append(
            {
                "id": lieu,
                "nom": nom,
                "contacts_moyens_normale": float(normal.mean()),
                "contacts_moyens_distanciation": float(reduit.mean()),
                "reduction_percent": float(100.0 * (1.0 - reduit.sum() / normal.sum())),
                "classe_la_plus_exposee": data.age_labels[int(np.argmax(normal))],
            }
        )

    distance = CONTACT_LABELS[jeu].removesuffix(" (SFM)").lower()
    return {
        "scenario": {
            "scope": "foule",
            "contact_set_label": f"Normale / {distance}",
            "context_label": "Cinq lieux d'activité",
            "distancing_contact_set": jeu,
            "distancing_label": CONTACT_LABELS[jeu],
        },
        "inputs": request.model_dump(),
        "outputs": {
            "age_labels": data.age_labels,
            "lieux": [{"id": lieu, "nom": nom} for lieu, nom in noms.items()],
            "normale": {lieu: _arrondi(m) for lieu, m in normales.items()},
            "distanciation": {lieu: _arrondi(m) for lieu, m in reduites.items()},
            "polymod": _arrondi(polymod),
            "decroissance": {lieu: _decroissance(normales[lieu], reduites[lieu]) for lieu in noms},
            "par_lieu": par_lieu,
        },
        "warnings": (
            []
            if jeu == "sd_200m"
            else [
                remarque(
                    "distance-exploratoire",
                    "alerte",
                    "La distanciation de l'article est de 2 m. Une distance uniforme de "
                    f"{distance.removeprefix('distance ')} est une variante exploratoire "
                    "du paquet.",
                )
            ]
        ),
    }
