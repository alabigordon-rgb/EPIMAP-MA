"""Révocation des accès, suppression et conservation des comptes existants."""

import uuid

import pytest
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError

from app.auth.models import AccessRequest, User
from app.db import SessionLocal
from app.jobs import tasks
from app.simulations.models import Simulation
from tests.accounts import create_test_account
from tests.conftest import executer_simulation
from tests.test_access_requests import request


def approved_account(client, admin_headers):
    _, rid = request(client)
    created = client.post(f"/api/v1/admin/access-requests/{rid}/account", headers=admin_headers)
    assert created.status_code == 201
    credentials = created.json()
    login = client.post("/api/v1/auth/login", json=credentials)
    assert login.status_code == 200
    return rid, credentials, {"Authorization": "Bearer " + login.json()["access_token"]}


def test_account_management_requires_admin(client, auth_headers):
    for headers, status in [({}, 401), (auth_headers, 403)]:
        for method, path, body in [
            ("GET", "/users", None),
            ("PATCH", "/users/1/status", {"is_active": False}),
            ("DELETE", "/users/1", None),
            ("DELETE", "/access-requests/1", None),
        ]:
            response = client.request(method, "/api/v1/admin" + path, json=body, headers=headers)
            assert response.status_code == status


def test_administrators_cannot_be_disabled_or_deleted(client, admin_headers):
    uid = client.get("/api/v1/auth/me", headers=admin_headers).json()["id"]
    assert (
        client.patch(
            f"/api/v1/admin/users/{uid}/status", json={"is_active": False}, headers=admin_headers
        ).status_code
        == 403
    )
    assert client.delete(f"/api/v1/admin/users/{uid}", headers=admin_headers).status_code == 403
    assert client.get("/api/v1/auth/me", headers=admin_headers).status_code == 200


@pytest.mark.parametrize(
    "payload", [{"is_active": "false"}, {"is_active": 0}, {"is_active": False, "role": "admin"}, {}]
)
def test_status_payload_is_strict(client, admin_headers, payload):
    assert (
        client.patch(
            "/api/v1/admin/users/1/status", json=payload, headers=admin_headers
        ).status_code
        == 422
    )


def test_rejecting_pending_request_deletes_it_and_allows_a_new_request(client, admin_headers):
    body, rid = request(client)
    assert (
        client.delete(f"/api/v1/admin/access-requests/{rid}", headers=admin_headers).status_code
        == 204
    )
    with SessionLocal() as session:
        assert session.get(AccessRequest, rid) is None
        assert session.scalar(select(User).where(User.email == body["email"].lower())) is None
    assert (
        client.post(
            f"/api/v1/admin/access-requests/{rid}/account", headers=admin_headers
        ).status_code
        == 404
    )
    assert client.post("/api/v1/auth/access-requests", json=body).status_code == 202
    with SessionLocal() as session:
        renewed = session.scalar(
            select(AccessRequest).where(AccessRequest.email == body["email"].lower())
        )
        assert renewed.id > rid  # Un ancien écran ne doit pas supprimer la nouvelle demande.
    assert (
        client.delete(f"/api/v1/admin/access-requests/{rid}", headers=admin_headers).status_code
        == 404
    )


def test_approved_request_cannot_be_rejected(client, admin_headers):
    rid, credentials, headers = approved_account(client, admin_headers)
    assert (
        client.delete(f"/api/v1/admin/access-requests/{rid}", headers=admin_headers).status_code
        == 409
    )
    with SessionLocal() as session:
        assert session.get(AccessRequest, rid).user_id == credentials["user_id"]
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 200


def test_deactivation_revokes_sessions_and_reactivation_preserves_password_and_history(
    client, admin_headers
):
    rid, credentials, headers = approved_account(client, admin_headers)
    uid = credentials["user_id"]
    run = executer_simulation(client, headers, "national", {"t_end": 4, "solver": "RK45"})
    assert run["status"] == "terminee"
    detail_url = f"/api/v1/simulations/{run['simulation_id']}"
    history = client.get(detail_url, headers=headers).json()
    url = f"/api/v1/admin/users/{uid}/status"
    for _ in range(2):
        disabled = client.patch(url, json={"is_active": False}, headers=admin_headers)
        assert disabled.status_code == 200 and disabled.json()["is_active"] is False
    with SessionLocal() as session:
        assert session.get(User, uid).token_version == 1  # Idempotent.
        assert session.get(Simulation, run["simulation_id"]) is not None
    for path in ["/api/v1/auth/me", detail_url, f"/api/v1/jobs/{run['job_id']}"]:
        assert client.get(path, headers=headers).status_code == 401
    assert (
        client.post("/api/v1/national/simulate", json={"t_end": 4}, headers=headers).status_code
        == 401
    )
    assert client.post("/api/v1/auth/login", json=credentials).status_code == 403
    assert (
        client.post("/api/v1/auth/login", json={**credentials, "password": "incorrect"}).status_code
        == 401
    )
    assert (
        client.post(
            f"/api/v1/admin/access-requests/{rid}/password", headers=admin_headers
        ).status_code
        == 409
    )
    listed = client.get("/api/v1/admin/access-requests", headers=admin_headers).json()["items"]
    assert next(r for r in listed if r["id"] == rid)["account_active"] is False
    assert client.patch(url, json={"is_active": True}, headers=admin_headers).status_code == 200
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 401
    relogin = client.post("/api/v1/auth/login", json=credentials)
    assert relogin.status_code == 200
    renewed = {"Authorization": "Bearer " + relogin.json()["access_token"]}
    assert client.get(detail_url, headers=renewed).json() == history


