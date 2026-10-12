"""Assembler le code et le build React, sans données privées ni environnements locaux."""

from __future__ import annotations

import argparse
import zipfile
from pathlib import Path

RACINE = Path(__file__).resolve().parents[1]


def fichiers(racine: Path) -> list[Path]:
    retenus = [
        racine / nom
        for nom in (
            "alembic.ini",
            "requirements.lock",
            "tools/admin_account.py",
            "deploy/infomaniak/README.md",
            "deploy/infomaniak/package.json",
            "deploy/infomaniak/app.js",
            "deploy/infomaniak/executer.py",
            "deploy/infomaniak/installer.sh",
            "deploy/infomaniak/diagnostic.sh",
            "deploy/infomaniak/requirements.lock",
        )
    ]
    for dossier, extensions in (
        ("app", {".py"}),
        ("model", {".py", ".mat", ".json", ".txt"}),
        ("migrations", {".py", ".mako"}),
    ):
        retenus.extend(
            p
            for p in (racine / dossier).rglob("*")
            if p.is_file() and p.suffix in extensions and "__pycache__" not in p.parts
        )
    build = racine / "frontend/dist"
    if not (build / "index.html").is_file() or not (build / "assets").is_dir():
        raise ValueError("Construire l'interface avant l'archive : npm --prefix frontend run build")
    retenus.extend(
        p
        for p in build.rglob("*")
        if p.is_file() and not any(part.startswith(".") for part in p.relative_to(build).parts)
    )
    for p in retenus:
        if not p.is_file() or p.is_symlink() or not p.resolve().is_relative_to(racine.resolve()):
            raise ValueError(f"Fichier absent ou lien externe interdit : {p.relative_to(racine)}")
    return sorted(retenus)


def assembler(racine: Path, destination: Path) -> int:
    selection = fichiers(racine)
    destination.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(destination, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for fichier in selection:
            archive.write(fichier, Path("epimap") / fichier.relative_to(racine))
    return len(selection)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=RACINE / "dist/epimap-infomaniak.zip")
    args = parser.parse_args()
    nombre = assembler(RACINE, args.output)
    print(f"{args.output} : {nombre} fichiers, {args.output.stat().st_size:,} octets")


if __name__ == "__main__":
    main()
