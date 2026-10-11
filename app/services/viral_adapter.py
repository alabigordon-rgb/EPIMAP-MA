"""Dynamique virale intra-hôte à réponse immunitaire retardée.

Lamghari A., Jebrane A. (2026), MBE 23(6), 1799-1843 -- DOI 10.3934/mbe.2026066.

L'intégration (Euler explicite, retard interpolé) et les métriques sont celles
du dépôt de l'auteur, dans ``model/viral_dynamics``. Ce module reprend ce que
faisait son point d'entrée ``simulate_model.py`` -- construire f(C) et Cₐ(t)
à partir des paramètres, simuler, situer le scénario parmi les seize -- et met
les sorties en forme pour les quatre figures retenues avec l'auteur.
"""

from __future__ import annotations

import math
from collections.abc import Callable
from typing import Any

import numpy as np
from scipy.signal import find_peaks
from scipy.stats import linregress

from app.schemas import ViralDynamicsRequest
from app.services.indicators import remarque

# Le dépôt de l'auteur appelle np.trapz, retiré de NumPy 2. Son propre point
# d'entrée rétablit l'alias plutôt que de toucher à son code : on fait de même.
if not hasattr(np, "trapz"):
    np.trapz = np.trapezoid

from model.viral_dynamics.metrics import compute_all_metrics
from model.viral_dynamics.model import (
    exposure_adaptive,
    exposure_constant,
    exposure_event,
    exposure_periodic,
    f_hill,
    f_linear,
    f_mm,
    f_switch,
)
from model.viral_dynamics.solver import simulate_dde

REPONSES = ["Linéaire", "Michaelis-Menten", "Hill-type", "Switch-like"]
PROFILS = ["Constante", "Périodique", "Événementielle", "Adaptative"]

#: Libellés de simulate_model.py.
REGIMES = {
    "stable": "Stable",
    "equilibrium": "Équilibre",
    "limit_cycle": "Cycle limite",
    "non_convergent": "Non convergent",
    "unstable": "Instable",
}

#: Les formes d'exposition par défaut du dépôt, avec lesquelles l'auteur
#: dresse la grille des seize scénarios (Fig. 11 de l'article).
EXPOSITIONS_DE_REFERENCE: dict[str, Callable] = {
    "Constante": exposure_constant,
    "Périodique": exposure_periodic,
    "Événementielle": exposure_event,
    "Adaptative": exposure_adaptive,
}

#: Points renvoyés pour tracer une trajectoire. Les métriques sont calculées
#: sur la grille complète ; seul le tracé est allégé.
POINTS_TRACES = 2000

#: Part finale de l'horizon que montre la figure 2, comme simulate_model.py.
FENETRE_ZOOM = 0.3


def _f_immunite(request: ViralDynamicsRequest, reponse: str) -> Callable:
    if reponse == "Linéaire":
        return f_linear
    if reponse == "Michaelis-Menten":
        return lambda C: f_mm(C, K=request.K)
    if reponse == "Hill-type":
        return lambda C: f_hill(C, K=request.K, n=request.n)
    return lambda C: f_switch(C, kappa=request.kappa, C_star=request.C_etoile)


def _exposition(request: ViralDynamicsRequest) -> Callable:
    """Cₐ(t, C) : les formes du Tableau 2 / Annexe A1, aux constantes saisies."""
    profil = request.profil_exposition
    if profil == "Constante":
        return lambda t, C: request.C0_exp
    if profil == "Périodique":
        omega = 2.0 * np.pi / request.T
        return lambda t, C: request.niveau_moy + request.amp * np.sin(omega * t)
    if profil == "Événementielle":
        return lambda t, C: sum(
            np.exp(-((t - te) ** 2) / (2.0 * request.sigma**2)) for te in request.t_e
        )
    return lambda t, C: request.C0_exp / (1.0 + request.alpha * C)


def _simuler(
    request: ViralDynamicsRequest, f: Callable, exposition: Callable
) -> tuple[np.ndarray, np.ndarray, np.ndarray, dict[str, Any]]:
    t = np.arange(0.0, request.T_sim + request.dt, request.dt)
    parametres = {"r": request.r, "gamma": request.gamma, "rho": request.rho}
    C = simulate_dde(t, request.dt, request.tau, f, exposition, parametres, C0=request.C0)
    Ca = np.array([exposition(ti, ci) for ti, ci in zip(t, C, strict=True)])
    return t, C, Ca, compute_all_metrics(t, C, Ca, request.dt)


def _nombre(valeur: Any) -> float | None:
    """NaN n'est pas du JSON : une métrique indéfinie part en ``None``."""
    valeur = float(valeur)
    return valeur if math.isfinite(valeur) else None