def test_delete_removes_history_and_request_without_reusing_user_id(
    client, admin_headers, auth_headers
):
    rid, credentials, headers = approved_account(client, admin_headers)
    uid = credentials["user_id"]
    run = executer_simulation(client, headers, "national", {"t_end": 4, "solver": "RK45"})
    assert run["status"] == "terminee"
    assert client.delete(f"/api/v1/admin/users/{uid}", headers=admin_headers).status_code == 204
    with SessionLocal() as session:
        assert session.get(User, uid) is None
        assert session.get(AccessRequest, rid) is None
        assert session.get(Simulation, run["simulation_id"]) is None
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 401
    assert client.post("/api/v1/auth/login", json=credentials).status_code == 401
    assert client.get("/api/v1/auth/me", headers=auth_headers).status_code == 200
    # Recréer la même adresse n'accorde pas l'accès aux anciens jetons.
    recreated = create_test_account(
        client,
        json={"name": "Nouveau", "email": credentials["email"], "password": "un-mot-de-passe-neuf"},
    )
    assert recreated.status_code == 200
    assert recreated.json()["account"]["id"] > uid
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 401


def test_list_includes_legacy_and_disabled_users_without_credentials(client, admin_headers):
    with SessionLocal() as session:
        rows = [
            User(
                name=f"Utilisateur {i}",
                email=f"{uuid.uuid4()}@epimap.test",
                password_hash="empreinte-a-ne-pas-exposer",
                is_active=i % 2 == 0,
            )
            for i in range(53)
        ]
        session.add_all(rows)
        session.commit()
        ids = {u.id for u in rows}
    found = set()
    offset = 0
    while offset is not None:
        response = client.get(f"/api/v1/admin/users?offset={offset}", headers=admin_headers)
        assert response.status_code == 200
        assert response.headers["cache-control"] == "no-store"
        assert "password" not in response.text and "empreinte-a-ne-pas-exposer" not in response.text
        body = response.json()
        assert len(body["items"]) <= 50
        for item in body["items"]:
            assert item["id"] not in found
            with SessionLocal() as session:
                assert session.get(User, item["id"]).role == "user"
            found.add(item["id"])
        offset = body["next_offset"]
    assert ids <= found


def test_missing_accounts_and_requests(client, admin_headers):
    assert client.delete("/api/v1/admin/users/9999999", headers=admin_headers).status_code == 404
    assert (
        client.patch(
            "/api/v1/admin/users/9999999/status", json={"is_active": False}, headers=admin_headers
        ).status_code
        == 404
    )
    assert (
        client.delete("/api/v1/admin/access-requests/9999999", headers=admin_headers).status_code
        == 404
    )


@pytest.mark.parametrize("action", ["disable", "delete"])
@pytest.mark.parametrize("during_calculation", [False, True])
def test_revoked_users_cannot_persist_queued_calculations(
    client, admin_headers, monkeypatch, action, during_calculation
):
    _, credentials, _ = approved_account(client, admin_headers)
    uid = credentials["user_id"]

    def revoke():
        if action == "delete":
            response = client.delete(f"/api/v1/admin/users/{uid}", headers=admin_headers)
            assert response.status_code == 204
        else:
            response = client.patch(
                f"/api/v1/admin/users/{uid}/status",
                json={"is_active": False},
                headers=admin_headers,
            )
            assert response.status_code == 200

    calls = []

    def calculate(_):
        calls.append(True)
        revoke()
        return {"ok": True, "scenario": {"contact_set_label": "Test", "context_label": "Test"}}

    schema, _ = tasks.CALCULS["viral"]
    monkeypatch.setitem(tasks.CALCULS, "viral", (schema, calculate))
    if not during_calculation:
        revoke()
    result = tasks.executer_dynamique_virale({}, uid)
    assert result["ok"] is False
    assert bool(calls) is during_calculation
    with SessionLocal() as session:
        assert session.scalar(select(Simulation).where(Simulation.user_id == uid)) is None


def test_sqlite_foreign_keys_prevent_orphaned_results():
    with SessionLocal() as session:
        assert session.scalar(text("PRAGMA foreign_keys")) == 1
        with pytest.raises(IntegrityError):
            session.execute(
                text(
                    "INSERT INTO simulations (user_id, created_at, scope, "
                    "contact_set_label, context_label, request, result) "
                    "VALUES (99999999, CURRENT_TIMESTAMP, 'viral', '', '', '{}', '{}')"
                )
            )
        session.rollback()
