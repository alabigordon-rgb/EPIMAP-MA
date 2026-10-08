"""Metapopulation extension of the national SEIR16 model.

The national model of ``seir16_morocco`` is a single well-mixed population of
16 age groups. This module replicates that same system over the 12
administrative regions and couples them by movement of people:

    dS_ri/dt = -lambda_ri S_ri            + transport
    dE_ri/dt =  lambda_ri S_ri - gE E_ri  + transport
    dI_ri/dt =  gE E_ri - gI I_ri - a_i I_ri + transport
    dR_ri/dt =  gI I_ri                   + transport

    lambda_ri = beta_r * sum_j C_ij I_rj / N_rj

Nothing is added to the epidemiology: within a region the equations are
Eq. (2.1) of Lamghari et al. (2024), unchanged. Two things are new, and both
are explicit inputs rather than hidden assumptions:

  1. ``beta_r`` -- transmission may differ between regions. It defaults to the
     national value everywhere, so a regional run with no override is the
     national run.
  2. the exchange matrix -- who moves where, built by a gravity model from real
     centroid distances (see ``build_exchange_matrix``).

The transport operator is the one already used by ``simulate_network`` over the
five social contexts; regions simply take the place of contexts. That also lets
``package_result`` be reused unchanged, which is what guarantees that a regional
run reports exactly the same indicators as a national one.

Assumption to keep in sight
---------------------------
The age composition of each region is taken to be the national one. The
supplied scientific package contains no regional age pyramid, and inventing one
would be worse than stating this. Its effect is not neutral: a younger region
would show a lower mortality removal than this model produces.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import asdict, dataclass, field, fields
from typing import Any

import numpy as np
from scipy import sparse

from model.seir16_morocco import (
    Config,
    ProjectData,
    _expand_initial,
    _run_ode,
    _safe_divide,
    build_alpha,
    package_result,
)

N_AGE = 16


@dataclass
class Region:
    """One node of the metapopulation."""

    id: str
    name: str
    population: float
    #: (longitude, latitude) of the area-weighted centroid, in degrees.
    centroid: tuple[float, float]


@dataclass
class RegionalConfig(Config):
    """National configuration plus what the coupling needs.

    Inherits every field of ``Config`` so that the epidemiological parameters
    keep one single definition.
    """

    #: Daily fraction of the national population that changes region.
    mobility_rate: float = 0.005
    #: Gravity exponent on the two populations.
    gravity_attraction: float = 1.0
    #: Gravity exponent on distance. 2.0 is the classic inverse-square form.
    gravity_decay: float = 2.0
    #: ``proportional`` splits the national initial state by population share;
    #: ``focus`` puts all of it in ``seed_region``.
    initial_distribution: str = "proportional"
    seed_region: str | None = None
    #: Region id -> beta. Absent regions keep the national ``beta``.
    beta_by_region: Mapping[str, float] = field(default_factory=dict)
    #: Region id -> multiplier in [0, 1] applied to its outgoing and incoming
    #: exchanges. 0 isolates a region completely.
    mobility_by_region: Mapping[str, float] = field(default_factory=dict)


EARTH_RADIUS_KM = 6371.0


#: Solveurs implicites, qui construisent une jacobienne et profitent donc du
#: motif creux. Les explicites n'en ont pas besoin et refusent l'argument.
SOLVEURS_IMPLICITES = frozenset({"BDF", "Radau"})


def build_jacobian_sparsity(n_reg: int) -> sparse.csr_matrix:
    """Motif des coefficients non nuls de la jacobienne.

    Sans lui, SciPy estime la jacobienne par différences finies en perturbant
    chaque variable tour à tour : 768 évaluations du second membre par
    jacobienne pour douze régions, là où le modèle national n'en demande que
    64. C'est ce qui fait passer une exécution Radau de moins d'une seconde à
    près d'une minute.

    Or ce système est creux à 90 %. Deux familles de couplages seulement :

      - à l'intérieur d'une région, tout dépend de tout, puisque la force
        d'infection somme les infectieux de toutes les classes d'âge ;
      - d'une région à l'autre, uniquement par le transport, qui déplace des
        personnes à âge et compartiment identiques.

    Le motif doit contenir tous les coefficients réellement non nuls — en
    oublier un donnerait une solution fausse, pas seulement lente. Il peut en
    revanche en contenir de trop, ce qui ne coûte que du temps.
    """
    n = N_AGE * 4 * n_reg

    def indice(a: int, q: int, r: int) -> int:
        return (a * 4 + q) * n_reg + r

    lignes: list[int] = []
    colonnes: list[int] = []

    # Bloc dense par région : la force d'infection couple toutes les classes.
    for r in range(n_reg):
        bloc = [indice(a, q, r) for a in range(N_AGE) for q in range(4)]
        for i in bloc:
            lignes.extend([i] * len(bloc))
            colonnes.extend(bloc)

    # Transport : même âge, même compartiment, d'une région à l'autre.
    for a in range(N_AGE):
        for q in range(4):
            ligne = [indice(a, q, r) for r in range(n_reg)]
            for i in ligne:
                lignes.extend([i] * len(ligne))
                colonnes.extend(ligne)

    donnees = np.ones(len(lignes), dtype=np.int8)
    return sparse.coo_matrix((donnees, (lignes, colonnes)), shape=(n, n)).tocsr()


def _ode_config(cfg: RegionalConfig) -> Config:
    """The plain national configuration, for the solver alone.

    ``_run_ode`` rebuilds its argument through ``Config.from_mapping`` when BDF
    fails and it retries with RK45; handed a ``RegionalConfig``, that rebuild
    would trip over the coupling fields and raise instead of retrying. The
    right-hand side already closes over everything regional, so the solver only
    ever needs the national half.
    """
    base = {f.name for f in fields(Config)}
    return Config(**{k: v for k, v in asdict(cfg).items() if k in base})


def great_circle_km(a: Sequence[float], b: Sequence[float]) -> float:
    """Distance between two (longitude, latitude) points, in kilometres."""
    lon1, lat1 = np.radians(a[0]), np.radians(a[1])
    lon2, lat2 = np.radians(b[0]), np.radians(b[1])
    h = (
        np.sin((lat2 - lat1) / 2) ** 2
        + np.cos(lat1) * np.cos(lat2) * np.sin((lon2 - lon1) / 2) ** 2
    )
    return float(2 * EARTH_RADIUS_KM * np.arcsin(np.sqrt(h)))


def build_distance_matrix(regions: Sequence[Region]) -> np.ndarray:
    """Symmetric matrix of centroid-to-centroid distances, in kilometres."""
    n = len(regions)
    d = np.zeros((n, n))
    for r in range(n):
        for s in range(r + 1, n):
            d[r, s] = d[s, r] = great_circle_km(regions[r].centroid, regions[s].centroid)
    return d


def build_exchange_matrix(
    populations: np.ndarray,
    distances: np.ndarray,
    mobility_rate: float,
    attraction: float = 1.0,
    decay: float = 2.0,
    weights: np.ndarray | None = None,
) -> np.ndarray:
    """Daily exchange rates ``M[r, s]``: share of region *r* moving to *s* per day.

    The flux between two regions follows the gravity model,

        T[r, s] = k * (N_r * N_s) ** attraction / d(r, s) ** decay

    which is symmetric by construction. Turning it into rates with
    ``M[r, s] = T[r, s] / N_r`` gives ``N_r M[r, s] = N_s M[s, r]``: as many
    people leave *r* for *s* as the other way round.

    That detailed balance is not a detail. Without it, a pure gravity model
    slowly empties the small regions into the large ones -- after six months the
    population map would have visibly changed, and the epidemic indicators with
    it. Here the regional populations stay where they are and only individuals
    are exchanged, which is what inter-regional traffic actually does.

    ``k`` is set so that ``mobility_rate`` of the national population changes
    region each day, which is what makes the parameter readable.
    """
    if mobility_rate < 0:
        raise ValueError("mobility_rate must be non-negative.")

    n = len(populations)
    if mobility_rate == 0:
        return np.zeros((n, n))

    with np.errstate(divide="ignore", invalid="ignore"):
        flux = (populations[:, None] * populations[None, :]) ** attraction / distances**decay
    flux[~np.isfinite(flux)] = 0.0
    np.fill_diagonal(flux, 0.0)

    if weights is not None:
        # An isolated region neither sends nor receives: the pair is damped by
        # both endpoints, which keeps the matrix symmetric and the balance held.
        flux = flux * weights[:, None] * weights[None, :]

    total = flux.sum()
    if total <= 0:
        return np.zeros((n, n))

    k = mobility_rate * populations.sum() / total
    return _safe_divide(k * flux, populations[:, None] * np.ones((1, n)))


def build_regional_populations(data: ProjectData, populations: np.ndarray) -> np.ndarray:
    """Age x region population table.

    Each region is given the national age composition -- see the module
    docstring. The result sums to the model's national population, so regional
    and national runs describe the same country.
    """
    shares = data.Nage / data.Nage.sum()
    return shares[:, None] * populations[None, :]


def build_regional_initial_state(
    cfg: RegionalConfig, data: ProjectData, region_ids: Sequence[str], N: np.ndarray
) -> np.ndarray:
    """Initial state of shape (age, compartment, region).

    ``cfg.initial_*_per_age`` keeps its national meaning: it is the country's
    initial state, which ``initial_distribution`` then places on the map.
    """
    E0 = _expand_initial(cfg.initial_exposed_per_age)
    I0 = _expand_initial(cfg.initial_infectious_per_age)
    R0 = _expand_initial(cfg.initial_recovered_per_age)

    n_reg = len(region_ids)
    if cfg.initial_distribution == "proportional":
        # Population shares, so every region starts at the same prevalence: the
        # run then reproduces the national one exactly when nobody moves.
        split = N.sum(axis=0) / N.sum()
    elif cfg.initial_distribution == "focus":
        if cfg.seed_region not in region_ids:
            raise ValueError(f"Unknown seed region: {cfg.seed_region!r}")
        split = np.zeros(n_reg)
        split[list(region_ids).index(cfg.seed_region)] = 1.0
    else:
        raise ValueError(f"Unknown initial_distribution: {cfg.initial_distribution!r}")

    E = E0[:, None] * split[None, :]
    I = I0[:, None] * split[None, :]
    R = R0[:, None] * split[None, :]
    S = N - E - I - R
    if np.any(S < 0):
        raise ValueError("Initial E/I/R states exceed the population of an age group in a region.")
    return np.stack([S, E, I, R], axis=1)


def build_beta_vector(cfg: RegionalConfig, region_ids: Sequence[str]) -> np.ndarray:
    beta = np.full(len(region_ids), float(cfg.beta))
    for region_id, value in cfg.beta_by_region.items():
        if region_id not in region_ids:
            raise ValueError(f"Unknown region in beta_by_region: {region_id!r}")
        if value < 0:
            raise ValueError(f"beta must be non-negative (region {region_id!r}).")
        beta[list(region_ids).index(region_id)] = float(value)
    return beta


def build_rhs(
    cfg: RegionalConfig,
    C: np.ndarray,
    alpha: np.ndarray,
    beta: np.ndarray,
    M: np.ndarray,
    n_reg: int,
):
    """Second membre du système, sur un état de forme (âge, compartiment, région).

    Isolé de ``simulate_regions`` pour qu'un test puisse l'interroger
    directement — notamment pour vérifier que le motif creux de la jacobienne
    couvre bien toutes ses dépendances.
    """
    alpha_col = alpha[:, None]
    departures = M.sum(axis=1)

    def rhs(_t: float, y: np.ndarray) -> np.ndarray:
        X = y.reshape(N_AGE, 4, n_reg)
        S, E, I, R = X[:, 0, :], X[:, 1, :], X[:, 2, :], X[:, 3, :]

        # Le dénominateur est la population présente dans la région à cet
        # instant, comme dans simulate_network : qui s'est déplacé se mélange
        # là où il se trouve.
        local = S + E + I + R
        lam = beta[None, :] * (C @ _safe_divide(I, local))
        new_exposure = lam * S

        dX = np.empty_like(X)
        dX[:, 0, :] = -new_exposure
        dX[:, 1, :] = new_exposure - cfg.gammaE * E
        dX[:, 2, :] = cfg.gammaE * E - cfg.gammaI * I - alpha_col * I
        dX[:, 3, :] = cfg.gammaI * I

        # Transport, identique pour les quatre compartiments : arrivées moins
        # départs. La masse est conservée exactement, quel que soit M.
        for q in range(4):
            dX[:, q, :] += X[:, q, :] @ M - X[:, q, :] * departures[None, :]

        return dX.reshape(-1)

    return rhs


def simulate_regions(
    cfg: RegionalConfig,
    data: ProjectData,
    C: np.ndarray,
    regions: Sequence[Region],
    label: str = "regional",
) -> dict[str, Any]:
    """Run the metapopulation and package it like a national run.

    The state is laid out as (age, compartment, region), the same shape
    ``simulate_network`` uses for (age, compartment, context). ``package_result``
    therefore applies unchanged, and its ``by_context`` axis carries the regions.
    """
    region_ids = [r.id for r in regions]
    populations = np.array([r.population for r in regions], dtype=float)

    alpha = build_alpha(cfg, data)
    beta = build_beta_vector(cfg, region_ids)
    N0 = build_regional_populations(data, populations)
    X0 = build_regional_initial_state(cfg, data, region_ids, N0)

    weights = np.ones(len(regions))
    for region_id, value in cfg.mobility_by_region.items():
        if region_id not in region_ids:
            raise ValueError(f"Unknown region in mobility_by_region: {region_id!r}")
        if not 0.0 <= value <= 1.0:
            raise ValueError(f"Mobility multiplier must be in [0, 1] (region {region_id!r}).")
        weights[region_ids.index(region_id)] = float(value)

    distances = build_distance_matrix(regions)
    M = build_exchange_matrix(
        populations,
        distances,
        cfg.mobility_rate,
        cfg.gravity_attraction,
        cfg.gravity_decay,
        weights=weights,
    )
    n_reg = len(regions)
    rhs = build_rhs(cfg, C, alpha, beta, M, n_reg=n_reg)

    # Le motif n'est fourni qu'aux solveurs qui construisent une jacobienne :
    # les explicites rejettent l'argument.
    options = (
        {"jac_sparsity": build_jacobian_sparsity(n_reg)}
        if cfg.solver in SOLVEURS_IMPLICITES
        else {}
    )
    t, y = _run_ode(_ode_config(cfg), rhs, X0.reshape(-1), **options)
    X = y.reshape(len(t), N_AGE, 4, n_reg)

    result = package_result(t, X, cfg, data, alpha, label, X0.sum(), C_for_rt=C)
    result["regions"] = list(regions)
    result["region_ids"] = region_ids
    result["initial_population_by_region"] = N0
    result["exchange_matrix"] = M
    result["distance_matrix"] = distances
    result["beta_by_region_resolved"] = beta
    return result
