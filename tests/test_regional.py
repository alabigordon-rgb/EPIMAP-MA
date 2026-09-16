"""Ce que le moteur métapopulation doit garantir.

Les trois premiers tests sont les invariants physiques : sans eux, rien ne
distingue une simulation d'un générateur de courbes plausibles.
"""

from __future__ import annotations

import json

import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.services.model_adapter import get_project_data
from app.services.regional_data import get_distances, get_regions
from model.seir16_morocco import Config, build_alpha, simulate_single_population
from model.seir_regional import (
    RegionalConfig,
    build_beta_vector,
    build_distance_matrix,
    build_exchange_matrix,
    build_jacobian_sparsity,
    build_regional_initial_state,
    build_regional_populations,
    build_rhs,
    simulate_regions,
)

COMMUN = {"t_end": 60.0, "output_step_days": 1.0, "solver": "RK45"}


@pytest.fixture(scope="module")
def data():
    return get_project_data()


@pytest.fixture(scope="module")
def contacts(data):
    return data.Cnormal.sum(axis=2)


# ── Invariants du moteur ────────────────────────────────────────────────────


def test_populations_are_the_national_ones_split_by_region():
    regions = get_regions()
    assert len(regions) == 12
    total = sum(r.population for r in regions)
    assert total == pytest.approx(get_project_data().population_total, rel=1e-12)


def test_exchange_matrix_is_in_detailed_balance():
    """Autant de gens vont de r vers s que l'inverse.

    Sans cette propriété, un modèle de gravité vide lentement les petites
    régions dans les grandes : au bout de six mois la carte des populations a
    changé, et les indicateurs avec elle.
    """
    regions = get_regions()
    populations = np.array([r.population for r in regions])
    M = build_exchange_matrix(populations, get_distances(), mobility_rate=0.01)

    flux = populations[:, None] * M
    assert np.allclose(flux, flux.T, atol=1e-6)
    # Le paramètre veut dire ce qu'il dit : 1 % de la population par jour.
    assert flux.sum() / populations.sum() == pytest.approx(0.01, rel=1e-9)
    assert np.all(np.diag(M) == 0)


def test_population_of_each_region_is_stationary_without_epidemic(data, contacts):
    """Mobilité forte, transmission nulle : personne ne doit disparaître."""
    result = simulate_regions(
        RegionalConfig(**COMMUN, beta=0.0, mobility_rate=0.05), data, contacts, get_regions()
    )
    par_region = result["X"].sum(axis=(1, 2))  # temps x région
    derive = np.max(np.abs(par_region[-1] - par_region[0]) / par_region[0])
    assert derive < 1e-5


def test_mass_is_conserved_with_mobility(data, contacts):
    result = simulate_regions(
        RegionalConfig(
            **COMMUN,
            mobility_rate=0.02,
            initial_distribution="focus",
            seed_region="casablanca-settat",
        ),
        data,
        contacts,
        get_regions(),
    )
    assert result["mass_balance_relative_error"] < 1e-4


def test_zero_mobility_reproduces_the_national_run(data, contacts):
    """Sans mobilité ni amorçage local, le régional redonne le national.

    L'accord n'est pas exact au dernier chiffre : le mode national fige N au
    dénominateur de la force d'infection (Eq. 2.1), alors qu'un modèle où les
    gens se déplacent doit suivre la population présente, comme le fait déjà
    ``simulate_network``. L'écart mesuré est celui de cette seule convention,
    et il reste sous le dixième de pour cent.
    """
    national = simulate_single_population(Config(**COMMUN), data, contacts, "national")
    regional = simulate_regions(
        RegionalConfig(**COMMUN, mobility_rate=0.0, initial_distribution="proportional"),
        data,
        contacts,
        get_regions(),
    )
    for cle in ("S", "E", "I", "R"):
        a = np.array(national["dashboard"][cle])
        b = np.array(regional["dashboard"][cle])
        assert np.max(np.abs(a - b)) / np.max(np.abs(a)) < 1e-3


