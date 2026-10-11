"""Test environment, set before ``app.main`` is imported anywhere.

pytest loads conftest first, which is what lets these variables reach
``app.config`` -- it reads them at import time.
"""

from __future__ import annotations

import os
import tempfile
import uuid
from pathlib import Path

# pytest et les imports tests.conftest peuvent charger ce fichier sous deux noms.
# Réutiliser le même chemin sans supprimer une base dont le pool est déjà ouvert.
if "EPIMAP_TEST_DATABASE_PATH" not in os.environ:
    os.environ["EPIMAP_TEST_DATABASE_PATH"] = str(
        Path(tempfile.mkdtemp(prefix="epimap-tests-")) / "tests.db"
    )
_DB = Path(os.environ["EPIMAP_TEST_DATABASE_PATH"])

os.environ["EPIMAP_DB_URL"] = f"sqlite:///{_DB}"
# 32 bytes minimum, as HMAC-SHA256 expects -- a short key makes PyJWT warn.
os.environ["EPIMAP_SECRET_KEY"] = "clef-de-test-non-secrete-mais-assez-longue"

import pytest
from fastapi.testclient import TestClient

from app.auth.routes import reinitialiser_les_plafonds
from app.db import run_migrations
from app.jobs.queue import File, get_queue
from app.main import app
from tests.accounts import create_test_account

# Le schéma est monté par les migrations et non par un create_all : la suite
# vérifie ainsi à chaque exécution que les migrations produisent bien la base
# sur laquelle l'application est écrite.
run_migrations()


# ── File de tâches ──────────────────────────────────────────────────────────
# `synchrone` fait exécuter la tâche par le dépôt lui-même, dans le thread
# appelant, au lieu de la confier au pool. La suite éprouve donc la chaîne
# entière — dépôt, quotas, exécution, enregistrement, suivi — de façon
# déterministe, sans thread en vol.
#
# Le code de production n'en sait rien : il reçoit une file par injection de
# dépendance.
_file_de_test = File(synchrone=True)

app.dependency_overrides[get_queue] = lambda: _file_de_test


def executer_simulation(client: TestClient, entetes: dict, portee: str, corps: dict) -> dict:
    """Déposer une simulation et rendre l'état final de sa tâche.

    En mode synchrone la tâche est déjà terminée au retour du dépôt : un seul
    sondage suffit. Le passer par le vrai endpoint de suivi plutôt que de lire
    la file directement garde le test proche de ce que fait l'interface.
    """
    depot = client.post(f"/api/v1/{portee}/simulate", json=corps, headers=entetes)
    assert depot.status_code == 202, depot.text
    job_id = depot.json()["job_id"]
    return client.get(f"/api/v1/jobs/{job_id}", headers=entetes).json()


def resultat_simulation(client: TestClient, entetes: dict, portee: str, corps: dict) -> dict:
    """Le résultat complet d'une simulation, par le chemin que suit l'interface.

    Dépôt, suivi, puis lecture du détail : le résultat ne transite pas par la
    file, il est en base sous l'identifiant que la tâche renvoie.
    """
    etat = executer_simulation(client, entetes, portee, corps)
    assert etat["status"] == "terminee", etat
    detail = client.get(f"/api/v1/simulations/{etat['simulation_id']}", headers=entetes)
    assert detail.status_code == 200, detail.text
    return detail.json()["result"]


@pytest.fixture(autouse=True)
def plafonds_remis_a_zero():
    """Chaque test repart d'un compteur vierge.

    La suite crée beaucoup de comptes depuis la même adresse, ce qui
    déclencherait le plafond d'inscription et ferait échouer des tests qui ne
    parlent pas de lui. Le plafond lui-même est éprouvé par ses propres tests,
    qui le sollicitent délibérément.
    """
    reinitialiser_les_plafonds()
    app.dependency_overrides[get_queue]().vider()
    yield


@pytest.fixture
def compte_neuf(client: TestClient):
    """Un compte à l'historique vierge, propre à chaque test qui en demande un."""
    compteur = compte_neuf.compteur = getattr(compte_neuf, "compteur", 0) + 1
    response = create_test_account(
        client,
        json={
            "name": f"Historique {compteur}",
            "email": f"historique{compteur}@epimap.test",
            "password": "un-mot-de-passe-solide",
        },
    )
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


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


@pytest.fixture(scope="session")
def client() -> TestClient:
    return TestClient(app)


@pytest.fixture(scope="session")
def auth_headers(client: TestClient) -> dict[str, str]:
    """An account created once, reused by every test needing to be signed in."""
    response = create_test_account(
        client,
        json={
            "name": "Testeuse",
            "email": "suite@epimap.test",
            "password": "motdepasse-de-test",
        },
    )
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}
