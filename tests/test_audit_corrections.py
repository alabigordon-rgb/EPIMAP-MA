from base64 import urlsafe_b64encode
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import fakeredis
import numpy as np
import pytest
from fastapi import HTTPException
from pydantic import ValidationError
from rq import Queue
from sqlalchemy import inspect

from app.auth.models import User
from app.db import SessionLocal
from app.jobs import admission
from app.jobs.queue import get_queue, get_redis, workers_available
from app.main import app
from app.schemas import ForceOfInfectionRequest, NationalSimulationRequest, NetworkSimulationRequest
from app.services.indicators import incidence_last_days
from app.simulations import service
from tests.conftest import executer_simulation


@pytest.mark.parametrize("step", [1, 2, 10, 30])
def test_seven_day_incidence_integrates_the_whole_window(step):
    t = np.append(np.arange(0, 20, step, dtype=float), 20.0)
    assert incidence_last_days(t, np.ones(len(t)), 1.0, 7.0) == pytest.approx(7.0)
    assert incidence_last_days(t, 2 * t, 1.0, 7.0) == pytest.approx(20**2 - 13**2)


def test_incidence_for_a_run_shorter_than_seven_days():
    assert incidence_last_days(np.array([0.0, 3.0]), np.ones(2), 1.0, 7.0) == 3.0


@pytest.mark.parametrize("schema", [NationalSimulationRequest, NetworkSimulationRequest])
def test_an_excessive_output_budget_is_refused(schema):
    with pytest.raises(ValidationError, match="points de sortie"):
        schema(t_end=3650, output_step_days=1e-9)


@pytest.mark.parametrize(
    "field,value",
    [("gammaE", "Infinity"), ("gammaI", "NaN"), ("initial_infectious_per_age", ["NaN"] * 16)],
)
def test_nonfinite_values_never_reach_the_solver(field, value):
    with pytest.raises(ValidationError):
        NationalSimulationRequest(**{field: value})


def test_nonfinite_prevalence_is_refused():
    with pytest.raises(ValidationError):
        ForceOfInfectionRequest(prevalence_per_age="NaN")


def test_invalid_contacts_are_refused_before_enqueue(client, auth_headers):
    response = client.post(
        "/api/v1/national/simulate",
        headers=auth_headers,
        json={"contact_set": "polymod", "context": "public"},
    )
    assert response.status_code == 422


def test_job_retention_is_set_on_the_job(client, auth_headers):
    from app.config import QUEUE_TTL_SECONDS, RESULT_TTL_SECONDS

    response = client.post("/api/v1/national/simulate", headers=auth_headers, json={"t_end": 2})
    queue = app.dependency_overrides[get_queue]()
    job = queue.fetch_job(response.json()["job_id"])
    assert job.result_ttl == RESULT_TTL_SECONDS
    assert job.ttl == QUEUE_TTL_SECONDS


def test_account_admission_is_atomic_under_concurrency(monkeypatch):
    monkeypatch.setattr(admission, "MAX_ACCOUNT_JOBS", 2)
    queue = Queue("atomic", connection=fakeredis.FakeStrictRedis())

    def attempt(n):
        try:
            admission.reserve(queue, 100, f"job-{n}")
            return 202
        except HTTPException as exc:
            return exc.status_code

    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(attempt, range(8)))
    assert results.count(202) == 2
    assert results.count(429) == 6


def test_global_and_hourly_admission_limits(monkeypatch):
    queue = Queue("limits", connection=fakeredis.FakeStrictRedis())
    monkeypatch.setattr(admission, "MAX_ACTIVE_JOBS", 1)
    admission.reserve(queue, 100, "first")
    with pytest.raises(HTTPException) as exc:
        admission.reserve(queue, 101, "second")
    assert exc.value.status_code == 503
    queue.connection.flushdb()
    monkeypatch.setattr(admission, "SUBMISSIONS_PER_HOUR", 1)
    member, _ = admission.reserve(queue, 100, "third")
    queue.connection.zrem(admission.ACTIVE_KEY, member)
    with pytest.raises(HTTPException) as exc:
        admission.reserve(queue, 100, "fourth")
    assert exc.value.status_code == 429
    assert int(exc.value.headers["Retry-After"]) > 0


def test_health_and_deposit_refuse_a_queue_without_workers(client, auth_headers):
    redis = fakeredis.FakeStrictRedis()
    queue = Queue("no-worker", connection=redis)
    old_queue = app.dependency_overrides[get_queue]
    old_redis = app.dependency_overrides[get_redis]
    try:
        app.dependency_overrides[get_queue] = lambda: queue
        app.dependency_overrides[get_redis] = lambda: redis
        response = client.get("/health")
        assert response.status_code == 503
        assert response.json()["workers"] == "unavailable"
        assert client.get("/live").status_code == 200
        assert (
            client.post("/api/v1/national/simulate", json={}, headers=auth_headers).status_code
            == 503
        )
    finally:
        app.dependency_overrides[get_queue] = old_queue
        app.dependency_overrides[get_redis] = old_redis


def test_expired_heartbeat_is_not_a_ready_worker(monkeypatch):
    from app.jobs import queue as queues

    queue = Queue("heartbeats", connection=fakeredis.FakeStrictRedis())
    worker = SimpleNamespace(last_heartbeat=datetime.now(UTC) - timedelta(hours=1), worker_ttl=420)
    monkeypatch.setattr(queues.Worker, "all", lambda **_: [worker])
    assert not workers_available(queue)
    worker.last_heartbeat = datetime.now(UTC)
    assert workers_available(queue)


def test_history_pagination_and_snapshot(client, compte_neuf):
    ids = [
        executer_simulation(client, compte_neuf, "national", {"t_end": 2})["simulation_id"]
        for _ in range(3)
    ]
    first = client.get("/api/v1/simulations/page?limit=2", headers=compte_neuf).json()
    assert [s["id"] for s in first["items"]] == ids[::-1][:2]
    second = client.get(
        "/api/v1/simulations/page",
        params={"limit": 2, "cursor": first["next_cursor"]},
        headers=compte_neuf,
    ).json()
    assert [s["id"] for s in second["items"]] == [ids[0]]
    assert second["next_cursor"] is None
    assert (
        client.get("/api/v1/simulations/page?cursor=invalid!", headers=compte_neuf).status_code
        == 422
    )
    oversized_cursor = urlsafe_b64encode(b"2026-10-05T00:00:00|999999999999999999999").decode()
    assert (
        client.get(
            "/api/v1/simulations/page", params={"cursor": oversized_cursor}, headers=compte_neuf
        ).status_code
        == 422
    )
    result = client.get(f"/api/v1/simulations/{ids[0]}", headers=compte_neuf).json()["result"]
    assert len(result["contact_matrix"]["matrix"]) == 16
    assert len(result["provenance"]["data_sha256"]) == 64
    user_id = client.get("/api/v1/auth/me", headers=compte_neuf).json()["id"]
    with SessionLocal() as session:
        user = session.get(User, user_id)
        summary = service.list_for(session, user)[0]
        assert {"request", "result"} <= inspect(summary).unloaded
