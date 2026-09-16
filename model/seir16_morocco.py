"""SEIR16 Morocco - Python conversion of the supplied MATLAB R2018a project.

Scientific basis
----------------
Lamghari et al. (2024), Mathematical Biosciences and Engineering 21(3),
4370-4396. DOI: 10.3934/mbe.2024193

The model is exactly the four-compartment, 16-age-group SEIR system in Eq. (2.1):
    dS_i/dt = -lambda_i S_i
    dE_i/dt =  lambda_i S_i - gamma_E E_i
    dI_i/dt =  gamma_E E_i - gamma_I I_i - alpha_i I_i
    dR_i/dt =  gamma_I I_i
    lambda_i = beta * sum_j C_ij I_j/N_j

There is no D compartment. Mortality removal alpha_i I_i is reported only as a
derived diagnostic, matching the supplied MATLAB project.
"""
from __future__ import annotations

import json
import warnings
from collections.abc import Iterable, Mapping
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any

import numpy as np
from scipy.integrate import cumulative_trapezoid, solve_ivp, trapezoid
from scipy.io import loadmat

PAPER_DOI = "10.3934/mbe.2024193"
PAPER_URL = "https://doi.org/10.3934/mbe.2024193"
AGE_LABELS_DEFAULT = [
    "0-4", "5-9", "10-14", "15-19", "20-24", "25-29", "30-34", "35-39",
    "40-44", "45-49", "50-54", "55-59", "60-64", "65-69", "70-74", "75-79",
]


def _cellstr(x: Any) -> list[str]:
    a = np.atleast_1d(x)
    return [str(v).strip() for v in a.tolist()]


