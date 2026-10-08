"""Le plafond des tentatives d'authentification.

Argon2id rend chaque essai coûteux mais ne le borne pas : avec du temps, un
attaquant essaie autant de mots de passe qu'il veut. C'est ce plafond qui
transforme « lent » en « impossible ».
"""

from __future__ import annotations

import time

import pytest
from fastapi.testclient import TestClient

from app.auth.limiter import SlidingWindow
from app.config import LOGIN_ATTEMPTS_PER_ACCOUNT, SIGNUPS_PER_IP
from tests.accounts import create_test_account

# ── la mécanique ────────────────────────────────────────────────────────────


def test_the_window_allows_up_to_the_limit() -> None:
    fenetre = SlidingWindow(limite=3, fenetre_s=60)
    assert [fenetre.verifier("a") for _ in range(3)] == [None, None, None]
    assert fenetre.verifier("a") is not None


def test_the_window_counts_each_key_separately() -> None:
    fenetre = SlidingWindow(limite=1, fenetre_s=60)
    assert fenetre.verifier("a") is None
    assert fenetre.verifier("b") is None
    assert fenetre.verifier("a") is not None


def test_the_window_forgets_after_its_duration() -> None:
    """Une fenêtre glissante, pas un compteur remis à zéro périodiquement.

    Un compteur remis à zéro laisserait passer deux fois le plafond à cheval
    sur la remise à zéro.
    """
    fenetre = SlidingWindow(limite=1, fenetre_s=0.05)
    assert fenetre.verifier("a") is None
    assert fenetre.verifier("a") is not None
    time.sleep(0.06)
    assert fenetre.verifier("a") is None


def test_forgetting_a_key_clears_its_count() -> None:
    fenetre = SlidingWindow(limite=1, fenetre_s=60)
    fenetre.verifier("a")
    assert fenetre.verifier("a") is not None
    fenetre.oublier("a")
    assert fenetre.verifier("a") is None


def test_expired_keys_are_purged() -> None:
    """Sinon un attaquant qui varie sa clef fait grossir la table sans fin.

    Le nettoyage se déclenche au bout d'un nombre d'appels, pas au bout d'un
    délai : on remplit donc jusqu'à un appel du seuil, on laisse tout périmer,
    et c'est l'appel suivant qui doit vider la table.
    """
    fenetre = SlidingWindow(limite=1, fenetre_s=0.01)
    for n in range(SlidingWindow.NETTOYAGE_TOUS_LES - 1):
        fenetre.verifier(f"clef-{n}")
    assert len(fenetre) == SlidingWindow.NETTOYAGE_TOUS_LES - 1

    time.sleep(0.02)
    fenetre.verifier("declencheur")
    assert len(fenetre) == 1


# ── appliquée aux endpoints ─────────────────────────────────────────────────


def test_repeated_failed_logins_are_eventually_refused(client: TestClient) -> None:
    create_test_account(
        client,
        json={"name": "Cible", "email": "cible@epimap.test", "password": "un-mot-de-passe-solide"},
    )

    codes = [
        client.post(
            "/api/v1/auth/login",
            json={"email": "cible@epimap.test", "password": "faux"},
        ).status_code
        for _ in range(LOGIN_ATTEMPTS_PER_ACCOUNT + 2)
    ]

    assert codes[0] == 401, "les premiers essais doivent être traités normalement"
    assert codes[-1] == 429, "le plafond doit finir par refuser"


def test_the_refusal_says_when_to_retry(client: TestClient) -> None:
    for _ in range(LOGIN_ATTEMPTS_PER_ACCOUNT + 1):
        reponse = client.post(
            "/api/v1/auth/login",
            json={"email": "plafond@epimap.test", "password": "faux"},
        )
    assert reponse.status_code == 429
    assert int(reponse.headers["Retry-After"]) > 0


def test_a_successful_login_clears_the_penalty(client: TestClient) -> None:
    """Retrouver son mot de passe au quatrième essai ne doit pas pénaliser."""
    identifiants = {"email": "revenant@epimap.test", "password": "un-mot-de-passe-solide"}
    create_test_account(client, json={"name": "Revenant", **identifiants})

    for _ in range(LOGIN_ATTEMPTS_PER_ACCOUNT - 1):
        client.post("/api/v1/auth/login", json={**identifiants, "password": "faux"})

    assert client.post("/api/v1/auth/login", json=identifiants).status_code == 200
    # Le compteur est reparti de zéro : un nouvel essai raté reste un 401.
    rate = client.post("/api/v1/auth/login", json={**identifiants, "password": "faux"})
    assert rate.status_code == 401


def test_access_requests_are_capped(client: TestClient) -> None:
    codes = [
        client.post(
            "/api/v1/auth/access-requests",
            json={
                "first_name": "Spam",
                "last_name": str(n),
                "email": f"spam{n}@epimap.test",
                "password": "un-mot-de-passe-solide",
            },
        ).status_code
        for n in range(SIGNUPS_PER_IP + 2)
    ]
    assert codes[0] == 202
    assert codes[-1] == 429


@pytest.mark.parametrize("chemin", ["/api/v1/model/metadata", "/health"])
def test_the_cap_does_not_touch_the_rest(client: TestClient, chemin: str) -> None:
    """Le plafond vise l'authentification, pas la consultation."""
    assert all(client.get(chemin).status_code == 200 for _ in range(30))
