"""Les trois options qui ne sont pas des simulations à l'échelle du pays.

Deux d'entre elles ne produisent pas de trajectoire — une matrice de contacts
et une force d'infection se lisent à un instant — et la troisième compare des
scénarios au lieu d'en dérouler un. Ce que ces tests fixent avant tout, c'est
qu'elles ne prétendent pas au contraire.
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from tests.conftest import executer_simulation

COURT = {"t_end": 6, "output_step_days": 1}


def _resultat(client: TestClient, entetes: dict, chemin: str, corps: dict) -> dict:
    depot = client.post(f"/api/v1/{chemin}", json=corps, headers=entetes)
    assert depot.status_code == 202, depot.text
    etat = client.get(f"/api/v1/jobs/{depot.json()['job_id']}", headers=entetes).json()
    assert etat["status"] == "terminee", etat
    detail = client.get(f"/api/v1/simulations/{etat['simulation_id']}", headers=entetes)
    return detail.json()


# ── Matrice de contacts ─────────────────────────────────────────────────────


def test_the_contact_matrix_is_returned_with_its_readings(client: TestClient, auth_headers: dict):
    d = _resultat(client, auth_headers, "contact-matrix/run", {"contact_set": "normal"})
    sorties = d["result"]["outputs"]

    assert len(sorties["matrix"]) == 16
    assert all(len(ligne) == 16 for ligne in sorties["matrix"])
    assert len(sorties["contacts_par_age"]) == 16
    assert sorties["classe_la_plus_exposee"] in sorties["age_labels"]


def test_a_distancing_matrix_says_what_it_reduces(client: TestClient, auth_headers: dict):
    """Une matrice sous distanciation sans sa référence ne renseigne sur rien."""
    d = _resultat(client, auth_headers, "contact-matrix/run", {"contact_set": "sd_200m"})
    comparaison = d["result"]["outputs"]["comparaison"]

    assert comparaison["reference"] == "normal"
    assert comparaison["reduction_totale_percent"] > 0
    assert len(comparaison["reduction_par_age_percent"]) == 16


def test_the_reference_matrix_has_nothing_to_compare_itself_to(
    client: TestClient, auth_headers: dict
):
    d = _resultat(client, auth_headers, "contact-matrix/run", {"contact_set": "normal"})
    assert "comparaison" not in d["result"]["outputs"]


# ── Force d'infection ───────────────────────────────────────────────────────


def test_the_force_of_infection_is_beta_times_c_times_prevalence(
    client: TestClient, auth_headers: dict
):
    """Le calcul est vérifiable à la main : on le refait ici."""
    import numpy as np

    d = _resultat(
        client,
        auth_headers,
        "force-of-infection/run",
        {"contact_set": "normal", "beta": 0.1, "prevalence_per_age": 0.02},
    )
    sorties = d["result"]["outputs"]

    attendu = (
        0.1
        * np.asarray(
            _resultat(client, auth_headers, "contact-matrix/run", {"contact_set": "normal"})[
                "result"
            ]["outputs"]["matrix"]
        )
        @ np.full(16, 0.02)
    )
    assert np.allclose(sorties["lambda_par_age"], attendu)


def test_a_per_age_prevalence_is_accepted(client: TestClient, auth_headers: dict):
    d = _resultat(
        client,
        auth_headers,
        "force-of-infection/run",
        {"prevalence_per_age": [0.01] * 8 + [0.05] * 8},
    )
    assert len(d["result"]["outputs"]["lambda_par_age"]) == 16


def test_an_impossible_prevalence_is_refused(client: TestClient, auth_headers: dict):
    """Une prévalence est une fraction : au-delà de 1 elle n'a pas de sens."""
    reponse = client.post(
        "/api/v1/force-of-infection/run",
        json={"prevalence_per_age": 1.5},
        headers=auth_headers,
    )
    assert reponse.status_code == 422


def test_the_force_of_infection_warns_it_is_not_a_trajectory(
    client: TestClient, auth_headers: dict
):
    d = _resultat(client, auth_headers, "force-of-infection/run", {})
    assert any("photographie" in w for w in d["result"]["warnings"])


# ── Réseau des cinq contextes ───────────────────────────────────────────────


