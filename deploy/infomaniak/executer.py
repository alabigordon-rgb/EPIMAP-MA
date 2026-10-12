"""Configuration commune au serveur et aux commandes d'administration Infomaniak."""

from __future__ import annotations

import os
import secrets
import sys
from pathlib import Path

from dotenv import load_dotenv

PROJET = Path(__file__).resolve().parents[2]


def initialiser() -> None:
    """Créer une configuration privée sans remplacer une installation existante."""
    fichier = PROJET / ".env"
    try:
        fd = os.open(fichier, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    except FileExistsError:
        print(".env déjà présent : configuration conservée.")
        return
    with os.fdopen(fd, "w") as flux:
        flux.write(f"EPIMAP_SECRET_KEY={secrets.token_urlsafe(48)}\nEPIMAP_WORKERS=1\n")
    print(".env créé (permissions 600). La clé reste dans le fichier.")


def configurer() -> None:
    os.umask(0o077)
    os.chdir(PROJET)
    # Même syntaxe et mêmes valeurs pour l'API et la création de l'admin.
    # Ne pas interpoler les $ dans les secrets ; l'environnement est prioritaire.
    load_dotenv(PROJET / ".env", override=False, interpolate=False)
    clef = os.environ.get("EPIMAP_SECRET_KEY", "").strip()
    if len(clef.encode()) < 32:
        raise SystemExit("EPIMAP_SECRET_KEY absente ou trop courte (32 octets minimum).")
    os.environ["PYTHONPATH"] = str(PROJET)
    os.environ["PYTHONUNBUFFERED"] = "1"
    # free(1) décrit l'hôte, pas le quota de ce site. Commencer avec un calcul.
    for nom in ("EPIMAP_WORKERS", "OPENBLAS_NUM_THREADS", "OMP_NUM_THREADS", "MKL_NUM_THREADS"):
        os.environ.setdefault(nom, "1")


def verifier() -> None:
    import fastapi
    import numpy
    import scipy
    import sqlalchemy
    from argon2 import PasswordHasher

    # Exercer aussi les extensions natives, sans créer de compte ni de base.
    hasher = PasswordHasher()
    assert hasher.verify(hasher.hash("verification-locale"), "verification-locale")
    for fichier in ("frontend/dist/index.html", "model/data/POLYMOD_Morocco_16Age.mat"):
        if not (PROJET / fichier).is_file():
            raise SystemExit(f"Fichier manquant : {fichier}")
    if not (PROJET / "frontend/dist/assets").is_dir():
        raise SystemExit("Build incomplet : frontend/dist/assets absent.")
    for module in (numpy, scipy, fastapi, sqlalchemy):
        print(f"{module.__name__}: {module.__version__}")
    print("Configuration, dépendances natives et interface vérifiées.")


def main() -> None:
    if len(sys.argv) < 2:
        raise SystemExit("Usage : executer.py init | check | <module Python> [arguments]")
    action = sys.argv[1]
    if action == "init":
        initialiser()
    configurer()
    if action in {"init", "check"}:
        verifier()
        return
    # exec conserve les signaux envoyés par Node (pas de processus intermédiaire).
    os.execv(sys.executable, [sys.executable, "-m", action, *sys.argv[2:]])


if __name__ == "__main__":
    main()