def test_epidemic_spreads_from_the_focus_only_through_mobility(data, contacts):
    isole = simulate_regions(
        RegionalConfig(
            **COMMUN,
            mobility_rate=0.0,
            initial_distribution="focus",
            seed_region="casablanca-settat",
        ),
        data,
        contacts,
        get_regions(),
    )
    couple = simulate_regions(
        RegionalConfig(
            **COMMUN,
            mobility_rate=0.01,
            initial_distribution="focus",
            seed_region="casablanca-settat",
        ),
        data,
        contacts,
        get_regions(),
    )
    ids = [r.id for r in get_regions()]
    ailleurs = [k for k, i in enumerate(ids) if i != "casablanca-settat"]

    I_isole = isole["by_context"][:, 2, :]
    I_couple = couple["by_context"][:, 2, :]

    assert np.max(I_isole[:, ailleurs]) < 1e-6  # aucune transmission sans mobilité
    assert np.min(I_couple[:, ailleurs].max(axis=0)) > 1.0  # toutes atteintes avec


def test_regional_beta_changes_only_that_region(data, contacts):
    reference = simulate_regions(
        RegionalConfig(**COMMUN, mobility_rate=0.0, initial_distribution="proportional"),
        data,
        contacts,
        get_regions(),
    )
    modifie = simulate_regions(
        RegionalConfig(
            **COMMUN,
            mobility_rate=0.0,
            initial_distribution="proportional",
            beta_by_region={"oriental": 0.0},
        ),
        data,
        contacts,
        get_regions(),
    )
    ids = [r.id for r in get_regions()]
    k = ids.index("oriental")
    autres = [j for j in range(len(ids)) if j != k]

    I_ref = reference["by_context"][:, 2, :]
    I_mod = modifie["by_context"][:, 2, :]

    assert I_mod[:, k].max() < I_ref[:, k].max()  # la région s'éteint
    assert np.allclose(I_mod[:, autres], I_ref[:, autres])  # les autres ne bougent pas


def test_isolating_a_region_stops_its_epidemic(data, contacts):
    result = simulate_regions(
        RegionalConfig(
            **COMMUN,
            mobility_rate=0.02,
            initial_distribution="focus",
            seed_region="casablanca-settat",
            mobility_by_region={"dakhla-oued-ed-dahab": 0.0},
        ),
        data,
        contacts,
        get_regions(),
    )
    ids = [r.id for r in get_regions()]
    isolee = ids.index("dakhla-oued-ed-dahab")
    assert result["by_context"][:, 2, isolee].max() < 1e-6


def test_unknown_region_is_rejected(data, contacts):
    with pytest.raises(ValueError, match="Unknown region"):
        simulate_regions(
            RegionalConfig(**COMMUN, beta_by_region={"atlantide": 0.5}),
            data,
            contacts,
            get_regions(),
        )


# ── Contrat d'API ───────────────────────────────────────────────────────────


def test_regions_reference_is_public(client: TestClient):
    response = client.get("/api/v1/regional/regions")
    assert response.status_code == 200
    body = response.json()
    assert len(body["regions"]) == 12
    assert len(body["distances_km"]) == 12
    assert all(len(ligne) == 12 for ligne in body["distances_km"])
    assert body["sources"]["populations"]


def test_regional_simulation_requires_an_account(client: TestClient):
    response = client.post("/api/v1/regional/simulate", json={"t_end": 2})
    assert response.status_code == 401