def test_the_network_mode_compares_eight_scenarios(client: TestClient, auth_headers: dict):
    d = _resultat(client, auth_headers, "network/simulate", COURT)
    scenarios = d["result"]["outputs"]["scenarios"]

    assert len(scenarios) == 8
    references = [s for s in scenarios if s["reference"]]
    assert len(references) == 1, "il faut exactement un scénario de référence"
    assert references[0]["reduction_pic_percent"] is None


def test_every_scenario_is_measured_against_the_reference(client: TestClient, auth_headers: dict):
    d = _resultat(client, auth_headers, "network/simulate", COURT)
    for s in d["result"]["outputs"]["scenarios"]:
        if not s["reference"]:
            assert s["reduction_pic_percent"] is not None
            assert s["reduction_incidence_percent"] is not None


def test_the_solver_is_not_left_to_the_user(client: TestClient, auth_headers: dict):
    """Les solveurs implicites ne convergent pas sur l'un des huit scénarios.

    Le laisser choisir reviendrait à proposer une option qui bloque : le champ
    n'existe donc pas, et la réponse dit lequel a été utilisé.
    """
    reponse = client.post(
        "/api/v1/network/simulate", json={**COURT, "solver": "BDF"}, headers=auth_headers
    )
    assert reponse.status_code == 202  # le champ est ignoré, pas accepté

    d = _resultat(client, auth_headers, "network/simulate", COURT)
    assert d["result"]["scenario"]["solver"] == "RK45"


def test_the_network_mode_states_its_occupancy_assumption(client: TestClient, auth_headers: dict):
    d = _resultat(client, auth_headers, "network/simulate", COURT)
    assert any("occupation" in w for w in d["result"]["warnings"])


# ── Matrices de contacts par dynamique de foule (Kanté et al. 2024) ────────


def test_the_crowd_figures_reproduce_the_article(client: TestClient, auth_headers: dict):
    """Les valeurs se lisent sur les figures de l'article : on les y compare."""
    o = _resultat(client, auth_headers, "crowd-contacts/run", {})["result"]["outputs"]

    # Figure 4 : personne ne travaille avant 15 ans, il n'y a donc rien qui baisse.
    travail = o["decroissance"]["work"]
    assert travail[:3] == [None, None, None]
    assert travail[4] == pytest.approx(98.5, abs=0.05)
    assert o["decroissance"]["public"][8] == pytest.approx(77.0, abs=0.05)
    # Échelles des figures 1, 2 et 3 (B) : l'ensemble est une moyenne des
    # lieux, pas la somme qu'utilisent les simulations SEIR.
    assert max(map(max, o["normale"]["ensemble"])) == pytest.approx(5.85, abs=0.01)
    assert max(map(max, o["distanciation"]["ensemble"])) == pytest.approx(0.68, abs=0.01)
    assert max(map(max, o["polymod"])) == pytest.approx(3.42, abs=0.01)


def test_the_crowd_run_reads_every_place(client: TestClient, auth_headers: dict):
    d = _resultat(client, auth_headers, "crowd-contacts/run", {"distancing_contact_set": "pd_122m"})
    lieux = [lieu["id"] for lieu in d["result"]["outputs"]["par_lieu"]]

    assert lieux == ["work", "school", "home", "shop", "public", "ensemble"]
    # Une distance uniforme n'est pas celle de l'article : il faut le dire.
    assert [r["id"] for r in d["result"]["warnings"]] == ["distance-exploratoire"]


# ── Dynamique virale intra-hôte (Lamghari & Jebrane 2026) ───────────────────


def test_the_viral_run_reproduces_the_authors_example(client: TestClient, auth_headers: dict):
    """Valeurs des figures d'exemple remises par l'auteur : Hill-type, périodique."""
    d = _resultat(client, auth_headers, "viral-dynamics/run", {})
    sorties = d["result"]["outputs"]
    m = sorties["metriques"]

    assert m["C_max"] == pytest.approx(1.10, abs=0.005)
    assert m["t_max"] == pytest.approx(4.26, abs=0.01)
    assert m["AUC"] == pytest.approx(98.2, abs=0.05)
    assert m["regime_label"] == "Non convergent"
    # Le tracé est allégé, pas les métriques : elles viennent des 10 001 pas.
    assert len(sorties["trajectoire"]["t"]) <= 2001
    assert d["horizon_days"] == 100
    assert d["peak_infectious"] is None


