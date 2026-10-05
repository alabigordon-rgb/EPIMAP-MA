from fastapi.testclient import TestClient

from tests.conftest import resultat_simulation


def test_health(client: TestClient):
    response = client.get("/health")
    assert response.status_code == 200
    # La santé inclut la file : une API qui accepte des simulations sans
    # pouvoir les mettre en file ment à ses utilisateurs.
    assert response.json() == {"status": "ok", "queue": "ok", "workers": "ok", "database": "ok"}


def test_metadata_contract(client: TestClient):
    response = client.get("/api/v1/model/metadata")
    assert response.status_code == 200
    body = response.json()
    assert len(body["age_labels"]) == 16
    assert len(body["population_by_age"]) == 16
    assert body["capabilities"]["hospital_pressure"] is False
    assert body["capabilities"]["context_scenarios"] is True
    assert any(x["value"] == "normal" for x in body["contact_sets"])
    assert "BDF" in body["solvers"]


def test_contact_matrix(client: TestClient):
    response = client.get("/api/v1/contacts", params={"contact_set": "normal", "context": "school"})
    assert response.status_code == 200
    body = response.json()
    matrix = body["matrix"]
    assert len(matrix) == 16
    assert all(len(row) == 16 for row in matrix)
    assert body["context"] == "school"


def test_short_national_simulation_all_contexts(client: TestClient, auth_headers: dict):
    body = resultat_simulation(
        client,
        auth_headers,
        "national",
        {"t_end": 5, "output_step_days": 1, "contact_set": "normal", "context": "all"},
    )
    assert len(body["curves"]["time_days"]) == 6
    assert body["scenario"]["contact_set"] == "normal"
    assert body["scenario"]["context"] == "all"
    assert body["scenario"]["solver"] == "BDF"
    assert body["quality"]["mass_balance_relative_error"] < 1e-3


def test_context_is_a_real_simulation_input(client: TestClient, auth_headers: dict):
    common = {"t_end": 8, "output_step_days": 1, "contact_set": "normal"}
    tous = resultat_simulation(client, auth_headers, "national", {**common, "context": "all"})
    ecoles = resultat_simulation(client, auth_headers, "national", {**common, "context": "school"})

    assert tous["curves"]["I"] != ecoles["curves"]["I"]
    remarques = ecoles["warnings"]
    assert any(r["id"] == "contexte-isole" and r["level"] == "alerte" for r in remarques)


def test_polymod_rejects_sfm_only_context(client: TestClient, auth_headers: dict):
    """Un contexte indisponible est refusé au dépôt, pas au bout de la file.

    Faire attendre quelqu'un pour lui apprendre ensuite que sa combinaison
    n'existe pas serait une mauvaise façon de dire non.
    """
    response = client.post(
        "/api/v1/national/simulate",
        json={"t_end": 2, "contact_set": "polymod", "context": "public"},
        headers=auth_headers,
    )
    assert response.status_code in (202, 422)
    if response.status_code == 202:
        etat = client.get(f"/api/v1/jobs/{response.json()['job_id']}", headers=auth_headers).json()
        assert etat["status"] == "echouee"
        assert "public" in etat["error"]


def test_solver_is_forwarded(client: TestClient, auth_headers: dict):
    body = resultat_simulation(client, auth_headers, "national", {"t_end": 2, "solver": "RK45"})
    assert body["scenario"]["solver"] == "RK45"


def test_invalid_age_vector_rejected(client: TestClient, auth_headers: dict):
    response = client.post(
        "/api/v1/national/simulate",
        json={"t_end": 5, "initial_infectious_per_age": [1, 2, 3]},
        headers=auth_headers,
    )
    assert response.status_code == 422


def test_initial_state_cannot_exceed_age_population(client: TestClient, auth_headers: dict):
    response = client.post(
        "/api/v1/national/simulate",
        json={"t_end": 2, "initial_infectious_per_age": [1e12] + [0] * 15},
        headers=auth_headers,
    )
    assert response.status_code == 422
    assert "exceeds the population" in response.json()["detail"]


def test_notices_carry_an_identifier_and_a_level(client: TestClient, auth_headers: dict):
    """L'interface doit pouvoir les trier sans comparer des phrases.

    Une remarque qui apparaît à chaque exécution n'est pas une alerte mais une
    limite du modèle. Confondre les deux apprend à ne plus lire les alertes.
    """
    remarques = resultat_simulation(
        client, auth_headers, "national", {"t_end": 5, "solver": "RK45"}
    )["warnings"]
    assert remarques, "ce scénario doit au moins signaler son taux d'attaque"
    for r in remarques:
        assert r.keys() == {"id", "level", "text"}
        assert r["level"] in {"alerte", "note"}
        assert r["id"] and r["text"]


def test_a_permanent_limit_is_a_note_not_an_alert(client: TestClient, auth_headers: dict):
    resultat = resultat_simulation(client, auth_headers, "regional", {"t_end": 5, "solver": "RK45"})
    par_id = {r["id"]: r for r in resultat["warnings"]}
    # Vraie à chaque exécution régionale : c'est une limite, pas une alerte.
    assert par_id["pyramide-nationale"]["level"] == "note"


def test_a_deliberate_choice_is_an_alert(client: TestClient, auth_headers: dict):
    resultat = resultat_simulation(
        client, auth_headers, "regional", {"t_end": 5, "solver": "RK45", "mobility_rate": 0}
    )
    par_id = {r["id"]: r for r in resultat["warnings"]}
    # Dépend de ce scénario-ci, et change radicalement sa lecture.
    assert par_id["mobilite-nulle"]["level"] == "alerte"
