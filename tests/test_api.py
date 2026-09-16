from fastapi.testclient import TestClient


def test_health(client: TestClient):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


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
    response = client.post(
        "/api/v1/national/simulate",
        json={"t_end": 5, "output_step_days": 1, "contact_set": "normal", "context": "all"},
        headers=auth_headers,
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert len(body["curves"]["time_days"]) == 6
    assert body["scenario"]["contact_set"] == "normal"
    assert body["scenario"]["context"] == "all"
    assert body["scenario"]["solver"] == "BDF"
    assert body["quality"]["mass_balance_relative_error"] < 1e-3


def test_context_is_a_real_simulation_input(client: TestClient, auth_headers: dict):
    common = {"t_end": 8, "output_step_days": 1, "contact_set": "normal"}
    all_response = client.post(
        "/api/v1/national/simulate", json={**common, "context": "all"}, headers=auth_headers
    )
    school_response = client.post(
        "/api/v1/national/simulate", json={**common, "context": "school"}, headers=auth_headers
    )
    assert all_response.status_code == 200
    assert school_response.status_code == 200
    all_i = all_response.json()["curves"]["I"]
    school_i = school_response.json()["curves"]["I"]
    assert all_i != school_i
    remarques = school_response.json()["warnings"]
    assert any(r["id"] == "contexte-isole" and r["level"] == "alerte" for r in remarques)


def test_polymod_rejects_sfm_only_context(client: TestClient, auth_headers: dict):
    response = client.post(
        "/api/v1/national/simulate",
        json={"t_end": 2, "contact_set": "polymod", "context": "public"},
        headers=auth_headers,
    )
    assert response.status_code == 422


def test_solver_is_forwarded(client: TestClient, auth_headers: dict):
    response = client.post(
        "/api/v1/national/simulate",
        json={"t_end": 2, "solver": "RK45"},
        headers=auth_headers,
    )
    assert response.status_code == 200, response.text
    assert response.json()["scenario"]["solver"] == "RK45"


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
    reponse = client.post(
        "/api/v1/national/simulate",
        json={"t_end": 5, "solver": "RK45"},
        headers=auth_headers,
    )
    remarques = reponse.json()["warnings"]
    assert remarques, "ce scénario doit au moins signaler son taux d'attaque"
    for r in remarques:
        assert r.keys() == {"id", "level", "text"}
        assert r["level"] in {"alerte", "note"}
        assert r["id"] and r["text"]


def test_a_permanent_limit_is_a_note_not_an_alert(client: TestClient, auth_headers: dict):
    reponse = client.post(
        "/api/v1/regional/simulate",
        json={"t_end": 5, "solver": "RK45"},
        headers=auth_headers,
    )
    par_id = {r["id"]: r for r in reponse.json()["warnings"]}
    # Vraie à chaque exécution régionale : c'est une limite, pas une alerte.
    assert par_id["pyramide-nationale"]["level"] == "note"


def test_a_deliberate_choice_is_an_alert(client: TestClient, auth_headers: dict):
    reponse = client.post(
        "/api/v1/regional/simulate",
        json={"t_end": 5, "solver": "RK45", "mobility_rate": 0},
        headers=auth_headers,
    )
    par_id = {r["id"]: r for r in reponse.json()["warnings"]}
    # Dépend de ce scénario-ci, et change radicalement sa lecture.
    assert par_id["mobilite-nulle"]["level"] == "alerte"