def test_the_viral_grid_places_the_scenario_among_sixteen(client: TestClient, auth_headers: dict):
    """Vérification consignée par l'auteur : Linéaire + Constante → Stable."""
    grille = _resultat(client, auth_headers, "viral-dynamics/run", {})["result"]["outputs"][
        "grille"
    ]
    assert [len(ligne) for ligne in grille["cellules"]] == [4, 4, 4, 4]
    assert grille["cellules"][0][0]["regime_label"] == "Stable"


def test_the_drawn_fit_is_the_authors_decay_rate():
    """La figure 2 trace un ajustement refait ici : sa pente doit être le λ de l'auteur."""
    from app.schemas import ViralDynamicsRequest
    from app.services.viral_adapter import _ajustement, _exposition, _f_immunite, _simuler

    req = ViralDynamicsRequest(reponse_immunitaire="Linéaire", profil_exposition="Constante")
    t, C, _, m = _simuler(req, _f_immunite(req, req.reponse_immunitaire), _exposition(req))

    assert m["regime"] == "stable"
    assert _ajustement(t, C, req.dt)["pente"] == pytest.approx(-m["lambda"])


@pytest.mark.parametrize(
    "corps",
    [
        {"tau": 0.005},  # plus court qu'un pas : le solveur lirait l'avenir
        {"T_sim": 1000, "dt": 0.001},  # un million de pas, seize fois
        {"t_e": []},
        {"reponse_immunitaire": "Exponentielle"},
    ],
)
def test_impossible_viral_parameters_are_refused(
    client: TestClient, auth_headers: dict, corps: dict
):
    reponse = client.post("/api/v1/viral-dynamics/run", json=corps, headers=auth_headers)
    assert reponse.status_code == 422


# ── Ce que ces options ne prétendent pas être ───────────────────────────────


@pytest.mark.parametrize(
    ("chemin", "corps"),
    [("contact-matrix/run", {}), ("force-of-infection/run", {}), ("crowd-contacts/run", {})],
)
def test_instant_computations_claim_no_trajectory(
    client: TestClient, auth_headers: dict, chemin: str, corps: dict
):
    """Ni pic, ni taux d'attaque, ni R effectif : il n'y a pas d'axe temporel."""
    d = _resultat(client, auth_headers, chemin, corps)

    assert "kpis" not in d["result"]
    assert "curves" not in d["result"]
    # Et la ligne d'historique ne porte pas de chiffres qu'on lirait comme un
    # résultat : une colonne vide vaut mieux qu'un zéro trompeur.
    assert d["peak_infectious"] is None
    assert d["horizon_days"] is None
    assert d["solver"] is None


@pytest.mark.parametrize(
    "chemin",
    [
        "contact-matrix/run",
        "force-of-infection/run",
        "network/simulate",
        "crowd-contacts/run",
        "viral-dynamics/run",
    ],
)
def test_every_option_requires_an_account(client: TestClient, chemin: str):
    assert client.post(f"/api/v1/{chemin}", json={}).status_code == 401


def test_every_option_lands_in_the_same_history(client: TestClient, compte_neuf: dict):
    """Une seule voie de dépôt, un seul historique."""
    executer_simulation(client, compte_neuf, "national", {"t_end": 4, "solver": "RK45"})
    for chemin, corps in (
        ("contact-matrix/run", {}),
        ("force-of-infection/run", {}),
        ("network/simulate", COURT),
        ("crowd-contacts/run", {}),
        ("viral-dynamics/run", {"T_sim": 20, "dt": 0.05}),
    ):
        _resultat(client, compte_neuf, chemin, corps)

    portees = {s["scope"] for s in client.get("/api/v1/simulations", headers=compte_neuf).json()}
    assert portees == {"national", "contacts", "lambda", "network", "foule", "viral"}


def test_the_network_run_summarises_itself_in_the_history(client: TestClient, auth_headers: dict):
    """Une comparaison de scénarios a bien un pic : celui de sa référence.

    Il ne passe pas par « kpis », qui signale une trajectoire et ferait
    basculer l'interface sur la mauvaise page.
    """
    d = _resultat(client, auth_headers, "network/simulate", COURT)

    assert "kpis" not in d["result"]
    assert d["peak_infectious"] is not None
    assert d["horizon_days"] == COURT["t_end"]
    assert d["solver"] == "RK45"

    reference = next(s for s in d["result"]["outputs"]["scenarios"] if s["reference"])
    assert d["peak_infectious"] == pytest.approx(reference["peak_infectious"])
