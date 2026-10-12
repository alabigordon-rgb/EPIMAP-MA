"""Le paquet transféré doit démarrer seul, avec les mêmes comptes après relance."""

from __future__ import annotations

import json
import os
import re
import shutil
import signal
import socket
import subprocess
import sys
import time
import zipfile
from contextlib import contextmanager
from pathlib import Path

import httpx
import pytest

from tools.package_infomaniak import RACINE, assembler, fichiers


@pytest.mark.skipif(
    not (RACINE / "frontend/dist/index.html").is_file(), reason="frontend/dist absent"
)
def test_archive_sans_donnees_privees(tmp_path):
    # Vérifier la sélection sur le vrai dépôt, où .env et data peuvent exister.
    archive = tmp_path / "site.zip"
    assembler(RACINE, archive)
    with zipfile.ZipFile(archive) as fichier:
        noms = fichier.namelist()
    assert "epimap/model/data/POLYMOD_Morocco_16Age.mat" in noms
    assert "epimap/frontend/dist/index.html" in noms
    assert "epimap/deploy/infomaniak/package.json" in noms
    assert not any(
        nom.startswith(("epimap/data/", "epimap/backups/"))
        or any(
            part in {".env", ".git", ".venv", "venv", "node_modules"} for part in Path(nom).parts
        )
        for nom in noms
    )


def test_refuser_archive_sans_interface(tmp_path):
    with pytest.raises(ValueError, match="Construire l'interface"):
        fichiers(tmp_path)


@pytest.fixture
def installation(tmp_path):
    if not shutil.which("node"):
        pytest.skip("Node nécessaire pour vérifier le relais HTTP")
    if not (RACINE / "frontend/dist/index.html").is_file():
        pytest.skip("Construire le frontend avant le test de déploiement")
    archive = tmp_path / "site.zip"
    assembler(RACINE, archive)
    with zipfile.ZipFile(archive) as fichier:
        fichier.extractall(tmp_path)
    projet = tmp_path / "epimap"
    deploiement = projet / "deploy/infomaniak"
    venv = Path(os.environ.get("EPIMAP_TEST_VENV", sys.prefix)).resolve()
    (deploiement / "venv").symlink_to(venv, target_is_directory=True)
    env = {k: v for k, v in os.environ.items() if not k.startswith("EPIMAP_")}
    # Les limites et DB des tests applicatifs ne doivent pas fuir dans le site.
    env["OPENBLAS_NUM_THREADS"] = "1"
    executer = [str(venv / "bin/python"), str(deploiement / "executer.py")]
    return projet, deploiement, env, executer


def commande(executer, env, *arguments):
    return subprocess.run(
        [*executer, *arguments], env=env, capture_output=True, text=True, timeout=30, check=True
    )


def test_configuration_initialisee_une_seule_fois(installation):
    projet, _, env, executer = installation
    commande(executer, env, "init")
    fichier = projet / ".env"
    premiere = fichier.read_bytes()
    assert fichier.stat().st_mode & 0o777 == 0o600
    deuxieme = commande(executer, env, "init")
    assert fichier.read_bytes() == premiere
    assert "conservée" in deuxieme.stdout


def test_configuration_manquante_ou_invalide_refusee(installation):
    projet, deploiement, env, _ = installation
    for contenu in (None, "EPIMAP_SECRET_KEY=trop-court\n"):
        if contenu:
            (projet / ".env").write_text(contenu)
        resultat = subprocess.run(
            ["node", str(deploiement / "app.js")],
            env=env,
            capture_output=True,
            text=True,
            timeout=30,
        )
        assert resultat.returncode != 0
        assert "EPIMAP_SECRET_KEY" in resultat.stderr
        assert "API lancée" not in resultat.stdout


def attendre(action, timeout=25):
    fin = time.monotonic() + timeout
    while time.monotonic() < fin:
        try:
            resultat = action()
            if resultat:
                return resultat
        except (httpx.TransportError, KeyError):
            pass
        time.sleep(0.1)
    pytest.fail("Le site n'a pas atteint l'état attendu dans le délai imparti.")


