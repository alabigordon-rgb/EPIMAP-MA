"""What the account layer must guarantee, stated as tests.

Each one pins a property a reviewer would otherwise have to take on trust:
the password is never stored in clear, the protection is real, a forged token
is refused, and the endpoint says nothing about who is registered.
"""

from __future__ import annotations

import jwt
import pytest
from fastapi.testclient import TestClient

from app.auth.models import User
from app.config import ALGORITHM, SECRET_KEY
from app.db import SessionLocal

NEW_ACCOUNT = {
    "name": "Amina Benali",
    "email": "Amina.Benali@Epimap.test",
    "password": "un-mot-de-passe-solide",
}


@pytest.fixture(scope="module")
def compte(client: TestClient) -> dict:
    response = client.post("/api/v1/auth/signup", json=NEW_ACCOUNT)
    assert response.status_code == 201, response.text
    return response.json()


def test_signup_returns_a_token_and_the_account(compte: dict):
    assert compte["token_type"] == "bearer"
    assert compte["expires_in"] > 0
    # The address is normalised, so "Amina.Benali@..." and "amina.benali@..."
    # are the same account rather than two.
    assert compte["account"]["email"] == "amina.benali@epimap.test"
    assert compte["account"]["name"] == "Amina Benali"


def test_password_is_never_stored_in_clear(compte: dict):
    with SessionLocal() as session:
        user = session.get(User, compte["account"]["id"])
        assert user is not None
        assert NEW_ACCOUNT["password"] not in user.password_hash
        assert user.password_hash.startswith("$argon2id$")


def test_the_response_never_carries_the_password(compte: dict):
    assert "password" not in compte["account"]
    assert NEW_ACCOUNT["password"] not in str(compte)


def test_duplicate_email_is_refused(client: TestClient, compte: dict):
    response = client.post("/api/v1/auth/signup", json={**NEW_ACCOUNT, "name": "Quelqu'un"})
    assert response.status_code == 409


def test_short_password_is_refused(client: TestClient):
    response = client.post(
        "/api/v1/auth/signup",
        json={"name": "Court", "email": "court@epimap.test", "password": "court"},
    )
    assert response.status_code == 422


def test_malformed_email_is_refused(client: TestClient):
    response = client.post(
        "/api/v1/auth/signup",
        json={"name": "Faux", "email": "pas-une-adresse", "password": "un-mot-de-passe"},
    )
    assert response.status_code == 422


def test_login_accepts_the_right_password(client: TestClient, compte: dict):
    response = client.post(
        "/api/v1/auth/login",
        json={"email": NEW_ACCOUNT["email"], "password": NEW_ACCOUNT["password"]},
    )
    assert response.status_code == 200, response.text
    assert response.json()["account"]["id"] == compte["account"]["id"]


def test_login_refuses_the_wrong_password(client: TestClient, compte: dict):
    response = client.post(
        "/api/v1/auth/login",
        json={"email": NEW_ACCOUNT["email"], "password": "pas-le-bon-mot-de-passe"},
    )
    assert response.status_code == 401


def test_unknown_and_wrong_password_are_indistinguishable(client: TestClient, compte: dict):
    """Otherwise the endpoint tells an attacker which addresses are registered."""
    inconnu = client.post(
        "/api/v1/auth/login",
        json={"email": "personne@epimap.test", "password": "quelconque"},
    )
    faux = client.post(
        "/api/v1/auth/login",
        json={"email": NEW_ACCOUNT["email"], "password": "quelconque"},
    )
    assert inconnu.status_code == faux.status_code == 401
    assert inconnu.json()["detail"] == faux.json()["detail"]


def test_me_identifies_the_holder(client: TestClient, compte: dict):
    response = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {compte['access_token']}"},
    )
    assert response.status_code == 200
    assert response.json()["email"] == "amina.benali@epimap.test"


def test_me_refuses_a_missing_token(client: TestClient):
    assert client.get("/api/v1/auth/me").status_code == 401


def test_me_refuses_a_token_signed_with_another_key(client: TestClient, compte: dict):
    contrefacon = jwt.encode(
        {"sub": str(compte["account"]["id"])}, "autre-clef", algorithm=ALGORITHM
    )
    response = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {contrefacon}"})
    assert response.status_code == 401


def test_me_refuses_an_expired_token(client: TestClient, compte: dict):
    perime = jwt.encode(
        {"sub": str(compte["account"]["id"]), "exp": 1_000_000_000},
        SECRET_KEY,
        algorithm=ALGORITHM,
    )
    response = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {perime}"})
    assert response.status_code == 401


def test_simulation_is_refused_without_a_token(client: TestClient):
    response = client.post("/api/v1/national/simulate", json={"t_end": 2})
    assert response.status_code == 401
    assert response.headers["WWW-Authenticate"] == "Bearer"


def test_simulation_is_allowed_with_a_token(client: TestClient, compte: dict):
    response = client.post(
        "/api/v1/national/simulate",
        json={"t_end": 2},
        headers={"Authorization": f"Bearer {compte['access_token']}"},
    )
    # 202 : la requête est acceptée et mise en file, pas honorée sur place.
    assert response.status_code == 202, response.text


def test_reference_endpoints_stay_public(client: TestClient):
    """The public landing page reads them: protecting them would break it."""
    assert client.get("/api/v1/model/metadata").status_code == 200
    assert client.get("/api/v1/contacts").status_code == 200
