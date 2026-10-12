"""Réauthentification, unicité et révocation lors d'une modification du compte."""

import uuid

import jwt
import pytest

from app.auth.models import User
from app.auth.security import verify_password
from app.config import ALGORITHM, LOGIN_ATTEMPTS_PER_ACCOUNT, SECRET_KEY
from app.db import SessionLocal

PATH = "/api/v1/auth/me"
PASSWORD = "mot-de-passe-administrateur"


def payload(**changes):
    return {
        "name": "  Administratrice  ",
        "email": f"{uuid.uuid4()}@EPIMAP.TEST",
        "current_password": PASSWORD,
        **changes,
    }


def test_only_authenticated_admin_can_edit_own_account(client, auth_headers):
    assert client.patch(PATH, json=payload()).status_code == 401
    assert client.patch(PATH, headers=auth_headers, json=payload()).status_code == 403


def test_changes_preserve_identity_and_replace_sessions(client, admin_headers, auth_headers):
    before = client.get(PATH, headers=admin_headers).json()
    body = payload(new_password="nouveau-mot-de-passe-solide")
    response = client.patch(PATH, headers=admin_headers, json=body)
    assert response.status_code == 200, response.text
    data = response.json()
    assert data["account"] == {
        **before,
        "name": body["name"].strip(),
        "email": body["email"].lower(),
    }
    assert response.headers["Cache-Control"] == "no-store"
    assert PASSWORD not in response.text and body["new_password"] not in response.text
    assert "password_hash" not in response.text

    fresh = {"Authorization": f"Bearer {data['access_token']}"}
    assert client.get(PATH, headers=admin_headers).status_code == 401
    assert client.get("/api/v1/admin/access-requests", headers=admin_headers).status_code == 401
    assert client.get(PATH, headers=fresh).json() == data["account"]
    assert client.get("/api/v1/admin/access-requests", headers=fresh).status_code == 200
    # Une autre personne garde sa session, le même compte garde ses droits.
    assert client.get(PATH, headers=auth_headers).status_code == 200
    for email, password, status in [
        (before["email"], PASSWORD, 401),
        (body["email"], PASSWORD, 401),
        (body["email"], body["new_password"], 200),
    ]:
        login = client.post("/api/v1/auth/login", json={"email": email, "password": password})
        assert login.status_code == status
    with SessionLocal() as session:
        user = session.get(User, before["id"])
        assert verify_password(user.password_hash, body["new_password"])
        assert user.token_version == 1


def test_password_is_optional_and_legacy_token_is_revoked(client, admin_headers):
    account = client.get(PATH, headers=admin_headers).json()
    claims = jwt.decode(
        admin_headers["Authorization"].split()[1], SECRET_KEY, algorithms=[ALGORITHM]
    )
    del claims["ver"]
    legacy = {"Authorization": "Bearer " + jwt.encode(claims, SECRET_KEY, algorithm=ALGORITHM)}
    assert client.get(PATH, headers=legacy).status_code == 200
    response = client.patch(PATH, headers=legacy, json=payload(email=account["email"]))
    assert response.status_code == 200
    assert client.get(PATH, headers=legacy).status_code == 401
    assert (
        client.post(
            "/api/v1/auth/login", json={"email": account["email"], "password": PASSWORD}
        ).status_code
        == 200
    )


def test_wrong_current_password_changes_nothing_and_keeps_session(client, admin_headers):
    before = client.get(PATH, headers=admin_headers).json()
    response = client.patch(PATH, headers=admin_headers, json=payload(current_password="incorrect"))
    assert response.status_code == 403
    assert "actuel" in response.json()["detail"]
    assert client.get(PATH, headers=admin_headers).json() == before


def test_duplicate_email_rolls_back_all_changes(client, admin_headers, auth_headers):
    before = client.get(PATH, headers=admin_headers).json()
    occupied = client.get(PATH, headers=auth_headers).json()["email"]
    response = client.patch(
        PATH,
        headers=admin_headers,
        json=payload(email=occupied, new_password="ne-doit-pas-etre-enregistre"),
    )
    assert response.status_code == 409
    assert client.get(PATH, headers=admin_headers).json() == before
    with SessionLocal() as session:
        user = session.get(User, before["id"])
        assert user.token_version == 0 and verify_password(user.password_hash, PASSWORD)


@pytest.mark.parametrize(
    "changes",
    [
        {"name": "   "},
        {"name": "Faux\nNom"},
        {"email": "invalide"},
        {"new_password": "court"},
        {"new_password": ""},
        {"current_password": ""},
        {"role": "user"},
        {"id": 123},
        {"token_version": 0},
    ],
)
def test_invalid_changes_cannot_modify_account(client, admin_headers, changes):
    before = client.get(PATH, headers=admin_headers).json()
    assert client.patch(PATH, headers=admin_headers, json=payload(**changes)).status_code == 422
    assert client.get(PATH, headers=admin_headers).json() == before


def test_password_guesses_are_limited_without_logging_out(client, admin_headers):
    for _ in range(LOGIN_ATTEMPTS_PER_ACCOUNT):
        assert (
            client.patch(
                PATH, headers=admin_headers, json=payload(current_password="faux")
            ).status_code
            == 403
        )
    response = client.patch(PATH, headers=admin_headers, json=payload())
    assert response.status_code == 429 and "Retry-After" in response.headers
    assert client.get(PATH, headers=admin_headers).status_code == 200
