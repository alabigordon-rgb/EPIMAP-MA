"""L'historique est désormais côté serveur ; voici ce que cela doit garantir."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from tests.conftest import executer_simulation

COURT = {"t_end": 4, "output_step_days": 1, "solver": "RK45"}


@pytest.fixture
def compte_neuf(client: TestClient):
    """Un compte à l'historique vierge, propre à chaque test qui en demande un."""
    compteur = compte_neuf.compteur = getattr(compte_neuf, "compteur", 0) + 1
    response = client.post(
        "/api/v1/auth/signup",
        json={
            "name": f"Historique {compteur}",
            "email": f"historique{compteur}@epimap.test",
            "password": "un-mot-de-passe-solide",
        },
    )
    assert response.status_code == 201, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_listing_requires_an_account(client: TestClient):
    assert client.get("/api/v1/simulations").status_code == 401


def test_a_new_account_has_no_history(client: TestClient, compte_neuf: dict):
    response = client.get("/api/v1/simulations", headers=compte_neuf)
    assert response.status_code == 200
    assert response.json() == []


def test_a_run_is_stored_and_listed(client: TestClient, compte_neuf: dict):
    etat = executer_simulation(client, compte_neuf, "national", COURT)
    identifiant = etat["simulation_id"]

    liste = client.get("/api/v1/simulations", headers=compte_neuf).json()
    assert len(liste) == 1
    ligne = liste[0]
    assert ligne["id"] == identifiant
    assert ligne["scope"] == "national"

    detail = client.get(f"/api/v1/simulations/{identifiant}", headers=compte_neuf).json()
    assert ligne["peak_infectious"] == pytest.approx(detail["result"]["kpis"]["peak_infectious"])
    # La liste ne porte pas les payloads : c'est tout son intérêt.
    assert "result" not in ligne
    assert "request" not in ligne


def test_the_detail_returns_the_run_as_it_was_shown(client: TestClient, compte_neuf: dict):
    etat = executer_simulation(client, compte_neuf, "regional", COURT)

    detail = client.get(f"/api/v1/simulations/{etat['simulation_id']}", headers=compte_neuf).json()
    assert detail["scope"] == "regional"
    assert detail["request"]["t_end"] == COURT["t_end"]
    assert len(detail["result"]["regional"]["regions"]) == 12
    # Le résultat est en base, pas dans la file : la tâche ne renvoie que son
    # identifiant, sans quoi les 70 ko seraient stockés deux fois.
    assert detail["result"]["curves"]["I"]


def test_history_is_ordered_most_recent_first(client: TestClient, compte_neuf: dict):
    identifiants = [
        executer_simulation(client, compte_neuf, "national", {**COURT, "t_end": 4 + n})[
            "simulation_id"
        ]
        for n in range(3)
    ]
    liste = client.get("/api/v1/simulations", headers=compte_neuf).json()
    assert [l["id"] for l in liste] == list(reversed(identifiants))


def test_one_account_never_sees_another_s_runs(client: TestClient, compte_neuf: dict):
    """La séparation est la raison d'être d'un historique nominatif."""
    mienne = executer_simulation(client, compte_neuf, "national", COURT)

    autre = client.post(
        "/api/v1/auth/signup",
        json={
            "name": "Autre",
            "email": "autre-historique@epimap.test",
            "password": "mot-de-passe-long",
        },
    ).json()
    entetes_autre = {"Authorization": f"Bearer {autre['access_token']}"}

    assert client.get("/api/v1/simulations", headers=entetes_autre).json() == []
    # Introuvable, et non « interdit » : un 403 confirmerait que l'identifiant existe.
    lecture = client.get(f"/api/v1/simulations/{mienne['simulation_id']}", headers=entetes_autre)
    assert lecture.status_code == 404
    assert (
        client.delete(
            f"/api/v1/simulations/{mienne['simulation_id']}", headers=entetes_autre
        ).status_code
        == 404
    )
    # La simulation visée est toujours là, malgré la tentative.
    assert (
        client.get(
            f"/api/v1/simulations/{mienne['simulation_id']}", headers=compte_neuf
        ).status_code
        == 200
    )


def test_a_run_can_be_deleted_by_its_owner(client: TestClient, compte_neuf: dict):
    identifiant = executer_simulation(client, compte_neuf, "national", COURT)["simulation_id"]

    suppression = client.delete(f"/api/v1/simulations/{identifiant}", headers=compte_neuf)
    assert suppression.status_code == 204
    assert client.get(f"/api/v1/simulations/{identifiant}", headers=compte_neuf).status_code == 404
    assert client.get("/api/v1/simulations", headers=compte_neuf).json() == []


def test_a_refused_run_leaves_nothing_behind(client: TestClient, compte_neuf: dict):
    """Un calcul qui échoue n'a rien à conserver."""
    refuse = client.post(
        "/api/v1/national/simulate",
        json={**COURT, "initial_infectious_per_age": [1, 2, 3]},
        headers=compte_neuf,
    )
    assert refuse.status_code == 422
    assert client.get("/api/v1/simulations", headers=compte_neuf).json() == []


def test_the_limit_is_bounded(client: TestClient, compte_neuf: dict):
    assert client.get("/api/v1/simulations?limit=0", headers=compte_neuf).status_code == 422
    assert client.get("/api/v1/simulations?limit=1000", headers=compte_neuf).status_code == 422
