"""L'administration ouvre et ferme les modèles ; le serveur fait respecter sa décision."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete

from app.db import SessionLocal
from app.modeles.models import ReglageModele


@pytest.fixture(autouse=True)
def modeles_rouverts():
    """La base sert à toute la suite : un modèle laissé fermé ferait échouer les autres."""
    yield
    with SessionLocal() as session:
        session.execute(delete(ReglageModele))
        session.commit()


def test_every_model_is_open_by_default_and_the_list_is_public(client: TestClient):
    reponse = client.get("/api/v1/models/availability")
    assert reponse.status_code == 200
    portees = ("national", "regional", "network", "contacts", "lambda", "foule", "viral")
    assert reponse.json() == dict.fromkeys(portees, True)


def test_only_administrators_open_or_close_a_model(client: TestClient, auth_headers: dict):
    assert client.put("/api/v1/admin/models/viral", json={"enabled": False}).status_code == 401
    assert (
        client.put(
            "/api/v1/admin/models/viral", json={"enabled": False}, headers=auth_headers
        ).status_code
        == 403
    )


def test_a_closed_model_refuses_new_runs_until_it_is_reopened(
    client: TestClient, auth_headers: dict, admin_headers: dict
):
    ferme = client.put(
        "/api/v1/admin/models/contacts", json={"enabled": False}, headers=admin_headers
    )
    assert ferme.status_code == 200
    assert ferme.json()["contacts"] is False
    assert client.get("/api/v1/models/availability").json()["contacts"] is False

    refus = client.post(
        "/api/v1/contact-matrix/run", json={"contact_set": "normal"}, headers=auth_headers
    )
    assert refus.status_code == 503
    assert "désactivé" in refus.json()["detail"]
    # Les autres modèles ne sont pas concernés.
    assert (
        client.post("/api/v1/force-of-infection/run", json={}, headers=auth_headers).status_code
        == 202
    )

    client.put("/api/v1/admin/models/contacts", json={"enabled": True}, headers=admin_headers)
    assert (
        client.post(
            "/api/v1/contact-matrix/run", json={"contact_set": "normal"}, headers=auth_headers
        ).status_code
        == 202
    )


def test_an_unknown_model_is_not_found(client: TestClient, admin_headers: dict):
    reponse = client.put(
        "/api/v1/admin/models/inconnu", json={"enabled": False}, headers=admin_headers
    )
    assert reponse.status_code == 404
