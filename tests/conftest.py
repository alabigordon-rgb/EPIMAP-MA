"""Test environment, set before ``app.main`` is imported anywhere.

pytest loads conftest first, which is what lets these variables reach
``app.auth.config`` -- it reads them at import time.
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
# The suite checks that protection is real, so it must not depend on whatever
# the developer has in their shell.
os.environ["EPIMAP_REQUIRE_AUTH"] = "1"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402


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
