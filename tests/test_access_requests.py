import uuid

import pytest
from sqlalchemy import select

from app.auth.models import AccessRequest, User
from app.auth.security import verify_password
from app.db import SessionLocal
from tests.accounts import create_test_account


@pytest.fixture
def admin_headers(client):
    r = create_test_account(
        client,
        json={
            "name": "Admin",
            "email": f"{uuid.uuid4()}@epimap.test",
            "password": "mot-de-passe-administrateur",
            "role": "admin",
        },
    )
    assert r.status_code == 200
    assert r.json()["account"]["role"] == "admin"
    return {"Authorization": "Bearer " + r.json()["access_token"]}


def request(client):
    body = {
        "first_name": " Aïcha ",
        "last_name": " Benali ",
        "email": f"{uuid.uuid4()}@EPIMAP.TEST",
    }
    r = client.post("/api/v1/auth/access-requests", json=body)
    assert r.status_code == 202
    with SessionLocal() as s:
        row = s.scalar(select(AccessRequest).where(AccessRequest.email == body["email"].lower()))
        return body, row.id


def test_request_does_not_create_an_account_and_is_idempotent(client):
    body, rid = request(client)
    r = client.post(
        "/api/v1/auth/access-requests", json={**body, "first_name": "Attaquant", "role": "admin"}
    )
    assert r.status_code == 202
    with SessionLocal() as s:
        rows = s.scalars(
            select(AccessRequest).where(AccessRequest.email == body["email"].lower())
        ).all()
        assert len(rows) == 1
        assert rows[0].id == rid and rows[0].first_name == "Aïcha"
        assert s.scalar(select(User).where(User.email == body["email"].lower())) is None


@pytest.mark.parametrize(
    "data",
    [
        {"first_name": "", "last_name": "Nom", "email": "a@b.test"},
        {"first_name": "   ", "last_name": "Nom", "email": "a@b.test"},
        {"first_name": "A\r\nBcc: x", "last_name": "Nom", "email": "a@b.test"},
        {"first_name": "A", "last_name": "Nom", "email": "a@b.test\r\nBcc:x@y.test"},
    ],
)
def test_invalid_requests_are_refused(client, data):
    assert client.post("/api/v1/auth/access-requests", json=data).status_code == 422


def test_admin_endpoints_are_protected_on_the_server(client, auth_headers):
    for headers, code in [({}, 401), (auth_headers, 403)]:
        assert client.get("/api/v1/admin/access-requests", headers=headers).status_code == code
        for action in ["account", "password"]:
            assert (
                client.post(
                    f"/api/v1/admin/access-requests/1/{action}", headers=headers
                ).status_code
                == code
            )


def test_admin_creates_account_and_credentials_only_once(client, admin_headers):
    _, rid = request(client)
    listed = client.get("/api/v1/admin/access-requests", headers=admin_headers)
    assert listed.status_code == 200
    assert any(r["id"] == rid and r["user_id"] is None for r in listed.json()["items"])
    created = client.post(f"/api/v1/admin/access-requests/{rid}/account", headers=admin_headers)
    assert created.status_code == 201
    assert created.headers["Cache-Control"] == "no-store"
    credentials = created.json()
    assert len(credentials["password"]) >= 20
    with SessionLocal() as s:
        user = s.get(User, credentials["user_id"])
        assert user.role == "user" and user.name == "Aïcha Benali"
        assert verify_password(user.password_hash, credentials["password"])
        assert user.password_hash != credentials["password"]
    login = client.post("/api/v1/auth/login", json=credentials)
    assert login.status_code == 200
    assert login.json()["account"]["role"] == "user"
    duplicate = client.post(f"/api/v1/admin/access-requests/{rid}/account", headers=admin_headers)
    assert duplicate.status_code == 409
    listing = client.get("/api/v1/admin/access-requests", headers=admin_headers)
    assert credentials["password"] not in listing.text
    assert "password_hash" not in listing.text
    reset = client.post(f"/api/v1/admin/access-requests/{rid}/password", headers=admin_headers)
    assert reset.status_code == 200 and reset.json()["password"] != credentials["password"]
    assert client.post("/api/v1/auth/login", json=credentials).status_code == 401
    assert client.post("/api/v1/auth/login", json=reset.json()).status_code == 200


def test_existing_email_gets_same_public_response(client, auth_headers):
    me = client.get("/api/v1/auth/me", headers=auth_headers).json()
    r = client.post(
        "/api/v1/auth/access-requests",
        json={"first_name": "A", "last_name": "B", "email": me["email"]},
    )
    assert r.status_code == 202
    with SessionLocal() as s:
        assert s.scalar(select(AccessRequest).where(AccessRequest.email == me["email"])) is None


def test_revoked_admin_role_is_checked_against_database(client, admin_headers):
    uid = client.get("/api/v1/auth/me", headers=admin_headers).json()["id"]
    with SessionLocal() as s:
        s.get(User, uid).role = "user"
        s.commit()
    assert client.get("/api/v1/admin/access-requests", headers=admin_headers).status_code == 403


def test_missing_request_and_reset_before_creation(client, admin_headers):
    assert (
        client.post(
            "/api/v1/admin/access-requests/999999/account", headers=admin_headers
        ).status_code
        == 404
    )
    _, rid = request(client)
    assert (
        client.post(
            f"/api/v1/admin/access-requests/{rid}/password", headers=admin_headers
        ).status_code
        == 409
    )
