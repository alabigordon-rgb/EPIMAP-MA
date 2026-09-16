"""Qui sert quoi, à quelle adresse.

L'interface React occupe la racine ; la page Jinja d'origine a son adresse à
elle. Le repli de l'application sur index.html ne doit jamais déborder sur
l'API : un client qui reçoit 200 text/html au lieu d'un 404 JSON croit que
l'endpoint existe, et l'erreur ressort beaucoup plus loin.
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.main import FRONTEND_DIST


interface_construite = pytest.mark.skipif(
    not FRONTEND_DIST.is_dir(), reason="frontend/dist absent : lancer npm run build"
)


@interface_construite
def test_the_root_serves_the_react_interface(client: TestClient):
    response = client.get("/")
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/html")
    assert '<div id="root">' in response.text


@interface_construite
def test_a_deep_route_falls_back_to_the_interface(client: TestClient):
    """Le routeur React gère /resultats ; le serveur lui rend la main."""
    response = client.get("/resultats")
    assert response.status_code == 200
    assert '<div id="root">' in response.text


@interface_construite
def test_build_files_win_over_the_fallback(client: TestClient):
    """Sans quoi le motif de fond et le favicon reviennent en text/html."""
    motif = client.get("/zellige.png")
    assert motif.status_code == 200
    assert motif.headers["content-type"] == "image/png"


@interface_construite
@pytest.mark.parametrize(
    "chemin",
    ["/../../etc/passwd", "/%2e%2e/%2e%2e/etc/passwd", "/assets/../../../etc/passwd"],
)
def test_the_fallback_never_reads_outside_the_build(client: TestClient, chemin: str):
    """Une traversée retombe sur l'application, jamais sur le fichier visé.

    Le repli sur index.html est le comportement normal d'une application à
    routage client : toute adresse inconnue lui revient. Ce qui doit être
    garanti n'est donc pas un 404, mais qu'aucun fichier hors du build ne
    sorte jamais par cette porte.
    """
    response = client.get(chemin)
    assert response.status_code == 200
    assert '<div id="root">' in response.text
    assert "root:x:" not in response.text


@interface_construite
def test_an_unknown_api_path_is_a_404_not_a_page(client: TestClient):
    response = client.get("/api/v1/inexistant")
    assert response.status_code == 404
    assert "text/html" not in response.headers.get("content-type", "")


def test_the_jinja_page_keeps_its_own_address(client: TestClient):
    response = client.get("/jinja")
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/html")
    # Sa feuille de style est servie par le montage /static, distinct du build.
    assert "/static/css/app.css" in response.text


def test_the_reserved_paths_still_answer(client: TestClient):
    assert client.get("/health").json() == {"status": "ok"}
    assert client.get("/docs").status_code == 200
    assert client.get("/openapi.json").status_code == 200
    assert client.get("/static/js/national.js").status_code == 200
