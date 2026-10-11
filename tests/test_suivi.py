"""Le suivi des simulations par l'administration : la file en cours et l'historique de tous."""

from __future__ import annotations

from fastapi.testclient import TestClient


def _matrice(client: TestClient, entetes: dict) -> str:
    depot = client.post(
        "/api/v1/contact-matrix/run", json={"contact_set": "normal"}, headers=entetes
    )
    assert depot.status_code == 202, depot.text
    return depot.json()["job_id"]


def test_monitoring_is_reserved_to_administrators(client: TestClient, auth_headers: dict):
    for chemin in ("/api/v1/admin/monitoring", "/api/v1/admin/simulations"):
        assert client.get(chemin).status_code == 401
        assert client.get(chemin, headers=auth_headers).status_code == 403


def test_the_administration_sees_the_queue_and_everyone_s_runs(
    client: TestClient, compte_neuf: dict, admin_headers: dict
):
    job_id = _matrice(client, compte_neuf)
    email = client.get("/api/v1/auth/me", headers=compte_neuf).json()["email"]

    suivi = client.get("/api/v1/admin/monitoring", headers=admin_headers)
    assert suivi.status_code == 200
    assert suivi.headers["cache-control"] == "no-store"
    tache = next(t for t in suivi.json()["jobs"] if t["job_id"] == job_id)
    assert (tache["status"], tache["scope"], tache["user_email"]) == (
        "terminee",
        "contacts",
        email,
    )
    totaux = suivi.json()
    assert totaux["by_scope"]["contacts"] >= 1
    assert totaux["total"] >= totaux["last_7_days"] >= 1
    assert totaux["accounts"] >= 1

    page = client.get("/api/v1/admin/simulations", headers=admin_headers).json()
    ligne = page["items"][0]
    assert (ligne["user_email"], ligne["scope"]) == (email, "contacts")
    # Qui calcule quoi et quand, pas le contenu des scénarios.
    assert "request" not in ligne and "result" not in ligne


def test_a_refusal_and_a_crash_are_not_counted_as_successes(
    client: TestClient, auth_headers: dict, admin_headers: dict, monkeypatch
):
    from app.jobs import tasks

    schema, _ = tasks.CALCULS["contacts"]

    def refus(_requete):
        raise ValueError("Paramètres refusés par le modèle.")

    def panne(_requete):
        raise RuntimeError("bug")

    monkeypatch.setitem(tasks.CALCULS, "contacts", (schema, refus))
    refusee = _matrice(client, auth_headers)
    monkeypatch.setitem(tasks.CALCULS, "contacts", (schema, panne))
    echouee = _matrice(client, auth_headers)

    taches = {
        t["job_id"]: t["status"]
        for t in client.get("/api/v1/admin/monitoring", headers=admin_headers).json()["jobs"]
    }
    assert (taches[refusee], taches[echouee]) == ("refusee", "echouee")
