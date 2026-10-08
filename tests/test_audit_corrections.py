from base64 import urlsafe_b64encode
from concurrent.futures import ThreadPoolExecutor
from threading import Event

import numpy as np
import pytest
from fastapi import HTTPException
from pydantic import ValidationError
from sqlalchemy import inspect

from app.auth.models import User
from app.db import SessionLocal
from app.jobs import queue as queues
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


def _tache_bloquante(bloque: Event):
    """Une tâche qui occupe sa place jusqu'à ce qu'on la libère.

    Les quotas comptent les tâches *vivantes*. Un calcul instantané serait déjà
    terminé au moment de la vérification suivante, et ne prouverait rien.
    """

    def tache(_payload, _user_id):
        assert bloque.wait(5), "la tâche n'a pas été libérée"
        return {"ok": True}

    return tache


def _tache_immediate(_payload, _user_id):
    return {"ok": True, "simulation_id": 1}


def test_a_finished_result_is_forgotten_after_its_retention(monkeypatch):
    """Sans purge, le registre grossirait tant que le processus vit."""
    file = queues.File(synchrone=True)
    file.deposer("ancienne", _tache_immediate, {}, 100)
    assert file.etat("ancienne", 100) is not None

    # La purge a lieu au dépôt suivant : une rétention négative rend toute
    # tâche terminée expirée, quel que soit le temps réellement écoulé.
    monkeypatch.setattr(queues, "RESULT_TTL_SECONDS", -1)
    file.deposer("nouvelle", _tache_immediate, {}, 100)

    assert file.etat("ancienne", 100) is None
    # Celle du dépôt courant est inscrite après la purge : elle survit.
    assert file.etat("nouvelle", 100) is not None


def test_account_admission_is_atomic_under_concurrency(monkeypatch):
    """Huit dépôts simultanés, un plafond de deux : exactement deux passent.

    Le verrou de la file couvre la vérification *et* la réservation ; sans lui,
    huit threads liraient tous « une seule place prise » et entreraient tous.
    """
    monkeypatch.setattr(queues, "MAX_ACCOUNT_JOBS", 2)
    bloque = Event()
    file = queues.File(workers=8)
    tache = _tache_bloquante(bloque)

    def tenter(n):
        try:
            file.deposer(f"job-{n}", tache, {}, 100)
            return 202
        except HTTPException as exc:
            return exc.status_code

    try:
        with ThreadPoolExecutor(max_workers=8) as pool:
            resultats = list(pool.map(tenter, range(8)))
    finally:
        bloque.set()

    assert resultats.count(202) == 2
    assert resultats.count(429) == 6


def test_the_global_limit_refuses_a_full_queue(monkeypatch):
    monkeypatch.setattr(queues, "MAX_ACTIVE_JOBS", 1)
    bloque = Event()
    file = queues.File(workers=2)
    tache = _tache_bloquante(bloque)
    try:
        file.deposer("premiere", tache, {}, 100)
        with pytest.raises(HTTPException) as exc:
            file.deposer("seconde", tache, {}, 101)
    finally:
        bloque.set()
    assert exc.value.status_code == 503


def test_the_hourly_quota_counts_finished_runs(monkeypatch):
    """Le quota horaire compte les dépôts, pas les places occupées.

    En mode synchrone la première tâche est déjà terminée — elle ne tient donc
    aucune place — et c'est bien le quota horaire qui refuse la seconde.
    """
    monkeypatch.setattr(queues, "SUBMISSIONS_PER_HOUR", 1)
    file = queues.File(synchrone=True)
    file.deposer("premiere", _tache_immediate, {}, 100)

    with pytest.raises(HTTPException) as exc:
        file.deposer("seconde", _tache_immediate, {}, 100)
    assert exc.value.status_code == 429
    assert int(exc.value.headers["Retry-After"]) > 0


def test_a_refused_deposit_does_not_consume_the_quota(monkeypatch):
    """Un refus ne doit pas pénaliser deux fois."""
    monkeypatch.setattr(queues, "MAX_ACTIVE_JOBS", 0)
    file = queues.File(synchrone=True)
    with pytest.raises(HTTPException):
        file.deposer("refusee", _tache_immediate, {}, 100)

    monkeypatch.setattr(queues, "MAX_ACTIVE_JOBS", 100)
    monkeypatch.setattr(queues, "SUBMISSIONS_PER_HOUR", 1)
    # Si le refus avait été compté, ce dépôt serait rejeté.
    file.deposer("admise", _tache_immediate, {}, 100)
    assert file.etat("admise", 100) is not None


def test_health_degrades_when_the_database_is_unreachable(client, monkeypatch):
    """Une API qui répond « ok » sans base ment : rien ne serait enregistré."""
    assert client.get("/health").status_code == 200

    def coupee():
        raise OSError("base injoignable")

    monkeypatch.setattr("app.main.engine.connect", coupee)
    reponse = client.get("/health")
    assert reponse.status_code == 503
    assert reponse.json()["database"] == "unreachable"
    # /live ne dit que « le processus répond » : il reste vert.
    assert client.get("/live").status_code == 200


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