def _ajustement(t: np.ndarray, C: np.ndarray, dt: float) -> dict[str, float] | None:
    """C* et la droite log|C - C*| = a - λ·t, telles que l'auteur les obtient.

    ``compute_lambda_decay`` ne rend que λ, R² et le régime ; la figure 2 a
    besoin de C* et de l'ordonnée à l'origine pour tracer l'ajustement. Ses
    étapes sont donc refaites ici à l'identique — un test vérifie que la pente
    retrouvée est bien son λ.
    """
    queue = C[-int(len(C) * 0.2) :]
    pics, _ = find_peaks(queue, prominence=0.01 * np.max(C))
    creux, _ = find_peaks(-queue, prominence=0.01 * np.max(C))
    if len(pics) >= 2 and len(creux) >= 2:
        c_etoile = (np.mean(queue[pics]) + np.mean(queue[creux])) / 2.0
    else:
        c_etoile = np.mean(queue)

    debut = int(np.argmax(C))
    ecart = np.abs(C - c_etoile)[debut:]
    valides = ecart > 1e-10
    if valides.sum() < 8:
        return None
    t_v, a_v = t[debut:][valides], ecart[valides]
    pics_post, _ = find_peaks(a_v, distance=max(1, int(0.5 / dt)))
    if len(pics_post) >= 3:
        t_v, a_v = t_v[pics_post], a_v[pics_post]
    if len(t_v) < 5:
        return None
    pente, origine, *_ = linregress(t_v, np.log(a_v + 1e-10))
    return {"c_etoile": float(c_etoile), "pente": float(pente), "origine": float(origine)}


def _grille(request: ViralDynamicsRequest) -> list[list[dict[str, Any]]]:
    """Les seize scénarios, pour situer celui qui a été choisi (figures 3 et 4).

    Comme simulate_model.py : les paramètres communs et immunitaires de la
    requête, les expositions de référence du dépôt.
    """
    lignes = []
    for reponse in REPONSES:
        f = _f_immunite(request, reponse)
        ligne = []
        for profil in PROFILS:
            *_, m = _simuler(request, f, EXPOSITIONS_DE_REFERENCE[profil])
            ligne.append(
                {
                    "regime": m["regime"],
                    "regime_label": REGIMES.get(m["regime"], m["regime"]),
                    **{cle: _nombre(m[cle]) for cle in ("C_max", "t_max", "AUC", "lambda")},
                }
            )
        lignes.append(ligne)
    return lignes


def _extrema(t: np.ndarray, C: np.ndarray, hauteur: float) -> dict[str, list[list[float]]]:
    """Maxima et minima locaux de la fenêtre zoomée : les enveloppes d'une oscillation."""
    pics, _ = find_peaks(C, prominence=hauteur)
    creux, _ = find_peaks(-C, prominence=hauteur)
    return {
        "maxima": [[float(t[i]), float(C[i])] for i in pics],
        "minima": [[float(t[i]), float(C[i])] for i in creux],
    }


def run_viral_dynamics(request: ViralDynamicsRequest) -> dict[str, Any]:
    t, C, Ca, m = _simuler(
        request, _f_immunite(request, request.reponse_immunitaire), _exposition(request)
    )

    pas = max(1, math.ceil((len(t) - 1) / POINTS_TRACES))
    traces = np.unique(np.r_[np.arange(0, len(t), pas), len(t) - 1])
    zoom = int((1.0 - FENETRE_ZOOM) * len(t))
    ajustement = _ajustement(t, C, request.dt)

    metriques = {cle: _nombre(m[cle]) for cle in m if cle != "regime"}
    metriques["N_peaks"] = int(m["N_peaks"])
    metriques["regime"] = m["regime"]
    metriques["regime_label"] = REGIMES.get(m["regime"], m["regime"])

    return {
        "scenario": {
            "scope": "viral",
            "contact_set_label": f"Réponse {request.reponse_immunitaire}",
            "context_label": f"Exposition {request.profil_exposition.lower()}",
            "horizon_days": request.T_sim,
            "solver": "Euler explicite",
        },
        "inputs": request.model_dump(),
        "outputs": {
            "trajectoire": {
                "t": np.round(t[traces], 6).tolist(),
                "C": np.round(C[traces], 6).tolist(),
                "Ca": np.round(Ca[traces], 6).tolist(),
            },
            "metriques": metriques,
            "zoom_debut": float(t[zoom]),
            "enveloppes": _extrema(t[zoom:], C[zoom:], 0.01 * np.max(C)),
            "ajustement": ajustement,
            "grille": {"reponses": REPONSES, "profils": PROFILS, "cellules": _grille(request)},
        },
        "warnings": [
            remarque(
                "grille-de-reference",
                "note",
                "La grille des seize scénarios (figures 3 et 4) suit vos paramètres communs et "
                "immunitaires, mais garde les profils d'exposition de référence de l'article : "
                "c'est une carte des régimes, pas seize variantes de votre réglage.",
            ),
            remarque(
                "intra-hote",
                "note",
                "Charge virale normalisée, à l'échelle d'un hôte : ce modèle ne décrit pas la "
                "propagation d'une épidémie dans la population.",
            ),
        ],
    }