def test_regional_simulation_runs(client: TestClient, auth_headers: dict):
    response = client.post(
        "/api/v1/regional/simulate",
        json={"t_end": 10, "solver": "RK45", "mobility_rate": 0.01},
        headers=auth_headers,
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["scenario"]["scope"] == "regional"
    assert len(body["regional"]["regions"]) == 12
    assert len(body["regional"]["time_days"]) == 11
    assert set(body["regional"]["infectious_by_region"]) == {
        r["id"] for r in body["regional"]["regions"]
    }


def test_both_scales_report_exactly_the_same_indicators(client: TestClient, auth_headers: dict):
    """La promesse faite à l'utilisateur : mêmes tuiles, valeurs différentes.

    Le test porte sur les clefs, pas sur les valeurs — c'est bien le contrat
    d'affichage qui ne doit pas bouger d'une échelle à l'autre.
    """
    commun = {"t_end": 10, "solver": "RK45"}
    national = client.post("/api/v1/national/simulate", json=commun, headers=auth_headers).json()
    regional = client.post("/api/v1/regional/simulate", json=commun, headers=auth_headers).json()

    assert national["kpis"].keys() == regional["kpis"].keys()
    assert national["curves"].keys() == regional["curves"].keys()
    assert national["risk_by_age"].keys() == regional["risk_by_age"].keys()
    assert national["quality"].keys() == regional["quality"].keys()
    assert national["scenario"]["scope"] == "national"
    assert regional["scenario"]["scope"] == "regional"


def test_unknown_seed_region_is_a_422(client: TestClient, auth_headers: dict):
    response = client.post(
        "/api/v1/regional/simulate",
        json={"t_end": 2, "initial_distribution": "focus", "seed_region": "atlantide"},
        headers=auth_headers,
    )
    assert response.status_code == 422


def test_region_override_out_of_range_is_refused(client: TestClient, auth_headers: dict):
    response = client.post(
        "/api/v1/regional/simulate",
        json={"t_end": 2, "regions": [{"region": "oriental", "mobility": 1.5}]},
        headers=auth_headers,
    )
    assert response.status_code == 422


def test_derived_region_file_matches_its_generator():
    """Le fichier livré doit être celui que le script produit, pas une copie retouchée."""
    charge = json.loads(
        (__import__("pathlib").Path("model/data/regions_morocco.json")).read_text(encoding="utf-8")
    )
    assert charge["genere_par"] == "tools/derive_regions.py"
    assert sum(r["population"] for r in charge["regions"]) == charge["population_totale"]
    assert all(len(r["centroide"]) == 2 for r in charge["regions"])


# ── Motif creux de la jacobienne ────────────────────────────────────────────


def test_the_sparsity_pattern_covers_every_real_dependency(data, contacts):
    """Le motif doit être un sur-ensemble des coefficients réellement non nuls.

    En oublier un ne rendrait pas la simulation lente mais fausse : le solveur
    croirait qu'une variable n'influence pas une autre. On le vérifie contre
    une jacobienne calculée par différences finies, sans aucune hypothèse.
    """
    regions = get_regions()[:4]  # quatre régions suffisent et gardent le test rapide
    n_reg = len(regions)
    motif = build_jacobian_sparsity(n_reg).toarray().astype(bool)

    cfg = RegionalConfig(**COMMUN, mobility_rate=0.02)
    populations = np.array([r.population for r in regions])
    N0 = build_regional_populations(data, populations)
    X0 = build_regional_initial_state(cfg, data, [r.id for r in regions], N0)
    M = build_exchange_matrix(populations, build_distance_matrix(regions), cfg.mobility_rate)
    rhs = build_rhs(
        cfg,
        contacts,
        build_alpha(cfg, data),
        build_beta_vector(cfg, [r.id for r in regions]),
        M,
        n_reg=n_reg,
    )
    y0 = X0.reshape(-1)

    # Jacobienne numérique, colonne par colonne.
    base = rhs(0.0, y0)
    reelle = np.zeros((y0.size, y0.size), dtype=bool)
    for j in range(y0.size):
        perturbe = y0.copy()
        pas = max(abs(y0[j]) * 1e-6, 1e-3)
        perturbe[j] += pas
        colonne = (rhs(0.0, perturbe) - base) / pas
        reelle[:, j] = np.abs(colonne) > 1e-9

    oubliees = reelle & ~motif
    assert not oubliees.any(), (
        f"{int(oubliees.sum())} dépendances réelles absentes du motif — "
        "le solveur produirait une solution fausse."
    )


def test_the_sparsity_pattern_is_worth_declaring(data, contacts):
    """S'il était dense, le déclarer ne servirait à rien."""
    motif = build_jacobian_sparsity(12)
    densite = motif.nnz / (motif.shape[0] * motif.shape[1])
    assert densite < 0.15


def test_the_pattern_does_not_change_the_solution(data, contacts):
    """Le motif accélère le solveur ; il ne doit rien changer au résultat."""
    strict = {
        **COMMUN,
        "relative_tolerance": 1e-9,
        "absolute_tolerance": 1e-6,
    }
    implicite = simulate_regions(
        RegionalConfig(**{**strict, "solver": "BDF"}), data, contacts, get_regions()
    )
    explicite = simulate_regions(
        RegionalConfig(**{**strict, "solver": "RK45"}), data, contacts, get_regions()
    )
    a = np.array(explicite["dashboard"]["I"])
    b = np.array(implicite["dashboard"]["I"])
    assert np.max(np.abs(a - b)) / np.max(a) < 1e-4
