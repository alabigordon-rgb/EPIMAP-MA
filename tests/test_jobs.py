"""La file de tâches : ce qu'elle promet, et ce qu'elle ne doit pas laisser passer.

La suite l'éprouve en mode synchrone — le dépôt exécute la tâche sur place —
sans thread en vol, donc de façon déterministe. Le code de production n'en sait
rien : il reçoit sa file par injection de dépendance.
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from tests.accounts import create_test_account
from tests.conftest import executer_simulation

COURT = {"t_end": 4, "output_step_days": 1, "solver": "RK45"}


# ── Le dépôt ────────────────────────────────────────────────────────────────


def test_a_deposit_answers_immediately_with_a_ticket(client: TestClient, auth_headers: dict):
    """202 et non 200 : la requête est acceptée, pas honorée."""
    reponse = client.post("/api/v1/national/simulate", json=COURT, headers=auth_headers)

    assert reponse.status_code == 202
    corps = reponse.json()
    assert corps["job_id"]
    # Le résultat n'est pas là : c'est tout l'intérêt.
    assert "curves" not in corps
    assert "kpis" not in corps


def test_a_deposit_requires_an_account(client: TestClient):
    assert client.post("/api/v1/national/simulate", json=COURT).status_code == 401
    assert client.post("/api/v1/regional/simulate", json=COURT).status_code == 401


def test_invalid_parameters_are_refused_before_the_queue(client: TestClient, auth_headers: dict):
    """Faire attendre quelqu'un pour lui dire ensuite non serait une mauvaise
    façon de dire non."""
    reponse = client.post(
        "/api/v1/national/simulate",
        json={**COURT, "initial_infectious_per_age": [1e12] + [0] * 15},
        headers=auth_headers,
    )
    assert reponse.status_code == 422
    assert "exceeds the population" in reponse.json()["detail"]


# ── Le suivi ────────────────────────────────────────────────────────────────


def test_a_finished_job_points_to_the_stored_simulation(client: TestClient, auth_headers: dict):
    etat = executer_simulation(client, auth_headers, "regional", COURT)

    assert etat["status"] == "terminee"
    assert etat["simulation_id"]
    # La tâche ne renvoie qu'un identifiant : le résultat, 70 ko, est en base.
    assert "result" not in etat


def test_an_unknown_job_is_not_found(client: TestClient, auth_headers: dict):
    reponse = client.get("/api/v1/jobs/inexistante", headers=auth_headers)
    assert reponse.status_code == 404


def test_following_a_job_requires_an_account(client: TestClient, auth_headers: dict):
    depot = client.post("/api/v1/national/simulate", json=COURT, headers=auth_headers)
    job_id = depot.json()["job_id"]
    assert client.get(f"/api/v1/jobs/{job_id}").status_code == 401


def test_one_account_cannot_follow_another_s_job(client: TestClient, auth_headers: dict):
    """Un identifiant de tâche est un UUID, donc difficile à deviner — mais
    « difficile à deviner » n'est pas un contrôle d'accès."""
    depot = client.post("/api/v1/national/simulate", json=COURT, headers=auth_headers)
    job_id = depot.json()["job_id"]

    autre = create_test_account(
        client,
        json={"name": "Autre", "email": "autre-tache@epimap.test", "password": "mot-de-passe-long"},
    ).json()
    entetes = {"Authorization": f"Bearer {autre['access_token']}"}

    # Introuvable, et non « interdit » : un 403 confirmerait que la tâche existe.
    assert client.get(f"/api/v1/jobs/{job_id}", headers=entetes).status_code == 404


# ── Les échecs ──────────────────────────────────────────────────────────────


def test_a_refusal_by_the_model_gives_its_reason(
    client: TestClient, auth_headers: dict, monkeypatch
):
    """Un refus attendu est un résultat, pas une panne.

    Le modèle n'accepte pas ce contexte pour ce jeu de matrices. L'utilisateur
    peut corriger : il faut donc lui dire quoi.
    """
    from app.jobs import tasks

    schema, _ = tasks.CALCULS["national"]

    def refusal(_request):
        raise ValueError("Paramètres refusés par le modèle.")

    monkeypatch.setitem(tasks.CALCULS, "national", (schema, refusal))
    depot = client.post(
        "/api/v1/national/simulate",
        json=COURT,
        headers=auth_headers,
    )
    assert depot.status_code == 202

    etat = client.get(f"/api/v1/jobs/{depot.json()['job_id']}", headers=auth_headers).json()
    assert etat["status"] == "echouee"
    assert "Paramètres refusés" in etat["error"]
    assert etat["simulation_id"] is None


def test_a_refused_run_is_not_stored(client: TestClient, auth_headers: dict):
    """Un calcul qui n'a pas abouti n'a rien à conserver."""
    avant = len(client.get("/api/v1/simulations", headers=auth_headers).json())

    client.post(
        "/api/v1/national/simulate",
        json={**COURT, "contact_set": "polymod", "context": "public"},
        headers=auth_headers,
    )

    apres = len(client.get("/api/v1/simulations", headers=auth_headers).json())
    assert apres == avant


def test_a_crash_does_not_leak_the_traceback(client: TestClient, auth_headers: dict, monkeypatch):
    """Une trace d'exécution n'aide pas l'utilisateur et en dit trop."""
    from app.jobs import tasks

    def explose(_request):
        raise RuntimeError("chemin interne /srv/app/services/model_adapter.py ligne 42")

    # Le registre capture les fonctions à l'import : c'est lui qu'il faut
    # détourner, pas l'attribut du module d'où elles viennent.
    schema, _ = tasks.CALCULS["national"]
    monkeypatch.setitem(tasks.CALCULS, "national", (schema, explose))

    depot = client.post("/api/v1/national/simulate", json=COURT, headers=auth_headers)
    etat = client.get(f"/api/v1/jobs/{depot.json()['job_id']}", headers=auth_headers).json()

    assert etat["status"] == "echouee"
    assert "/srv/" not in etat["error"]
    assert "ligne 42" not in etat["error"]


# ── Santé ───────────────────────────────────────────────────────────────────


def test_health_reports_the_database(client: TestClient):
    """Une API qui accepte des simulations sans pouvoir les enregistrer
    ment à ses utilisateurs."""
    corps = client.get("/health").json()
    assert corps["database"] == "ok"
    assert corps["status"] == "ok"


@pytest.mark.parametrize("portee", ["national", "regional"])
def test_both_scales_go_through_the_queue(client: TestClient, auth_headers: dict, portee: str):
    """Une seule voie, pour que l'interface n'ait pas deux cas à traiter."""
    reponse = client.post(f"/api/v1/{portee}/simulate", json=COURT, headers=auth_headers)
    assert reponse.status_code == 202
    assert reponse.json()["job_id"]
