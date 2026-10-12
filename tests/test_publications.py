"""Les publications de l'accueil : lues par tous, tenues à jour par l'administration."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, select

from app.db import SessionLocal
from app.publications.models import Publication

ARTICLE = {
    "title": "Un nouvel article",
    "authors": "Benali A.",
    "venue": "PLOS ONE",
    "year": 2026,
    "url": "https://doi.org/10.1371/exemple",
}


@pytest.fixture(autouse=True)
def publications_d_origine():
    """La base sert à toute la suite : seules les publications de départ y restent."""
    with SessionLocal() as session:
        avant = set(session.scalars(select(Publication.id)))
    yield
    with SessionLocal() as session:
        session.execute(delete(Publication).where(Publication.id.not_in(avant)))
        session.commit()


def test_the_homepage_publications_are_public_most_recent_first(client: TestClient):
    reponse = client.get("/api/v1/publications")
    assert reponse.status_code == 200
    titres = [p["title"] for p in reponse.json()]
    assert titres[:4] == [
        "Dynamique virale et réponse immunitaire retardée",
        "Matrices de contacts de la population marocaine",
        "Modélisation épidémique et distanciation physique",
        "Risque de contracter la COVID-19 selon le lieu d'activité",
    ]


def test_only_administrators_edit_the_publications(client: TestClient, auth_headers: dict):
    assert client.post("/api/v1/admin/publications", json=ARTICLE).status_code == 401
    assert (
        client.post("/api/v1/admin/publications", json=ARTICLE, headers=auth_headers).status_code
        == 403
    )
    assert client.delete("/api/v1/admin/publications/1", headers=auth_headers).status_code == 403


def test_an_administrator_adds_edits_and_removes_a_publication(
    client: TestClient, admin_headers: dict
):
    cree = client.post(
        "/api/v1/admin/publications",
        json={**ARTICLE, "title": "  Un nouvel article  "},
        headers=admin_headers,
    )
    assert cree.status_code == 201
    publication = cree.json()
    assert publication["title"] == "Un nouvel article"
    # De la même année que la plus récente, il passe après elle.
    assert [p["id"] for p in client.get("/api/v1/publications").json()][1] == publication["id"]

    modifiee = client.put(
        f"/api/v1/admin/publications/{publication['id']}",
        json={**ARTICLE, "year": 2025},
        headers=admin_headers,
    )
    assert modifiee.status_code == 200
    assert modifiee.json()["year"] == 2025

    supprimee = client.delete(
        f"/api/v1/admin/publications/{publication['id']}", headers=admin_headers
    )
    assert supprimee.status_code == 204
    assert publication["id"] not in [p["id"] for p in client.get("/api/v1/publications").json()]
    assert (
        client.delete(
            f"/api/v1/admin/publications/{publication['id']}", headers=admin_headers
        ).status_code
        == 404
    )


@pytest.mark.parametrize(
    "champ",
    [
        {"url": "javascript:alert(1)"},
        {"url": "doi.org/10.1371"},
        {"title": "   "},
        {"year": 3000},
        {"year": 1800},
    ],
)
def test_a_publication_must_be_complete_and_link_to_the_web(
    client: TestClient, admin_headers: dict, champ: dict
):
    reponse = client.post(
        "/api/v1/admin/publications", json={**ARTICLE, **champ}, headers=admin_headers
    )
    assert reponse.status_code == 422
