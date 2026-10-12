"""Transmission aérienne selon le lieu (Kanté et al., 2023) : les résultats publiés.

Le simulateur — MATLAB, environ deux heures de calcul pour dix minutes simulées —
n'est pas intégré. Les matrices remises sont ses sorties pour les scénarios de
l'article ; on en tire ses figures 4 (A à E) et 6 avec les formules des scripts
fournis, ``risk.py`` et ``port_mask.py``. Voir model/data/DATA_PROVENANCE.txt.
"""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Any

import numpy as np
from scipy.io import loadmat

from app.services.model_adapter import get_project_data

DOSSIER = Path(__file__).resolve().parents[2] / "model" / "data" / "transmission_aerienne"

#: Dans l'ordre de la figure 4 (A à E).
LIEUX = {
    "shop": "Centres commerciaux",
    "house": "Zones résidentielles",
    "schools": "Écoles",
    "public": "Espaces publics",
    "work": "Lieux de travail",
}

#: Coefficient r du modèle de Wells-Riley (m³/copie), celui de port_mask.py.
R_WELLS_RILEY = 0.0069

MASQUES = {
    "n95": "Respirateur N95",
    "chirurgical": "Masque chirurgical",
    "tissu": "Masque en tissu",
}

#: Part de la population masquée → matrices N95, chirurgical, tissu. M5 : personne
#: ne porte de masque. Correspondance retrouvée sur le tableau 3 de l'article.
SCENARIOS = {
    25: ("Cacc_M6", "Cacc_M7", "Cacc_M8"),
    50: ("Cacc_M2", "Cacc_M3", "Cacc_M4"),
    75: ("Cacc_M9", "Cacc_M10", "Cacc_M11"),
}
SANS_MASQUE = "Cacc_M5"


def _matrice(nom: str) -> np.ndarray:
    return np.asarray(loadmat(DOSSIER / f"{nom}.mat")[nom], dtype=float)


def _probabilite(dose: np.ndarray | float) -> np.ndarray | float:
    return 1.0 - np.exp(-R_WELLS_RILEY * dose)


def _par_age(lieu: str) -> dict[str, Any]:
    """Figure 4 : virus inhalé par classe d'âge, moyenne et erreur standard des simulations."""
    m = _matrice(f"Matrix1_{lieu}")
    moyenne = m.mean(axis=0)
    erreur = m.std(axis=0, ddof=1) / np.sqrt(m.shape[0])
    # Une colonne nulle est une classe d'âge absente du lieu : pas de barre, pas de zéro.
    absente = (m == 0).all(axis=0)

    def sauf_absentes(valeurs: np.ndarray) -> list[float | None]:
        return [None if a else round(float(v), 1) for v, a in zip(valeurs, absente, strict=True)]

    return {
        "id": lieu,
        "nom": LIEUX[lieu],
        "moyenne": sauf_absentes(moyenne),
        "erreur": sauf_absentes(erreur),
    }


@lru_cache(maxsize=1)
def resultats_aeriens() -> dict[str, Any]:
    matrices = {nom: _matrice(nom) for noms in SCENARIOS.values() for nom in noms}
    matrices[SANS_MASQUE] = _matrice(SANS_MASQUE)
    # Probabilité moyenne d'infection de chaque scénario ; la plus haute est celle
    # sans masque, à laquelle chaque réduction se mesure.
    risque = {nom: float(_probabilite(m.mean())) for nom, m in matrices.items()}
    reference = max(risque.values())

    def reduction(nom: str) -> tuple[float, float]:
        # L'erreur standard porte sur les 15 premières simulations, comme dans le script.
        par_simulation = 1.0 - _probabilite(matrices[nom][:15].mean(axis=1)) / reference
        erreur = par_simulation.std(ddof=1) / np.sqrt(par_simulation.size)
        return round(100.0 * (1.0 - risque[nom] / reference), 2), round(100.0 * float(erreur), 2)

    types = []
    for i, (id_, nom) in enumerate(MASQUES.items()):
        valeurs = [reduction(noms[i]) for noms in SCENARIOS.values()]
        types.append(
            {
                "id": id_,
                "nom": nom,
                "reduction_percent": [v for v, _ in valeurs],
                "erreur_percent": [e for _, e in valeurs],
            }
        )

    return {
        "age_labels": get_project_data().age_labels,
        "lieux": [_par_age(lieu) for lieu in LIEUX],
        "masques": {"parts_percent": list(SCENARIOS), "types": types},
    }