def _safe_divide(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    out = np.zeros_like(np.asarray(a, dtype=float), dtype=float)
    np.divide(a, b, out=out, where=np.asarray(b) > 0)
    return out


def _expand_initial(value: Any, n_age: int = 16) -> np.ndarray:
    a = np.asarray(value, dtype=float)
    if a.ndim == 0:
        a = np.full(n_age, float(a))
    else:
        a = a.reshape(-1)
        if a.size != n_age:
            raise ValueError("Initial vectors must contain exactly 16 entries.")
    if np.any(~np.isfinite(a)) or np.any(a < 0):
        raise ValueError("Initial values must be finite and non-negative.")
    return a


@dataclass
class Config:
    t_start: float = 0.0
    t_end: float = 180.0
    output_step_days: float = 1.0
    beta: float = 0.0962
    gammaE: float = 1.0 / 14.0
    gammaI: float = 6.19e-4
    alpha_interpretation: str = "percent_to_fraction"
    initial_exposed_per_age: Any = 0.0
    initial_infectious_per_age: Any = 1.0
    initial_recovered_per_age: Any = 0.0
    distancing_contact_set: str = "sd_200m"
    flow_mode: str = "stationary25"
    base_flow_rate: float = 0.25
    network_seed_mode: str = "proportional"
    relocate_restricted_at_initial_time: bool = True
    relocate_closed_context_at_initial_time: bool = True
    solver: str = "BDF"  # scipy analogue of MATLAB ode15s
    relative_tolerance: float = 1e-6
    absolute_tolerance: float = 1e-8
    max_step_days: float = 1.0
    run_static_comparison: bool = True
    run_network_scenarios: bool = False

    @classmethod
    def from_mapping(cls, values: Mapping[str, Any] | None) -> Config:
        cfg = cls()
        if not values:
            return cfg
        aliases = {
            "tspan": None,
            "gamma_E": "gammaE", "gamma_I": "gammaI",
            "initialExposedPerAge": "initial_exposed_per_age",
            "initialInfectiousPerAge": "initial_infectious_per_age",
            "initialRecoveredPerAge": "initial_recovered_per_age",
            "distancingContactSet": "distancing_contact_set",
            "flowMode": "flow_mode", "baseFlowRate": "base_flow_rate",
            "networkSeedMode": "network_seed_mode",
            "relativeTolerance": "relative_tolerance",
            "absoluteTolerance": "absolute_tolerance",
            "maxStepDays": "max_step_days",
            "runStaticComparison": "run_static_comparison",
            "runNetworkScenarios": "run_network_scenarios",
            "alphaInterpretation": "alpha_interpretation",
        }
        d = dict(values)
        if "tspan" in d:
            ts = list(d.pop("tspan"))
            if len(ts) < 2:
                raise ValueError("tspan must contain at least [start, end].")
            cfg.t_start, cfg.t_end = float(ts[0]), float(ts[-1])
        for key, val in d.items():
            target = aliases.get(key, key)
            if target is None:
                continue
            if not hasattr(cfg, target):
                raise KeyError(f"Unknown configuration field: {key}")
            setattr(cfg, target, val)
        cfg.validate()
        return cfg

    def validate(self) -> None:
        if self.t_end <= self.t_start:
            raise ValueError("t_end must be greater than t_start.")
        if self.output_step_days <= 0 or self.max_step_days <= 0:
            raise ValueError("Time steps must be positive.")
        if not (0 <= self.beta <= 1):
            raise ValueError("beta must be between 0 and 1.")
        if self.gammaE <= 0 or self.gammaI < 0 or self.base_flow_rate < 0:
            raise ValueError("Invalid epidemiological/flow rates.")
        if self.alpha_interpretation not in {"percent_to_fraction", "raw_table_values"}:
            raise ValueError("Unknown alpha_interpretation.")
        if self.solver not in {"BDF", "RK45", "Radau", "LSODA", "DOP853"}:
            raise ValueError("Unsupported scipy solve_ivp solver.")


@dataclass
class ProjectData:
    age_labels: list[str]
    context_names: list[str]
    context_long_names: list[str]
    Cnormal: np.ndarray
    Cid045: np.ndarray
    Cpd122: np.ndarray
    Csd200: np.ndarray
    distance_levels_m: np.ndarray
    national_demography_pct: np.ndarray
    alpha_percent: np.ndarray
    context_demography_pct: np.ndarray
    population_total: float
    paper_beta: float
    paper_gammaE: float
    paper_gammaI: float
    distancing_is_original: bool
    Cpolymod_all: np.ndarray
    Cpolymod_home: np.ndarray
    Cpolymod_school: np.ndarray
    Cpolymod_work: np.ndarray
    Cpolymod_other: np.ndarray

    @property
    def Nage(self) -> np.ndarray:
        p = self.national_demography_pct / self.national_demography_pct.sum()
        return self.population_total * p


def load_project_data(data_dir: str | Path) -> ProjectData:
    data_dir = Path(data_dir)
    s = loadmat(data_dir / "SFM_Morocco_16Age.mat", squeeze_me=True, struct_as_record=False)
    q = loadmat(data_dir / "POLYMOD_Morocco_16Age.mat", squeeze_me=True, struct_as_record=False)
    data = ProjectData(
        age_labels=_cellstr(s["age_labels"]),
        context_names=_cellstr(s["context_names"]),
        context_long_names=_cellstr(s["context_long_names"]),
        Cnormal=np.asarray(s["C_normal"], dtype=float),
        Cid045=np.asarray(s["C_id_045m"], dtype=float),
        Cpd122=np.asarray(s["C_pd_122m"], dtype=float),
        Csd200=np.asarray(s["C_sd_200m"], dtype=float),
        distance_levels_m=np.asarray(s["distance_levels_m"], dtype=float).reshape(-1),
        national_demography_pct=np.asarray(s["national_demography_pct"], dtype=float).reshape(-1),
        alpha_percent=np.asarray(s["alpha_percent"], dtype=float).reshape(-1),
        context_demography_pct=np.asarray(s["context_demography_pct"], dtype=float),
        population_total=float(s["population_total"]),
        paper_beta=float(s["paper_beta"]),
        paper_gammaE=float(s["paper_sigma"]),
        paper_gammaI=float(s["paper_gamma"]),
        distancing_is_original=bool(s["distancing_is_original"]),
        Cpolymod_all=np.asarray(q["C_all"], dtype=float),
        Cpolymod_home=np.asarray(q["C_home"], dtype=float),
        Cpolymod_school=np.asarray(q["C_school"], dtype=float),
        Cpolymod_work=np.asarray(q["C_work"], dtype=float),
        Cpolymod_other=np.asarray(q["C_other"], dtype=float),
    )
    validate_project_data(data)
    return data


def validate_project_data(data: ProjectData) -> None:
    if len(data.age_labels) != 16 or len(data.context_names) != 5:
        raise ValueError("The project requires 16 age groups and 5 contexts.")
    for name, cube in {
        "normal": data.Cnormal, "id_045m": data.Cid045,
        "pd_122m": data.Cpd122, "sd_200m": data.Csd200,
    }.items():
        if cube.shape != (16, 16, 5) or np.any(~np.isfinite(cube)) or np.any(cube < 0):
            raise ValueError(f"Invalid contact matrix cube: {name}")
    if data.context_demography_pct.shape != (16, 5):
        raise ValueError("context_demography_pct must have shape (16, 5).")
    if data.Cpolymod_all.shape != (16, 16):
        raise ValueError("POLYMOD C_all must have shape (16, 16).")


def build_alpha(cfg: Config, data: ProjectData) -> np.ndarray:
    if cfg.alpha_interpretation == "percent_to_fraction":
        return data.alpha_percent / 100.0
    return data.alpha_percent.copy()


def select_contact_cube(data: ProjectData, code: str) -> np.ndarray:
    choices = {"id_045m": data.Cid045, "pd_122m": data.Cpd122, "sd_200m": data.Csd200}
    if code not in choices:
        raise ValueError(f"Unknown distancing contact set: {code}")
    return choices[code]


def build_single_initial_state(cfg: Config, data: ProjectData) -> np.ndarray:
    E0 = _expand_initial(cfg.initial_exposed_per_age)
    I0 = _expand_initial(cfg.initial_infectious_per_age)
    R0 = _expand_initial(cfg.initial_recovered_per_age)
    S0 = data.Nage - E0 - I0 - R0
    if np.any(S0 < 0):
        raise ValueError("Initial E/I/R states exceed the age-group population.")
    return np.column_stack([S0, E0, I0, R0])


def _output_times(cfg: Config) -> np.ndarray:
    n = int(np.floor((cfg.t_end - cfg.t_start) / cfg.output_step_days + 1e-12))
    t = cfg.t_start + np.arange(n + 1) * cfg.output_step_days
    if t[-1] < cfg.t_end - 1e-10:
        t = np.append(t, cfg.t_end)
    return t


def _run_ode(cfg: Config, rhs, y0: np.ndarray, **options) -> tuple[np.ndarray, np.ndarray]:
    """Integrate `rhs`. `options` is forwarded to solve_ivp (e.g. jac_sparsity)."""
    sol = solve_ivp(
        rhs, (cfg.t_start, cfg.t_end), y0, method=cfg.solver,
        t_eval=_output_times(cfg), rtol=cfg.relative_tolerance,
        atol=cfg.absolute_tolerance, max_step=cfg.max_step_days, **options,
    )
    if not sol.success:
        if cfg.solver == "BDF":
            warnings.warn(
                f"BDF failed ({sol.message}); retrying with RK45.", stacklevel=2
            )
            fallback = Config.from_mapping({**asdict(cfg), "solver": "RK45"})
            # RK45 is explicit: a Jacobian pattern would be rejected.
            return _run_ode(fallback, rhs, y0)
        raise RuntimeError(sol.message)
    return sol.t, sol.y.T


def calculate_rt_by_age(S: np.ndarray, N: np.ndarray, C: np.ndarray,
                        beta: float, gammaI: float, alpha: np.ndarray) -> np.ndarray:
    """Derived dashboard diagnostic (not defined in Lamghari et al. Eq. 2.1).

    At each time, construct a next-generation matrix:
      K_ij(t) = beta * S_i(t) * C_ij / N_j / (gammaI + alpha_j)
    and return its spectral radius. Exposed individuals are assumed to progress to I.
    """
    removal = gammaI + alpha
    if np.any(removal <= 0):
        return np.full(S.shape[0], np.nan)
    out = np.empty(S.shape[0])
    for k in range(S.shape[0]):
        K = beta * (S[k, :, None] * C) / np.where(N[None, :] > 0, N[None, :], np.inf)
        K = K / removal[None, :]
        out[k] = float(np.max(np.abs(np.linalg.eigvals(K))))
    return out


def package_result(t: np.ndarray, X: np.ndarray, cfg: Config, data: ProjectData,
                   alpha: np.ndarray, label: str, initial_total: float,
                   C_for_rt: np.ndarray | None = None) -> dict[str, Any]:
    # X: time x age x compartment x context
    aggregate = X.sum(axis=(1, 3))                       # time x 4
    by_age = X.sum(axis=3)                              # time x age x 4
    by_context = X.sum(axis=1)                          # time x 4 x context
    mortality_rate = by_age[:, :, 2] @ alpha
    mortality_removed = np.concatenate([[0.0], cumulative_trapezoid(mortality_rate, t)])
    living_total = aggregate.sum(axis=1)
    S, E, I, R = aggregate.T
    peak_idx = int(np.argmax(I))
    cumulative_incidence = float(trapezoid(cfg.gammaE * E, t))
    infectious_person_days = float(trapezoid(I, t))

    age_I = by_age[:, :, 2]
    age_S = by_age[:, :, 0]
    peak_age_idx = np.argmax(age_I, axis=0)
    age_pop0 = by_age[0].sum(axis=1)
    attack_age = 100 * _safe_divide(age_S[0] - age_S[-1], age_pop0)
    cumulative_incidence_age = np.array([trapezoid(cfg.gammaE * by_age[:, a, 1], t) for a in range(16)])

    metrics = {
        "peak_infectious": float(I[peak_idx]),
        "peak_day": float(t[peak_idx]),
        "cumulative_incidence": cumulative_incidence,
        "infectious_person_days": infectious_person_days,
        "cumulative_mortality_removal": float(mortality_removed[-1]),
        "final_susceptible": float(S[-1]),
        "final_living_population": float(aggregate[-1].sum()),
        "attack_rate_percent": float(100 * (initial_total - S[-1]) / max(initial_total, 1.0)),
    }
    risk_by_age = {
        "age_labels": data.age_labels,
        "peak_infectious": age_I.max(axis=0).tolist(),
        "peak_day": t[peak_age_idx].tolist(),
        "attack_rate_percent": attack_age.tolist(),
        "cumulative_incidence": cumulative_incidence_age.tolist(),
        "cumulative_mortality_removal": [
            float(trapezoid(alpha[a] * age_I[:, a], t)) for a in range(16)
        ],
    }
    dashboard = {
        "time_days": t.tolist(),
        "S": S.tolist(), "E": E.tolist(), "I": I.tolist(), "R": R.tolist(),
        "cumulative_mortality_removal": mortality_removed.tolist(),
        "risk_by_age": risk_by_age,
    }
    if C_for_rt is not None:
        # Static population N fixed as in Eq. 2.1 denominator.
        dashboard["R_effective_derived"] = calculate_rt_by_age(
            age_S, data.Nage, C_for_rt, cfg.beta, cfg.gammaI, alpha
        ).tolist()

    balance_error = float(np.max(np.abs(living_total + mortality_removed - initial_total)) / max(initial_total, 1.0))
    return {
        "label": label,
        "t": t,
        "X": X,
        "aggregate": aggregate,
        "by_age": by_age,
        "by_context": by_context,
        "mortality_removal_rate": mortality_rate,
        "mortality_removed": mortality_removed,
        "metrics": metrics,
        "dashboard": dashboard,
        "mass_balance_relative_error": balance_error,
        "minimum_state": float(X.min()),
    }


def simulate_single_population(cfg: Config, data: ProjectData, C: np.ndarray, label: str) -> dict[str, Any]:
    alpha = build_alpha(cfg, data)
    X0 = build_single_initial_state(cfg, data)
    Nfixed = data.Nage.copy()

    def rhs(_t: float, y: np.ndarray) -> np.ndarray:
        X = y.reshape(16, 4)
        S, E, I = X[:, 0], X[:, 1], X[:, 2]
        lam = cfg.beta * (C @ _safe_divide(I, Nfixed))
        new_exposure = lam * S
        dS = -new_exposure
        dE = new_exposure - cfg.gammaE * E
        dI = cfg.gammaE * E - cfg.gammaI * I - alpha * I
        dR = cfg.gammaI * I
        return np.column_stack([dS, dE, dI, dR]).reshape(-1)

    t, y = _run_ode(cfg, rhs, X0.reshape(-1))
    X = y.reshape(len(t), 16, 4, 1)
    return package_result(t, X, cfg, data, alpha, label, X0.sum(), C_for_rt=C)


def build_context_occupancy_shares(context_demography_pct: np.ndarray) -> np.ndarray:
    shares = np.maximum(context_demography_pct, 0.0).copy()
    for a in range(shares.shape[0]):
        total = shares[a].sum()
        shares[a] = np.array([1, 0, 0, 0, 0], dtype=float) if total <= 0 else shares[a] / total
    return shares


def build_flow_tensor(cfg: Config, shares: np.ndarray) -> np.ndarray:
    n_age, n_ctx = shares.shape
    F = np.zeros((n_age, n_ctx, n_ctx))
    for a in range(n_age):
        p = shares[a]
        for origin in range(n_ctx):
            for destination in range(n_ctx):
                if origin == destination or p[destination] <= 0:
                    continue
                if cfg.flow_mode == "stationary25":
                    F[a, origin, destination] = cfg.base_flow_rate * p[destination]
                elif cfg.flow_mode == "paper_literal25":
                    if p[origin] > 0:
                        F[a, origin, destination] = cfg.base_flow_rate
                else:
                    raise ValueError(f"Unknown flow_mode: {cfg.flow_mode}")
    return F


def _context_index(context_names: Iterable[str], target: str) -> int:
    return list(context_names).index(target)


def apply_superspreader_restrictions(F: np.ndarray, NcontextAge: np.ndarray,
                                     context_names: list[str], relocate: bool = True):
    Fnew, Nnew = F.copy(), NcontextAge.copy()
    home = _context_index(context_names, "home")
    # MATLAB 1-based sets converted to Python 0-based indices.
    age_sets = {
        "work": np.arange(4, 13),
        "school": np.array(list(range(2, 9)) + [11]),
        "public": np.arange(4, 15),
        "shop": np.arange(4, 14),
    }
    for name, ages in age_sets.items():
        destination = _context_index(context_names, name)
        Fnew[ages, home, destination] = 0.0
        if relocate:
            Nnew[ages, home] += Nnew[ages, destination]
            Nnew[ages, destination] = 0.0
    return Fnew, Nnew


def close_context_scenario(F: np.ndarray, NcontextAge: np.ndarray, C: np.ndarray,
                           context_names: list[str], context_name: str, relocate: bool = True):
    Fnew, Nnew, Cnew = F.copy(), NcontextAge.copy(), C.copy()
    home = _context_index(context_names, "home")
    closed = _context_index(context_names, context_name)
    Fnew[:, :, closed] = 0.0
    Fnew[:, closed, :] = 0.0
    Cnew[:, :, closed] = 0.0
    if relocate:
        Nnew[:, home] += Nnew[:, closed]
        Nnew[:, closed] = 0.0
    return Fnew, Nnew, Cnew


def build_network_initial_state(cfg: Config, data: ProjectData, NcontextAge: np.ndarray) -> np.ndarray:
    Eage = _expand_initial(cfg.initial_exposed_per_age)
    Iage = _expand_initial(cfg.initial_infectious_per_age)
    Rage = _expand_initial(cfg.initial_recovered_per_age)
    X0 = np.zeros((16, 4, 5))
    for a in range(16):
        total_age = NcontextAge[a].sum()
        if total_age <= 0:
            continue
        if cfg.network_seed_mode == "proportional":
            w = NcontextAge[a] / total_age
        elif cfg.network_seed_mode == "home":
            w = np.zeros(5); w[_context_index(data.context_names, "home")] = 1.0
        else:
            raise ValueError(f"Unknown network_seed_mode: {cfg.network_seed_mode}")
        X0[a, 1, :] = Eage[a] * w
        X0[a, 2, :] = Iage[a] * w
        X0[a, 3, :] = Rage[a] * w
    for c in range(5):
        X0[:, 0, c] = NcontextAge[:, c] - X0[:, 1, c] - X0[:, 2, c] - X0[:, 3, c]
    if np.any(X0 < -1e-8):
        raise ValueError("Initial seeds exceed context-age population.")
    X0[X0 < 0] = 0.0
    return X0


def _transport_contribution(values: np.ndarray, F: np.ndarray) -> np.ndarray:
    n_age = values.shape[0]
    contribution = np.zeros_like(values)
    for a in range(n_age):
        Fa = F[a]
        x = values[a]
        departure = Fa.sum(axis=1) * x
        arrival = Fa.T @ x
        contribution[a] = arrival - departure
    return contribution


def simulate_network(cfg: Config, data: ProjectData, Ccube: np.ndarray, F: np.ndarray,
                     NcontextAge: np.ndarray, label: str) -> dict[str, Any]:
    alpha = build_alpha(cfg, data)
    X0 = build_network_initial_state(cfg, data, NcontextAge)

    def rhs(_t: float, y: np.ndarray) -> np.ndarray:
        X = y.reshape(16, 4, 5)
        dX = np.zeros_like(X)
        for c in range(5):
            S, E, I, R = X[:, 0, c], X[:, 1, c], X[:, 2, c], X[:, 3, c]
            Nlocal = S + E + I + R
            lam = cfg.beta * (Ccube[:, :, c] @ _safe_divide(I, Nlocal))
            new_exposure = lam * S
            dX[:, 0, c] = -new_exposure
            dX[:, 1, c] = new_exposure - cfg.gammaE * E
            dX[:, 2, c] = cfg.gammaE * E - cfg.gammaI * I - alpha * I
            dX[:, 3, c] = cfg.gammaI * I
        for q in range(4):
            dX[:, q, :] += _transport_contribution(X[:, q, :], F)
        return dX.reshape(-1)

    t, y = _run_ode(cfg, rhs, X0.reshape(-1))
    X = y.reshape(len(t), 16, 4, 5)
    result = package_result(t, X, cfg, data, alpha, label, X0.sum(), C_for_rt=None)
    result["initial_population_by_context_age"] = NcontextAge
    result["flow_tensor"] = F
    return result


def _reduction(reference: float, scenario: float) -> float:
    return float("nan") if reference <= 0 else 100.0 * (1.0 - scenario / reference)


def _summary(results: Mapping[str, dict[str, Any]], baseline_name: str) -> list[dict[str, float | str]]:
    base = results[baseline_name]["metrics"]
    rows = []
    for name, r in results.items():
        m = r["metrics"]
        rows.append({
            "scenario": name,
            **m,
            "reduction_incidence_percent": _reduction(base["cumulative_incidence"], m["cumulative_incidence"]),
            "reduction_ipd_percent": _reduction(base["infectious_person_days"], m["infectious_person_days"]),
            "balance_error": r["mass_balance_relative_error"],
        })
    return rows


def run_simulation(user_config: Mapping[str, Any] | None = None,
                   data_dir: str | Path | None = None) -> dict[str, Any]:
    """Main platform-facing function.

    Parameters are supplied as a dictionary. The return object contains numpy arrays for
    scientific use and a JSON-ready ``dashboard`` payload under each scenario result.
    """
    cfg = Config.from_mapping(user_config)
    if data_dir is None:
        data_dir = Path(__file__).resolve().parent / "data"
    data = load_project_data(data_dir)
    alpha = build_alpha(cfg, data)

    out: dict[str, Any] = {
        "metadata": {
            "project": "SEIR16 Morocco - Python conversion",
            "paper_doi": PAPER_DOI,
            "paper_url": PAPER_URL,
            "model_equation": "Paper Eq. (2.1), four compartments S-E-I-R",
            "alpha_interpretation": cfg.alpha_interpretation,
        },
        "config": asdict(cfg),
        "age_labels": data.age_labels,
        "context_names": data.context_names,
        "parameters": {
            "beta": cfg.beta, "gammaE": cfg.gammaE, "gammaI": cfg.gammaI,
            "alpha": alpha.tolist(), "alpha_percent_table": data.alpha_percent.tolist(),
            "population_total": data.population_total, "population_by_age": data.Nage.tolist(),
        },
    }

    if cfg.run_static_comparison:
        matrices = {
            "normal": data.Cnormal.sum(axis=2),
            "id_045m": data.Cid045.sum(axis=2),
            "pd_122m": data.Cpd122.sum(axis=2),
            "sd_200m": data.Csd200.sum(axis=2),
            "polymod": data.Cpolymod_all,
        }
        static = {name: simulate_single_population(cfg, data, C, name) for name, C in matrices.items()}
        out["static"] = static
        out["static_summary"] = _summary(static, "normal")

    if cfg.run_network_scenarios:
        shares = build_context_occupancy_shares(data.context_demography_pct)
        Nbase = data.Nage[:, None] * shares
        Fbase = build_flow_tensor(cfg, shares)
        Cdist = select_contact_cube(data, cfg.distancing_contact_set)
        scenarios: list[tuple[str, np.ndarray, np.ndarray, np.ndarray]] = [
            ("baseline_normal_flows", data.Cnormal, Fbase, Nbase),
            ("distancing_2m_flows", Cdist, Fbase, Nbase),
        ]
        Fsup, Nsup = apply_superspreader_restrictions(
            Fbase, Nbase, data.context_names, cfg.relocate_restricted_at_initial_time
        )
        scenarios.extend([
            ("superspreader_movement_restriction", data.Cnormal, Fsup, Nsup),
            ("distancing_2m_plus_superspreaders", Cdist, Fsup, Nsup),
        ])
        for closure, sc_name in [
            ("work", "distancing_plus_work_closure"),
            ("school", "distancing_plus_school_closure"),
            ("public", "distancing_plus_public_closure"),
            ("shop", "distancing_plus_shop_closure"),
        ]:
            Fc, Nc, Cc = close_context_scenario(
                Fbase, Nbase, Cdist, data.context_names, closure,
                cfg.relocate_closed_context_at_initial_time,
            )
            scenarios.append((sc_name, Cc, Fc, Nc))
        network = {name: simulate_network(cfg, data, C, F, N, name) for name, C, F, N in scenarios}
        out["network"] = network
        out["network_summary"] = _summary(network, "baseline_normal_flows")

    return out


def result_to_jsonable(result: Any) -> Any:
    """Recursively convert numpy objects to JSON-compatible Python objects."""
    if isinstance(result, np.ndarray):
        return result.tolist()
    if isinstance(result, np.generic):
        return result.item()
    if isinstance(result, dict):
        return {k: result_to_jsonable(v) for k, v in result.items()}
    if isinstance(result, (list, tuple)):
        return [result_to_jsonable(v) for v in result]
    return result


def export_dashboard_json(out: Mapping[str, Any], file_path: str | Path) -> None:
    """Save a compact JSON intended for the web dashboard (not full X tensors)."""
    payload: dict[str, Any] = {
        "metadata": out["metadata"], "config": out["config"],
        "age_labels": out["age_labels"], "context_names": out["context_names"],
        "parameters": out["parameters"],
    }
    for collection_name in ("static", "network"):
        if collection_name in out:
            payload[collection_name] = {
                name: {"metrics": r["metrics"], "dashboard": r["dashboard"]}
                for name, r in out[collection_name].items()
            }
    if "static_summary" in out:
        payload["static_summary"] = out["static_summary"]
    if "network_summary" in out:
        payload["network_summary"] = out["network_summary"]
    Path(file_path).write_text(json.dumps(result_to_jsonable(payload), ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    # Example: run the same default static comparison as the supplied MATLAB main.m.
    here = Path(__file__).resolve().parent
    data = here / "data"
    if not data.exists():
        raise SystemExit("Place the supplied data/ directory next to seir16_morocco.py or call run_simulation(..., data_dir=...).")
    OUT = run_simulation(data_dir=data)
    export_dashboard_json(OUT, here / "epimap_dashboard_results.json")
    for row in OUT.get("static_summary", []):
        print(row)