@contextmanager
def site(deploiement, env, tmp_path):
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    journal = tmp_path / "node.log"
    with journal.open("w") as flux:
        processus = subprocess.Popen(
            ["node", str(deploiement / "app.js")],
            cwd=tmp_path,  # Le lancement ne dépend pas du répertoire courant.
            env={**env, "PORT": str(port)},
            stdout=flux,
            stderr=subprocess.STDOUT,
        )
        with httpx.Client(base_url=f"http://127.0.0.1:{port}", timeout=5) as client:
            try:

                def pret():
                    assert processus.poll() is None, journal.read_text()
                    return client.get("/health").status_code == 200

                attendre(pret)
                yield client, journal
            finally:
                processus.terminate()
                try:
                    processus.wait(timeout=15)
                except subprocess.TimeoutExpired:
                    processus.kill()
                    processus.wait(timeout=5)
                # Aucun fils Python ne doit survivre au relais.
                for pid in re.findall(r"API lancée \(pid (\d+)\)", journal.read_text()):
                    with pytest.raises(ProcessLookupError):
                        os.kill(int(pid), 0)


def test_archive_connexion_calcul_et_persistance_apres_panne(installation, tmp_path):
    projet, deploiement, env, executer = installation
    commande(executer, env, "init")
    # Une base personnalisée dans .env doit être partagée avec l'outil admin.
    with (projet / ".env").open("a") as fichier:
        fichier.write(f"EPIMAP_DB_URL=sqlite:///{projet / 'donnees-personnalisees.db'}\n")
    admin = json.loads(
        commande(executer, env, "tools.admin_account", "--email", "deployment@epimap.test").stdout
    )
    with site(deploiement, {**env, "EPIMAP_LOGIN_ATTEMPTS_PER_IP": "3"}, tmp_path) as (client, log):
        for chemin in ("/health", "/health/", "/api/v1/health"):
            sonde = client.get(chemin, follow_redirects=False)
            assert sonde.status_code == 200
            assert sonde.json() == {"status": "ok", "database": "ok"}
            assert sonde.headers["cache-control"] == "no-store"
        assert client.get("/connexion").status_code == 200
        assert '<div id="root">' in client.get("/").text
        assert client.get("/api/v1/inexistant").status_code == 404
        # Les chemins privés ne servent jamais le contenu des fichiers.
        assert "EPIMAP_SECRET_KEY=" not in client.get("/.env").text
        assert not client.get("/donnees-personnalisees.db").content.startswith(b"SQLite format")
        login = client.post(
            "/api/v1/auth/login",
            json={
                "email": admin["email"],
                "password": admin["password"],
            },
        )
        assert login.status_code == 200, login.text
        headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
        depot = client.post("/api/v1/national/simulate", json={"t_end": 2}, headers=headers)
        assert depot.status_code == 202, depot.text
        url_tache = f"/api/v1/jobs/{depot.json()['job_id']}"

        def termine():
            etat = client.get(url_tache, headers=headers).json()
            assert etat.get("status") != "echouee", etat
            return etat if etat.get("status") == "terminee" else None

        etat = attendre(termine)
        url_resultat = f"/api/v1/simulations/{etat['simulation_id']}"
        resultat = client.get(url_resultat, headers=headers).json()
        pid = int(re.findall(r"API lancée \(pid (\d+)\)", log.read_text())[-1])
        os.kill(pid, signal.SIGKILL)
        attendre(lambda: len(re.findall(r"API lancée", log.read_text())) == 2)
        attendre(lambda: client.get("/health").status_code == 200)
        assert client.get("/api/v1/auth/me", headers=headers).status_code == 200
        assert client.get(url_resultat, headers=headers).json() == resultat
        assert client.get(url_tache, headers=headers).status_code == 404
        # Une IP inventée dans X-Forwarded-For ne contourne pas les quotas.
        for index in range(4):
            tentative = client.post(
                "/api/v1/auth/login",
                json={
                    "email": f"absent{index}@epimap.test",
                    "password": "incorrect-password",
                },
                headers={"X-Forwarded-For": f"198.51.100.{index + 1}"},
            )
        assert tentative.status_code == 429
    assert (projet / "donnees-personnalisees.db").is_file()
    assert not (projet / "data/epimap.db").exists()
