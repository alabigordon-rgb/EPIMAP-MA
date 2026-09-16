"""Test environment, set before ``app.main`` is imported anywhere.

pytest loads conftest first, which is what lets these variables reach
``app.config`` -- it reads them at import time.
"""

from __future__ import annotations

import os
import tempfile
from pathlib import Path

_DB = Path(tempfile.gettempdir()) / "epimap-tests.db"
_DB.unlink(missing_ok=True)

os.environ["EPIMAP_DB_URL"] = f"sqlite:///{_DB}"
# 32 bytes minimum, as HMAC-SHA256 expects -- a short key makes PyJWT warn.
os.environ["EPIMAP_SECRET_KEY"] = "clef-de-test-non-secrete-mais-assez-longue"

import pytest
from fastapi.testclient import TestClient

from app.db import run_migrations
from app.main import app

# Le schéma est monté par les migrations et non par un create_all : la suite
# vérifie ainsi à chaque exécution que les migrations produisent bien la base
# sur laquelle l'application est écrite.
run_migrations()


@pytest.fixture(scope="session")
def client() -> TestClient:
    return TestClient(app)


@pytest.fixture(scope="session")
def auth_headers(client: TestClient) -> dict[str, str]:
    """An account created once, reused by every test needing to be signed in."""
    response = client.post(
        "/api/v1/auth/signup",
        json={
            "name": "Testeuse",
            "email": "suite@epimap.test",
            "password": "motdepasse-de-test",
        },
    )
    assert response.status_code == 201, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}
