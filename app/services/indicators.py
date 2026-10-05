"""The indicator contract, computed once for every scale.

The interface shows the same tiles whether a run is national or regional: only
the values change. That promise is kept here rather than by two adapters
agreeing to stay in step -- there is one function, and both call it.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

import numpy as np
from scipy.integrate import trapezoid

#: Age classes counted as "65 and over" in the 16-class split: 65-69, 70-74, 75-79.
FIRST_OLDER_AGE_INDEX = 13


def incidence_last_days(t: np.ndarray, E: np.ndarray, gammaE: float, days: float) -> float:
    """New infections over the final ``days`` of the run.

    Incidence is the flow out of E, ``gammaE * E``, integrated over the window.
    """
    lower = max(float(t[0]), float(t[-1]) - days)
    mask = t > lower
    times = np.concatenate(([lower], t[mask]))
    exposed = np.concatenate(([np.interp(lower, t, E)], E[mask]))
    return float(trapezoid(gammaE * exposed, times))


def build_kpis(
    dashboard: Mapping[str, Any],
    metrics: Mapping[str, Any],
    gammaE: float,
    population: float,
    age_population: np.ndarray,
) -> dict[str, Any]:
    """The indicators displayed by the results page, in their fixed set.

    Adding or removing a key here changes what every scale reports. That is the
    intent: the set is one decision, taken in one place.
    """
    t = np.asarray(dashboard["time_days"], dtype=float)
    S = np.asarray(dashboard["S"], dtype=float)
    E = np.asarray(dashboard["E"], dtype=float)
    I = np.asarray(dashboard["I"], dtype=float)
    R = np.asarray(dashboard["R"], dtype=float)

    incidence_7d = incidence_last_days(t, E, gammaE, 7.0)

    attack_age = np.asarray(dashboard["risk_by_age"]["attack_rate_percent"], dtype=float)
    age_pop = np.asarray(age_population, dtype=float)
    older = np.arange(len(age_pop)) >= FIRST_OLDER_AGE_INDEX
    attack_65 = float(np.average(attack_age[older], weights=age_pop[older]))

    rt_series = dashboard.get("R_effective_derived", [])

    return {
        "peak_infectious": metrics["peak_infectious"],
        "peak_day": metrics["peak_day"],
        "cumulative_incidence": metrics["cumulative_incidence"],
        "incidence_7d": incidence_7d,
        "incidence_7d_per_100k": 100000.0 * incidence_7d / population,
        "attack_rate_percent": metrics["attack_rate_percent"],
        "attack_rate_65plus_percent": attack_65,
        "cumulative_mortality_removal": metrics["cumulative_mortality_removal"],
        "r_effective_initial_derived": float(rt_series[0]) if rt_series else None,
        "r_effective_final_derived": float(rt_series[-1]) if rt_series else None,
        "r_effective_peak_derived": float(max(rt_series)) if rt_series else None,
        "infectious_final": float(I[-1]),
        "susceptible_final": float(S[-1]),
        "exposed_final": float(E[-1]),
        "recovered_final": float(R[-1]),
    }


#: Niveau d'une remarque.
#:
#: La distinction n'est pas cosmétique. Une remarque qui apparaît à chaque
#: exécution n'est pas une alerte, c'est de la documentation : l'afficher comme
#: une alerte apprend à ne plus lire les alertes. ``alerte`` est réservé à ce
#: qui dépend de ce scénario-ci — un choix de l'utilisateur ou un résultat
#: inhabituel ; ``note`` porte les limites du modèle, vraies quoi qu'on lance.
ALERTE = "alerte"
NOTE = "note"


def remarque(identifiant: str, niveau: str, texte: str) -> dict[str, str]:
    """Une remarque adressée à l'utilisateur.

    L'identifiant permet à l'interface de la reconnaître sans comparer des
    phrases, et de la retrouver d'une version à l'autre quand le texte change.
    """
    return {"id": identifiant, "level": niveau, "text": texte}


def shared_notices(
    context: str, kpis: Mapping[str, Any], rt_series: list[float]
) -> list[dict[str, str]]:
    """Remarques valables quelle que soit l'échelle de la simulation."""
    remarques: list[dict[str, str]] = []

    if context != "all":
        remarques.append(
            remarque(
                "contexte-isole",
                ALERTE,
                "Un seul contexte de contacts est actif dans cette simulation. Il s'agit d'un "
                "scénario exploratoire isolant ce contexte, pas d'une situation sociale complète.",
            )
        )

    if rt_series and max(rt_series) > 50:
        remarques.append(
            remarque(
                "r-effectif-aberrant",
                ALERTE,
                "Le diagnostic R effectif dérivé atteint des valeurs très élevées avec les "
                "paramètres du package; il ne doit pas être interprété comme une mesure de "
                "surveillance observée sans validation scientifique supplémentaire.",
            )
        )

    if kpis["attack_rate_percent"] > 95:
        remarques.append(
            remarque(
                "taux-attaque-extreme",
                ALERTE,
                "Le scénario simulé conduit à un taux d'attaque supérieur à 95 %. Vérifier que "
                "les paramètres correspondent bien au scénario étudié.",
            )
        )

    return remarques
