"""Les données dont le modèle a besoin doivent être dans le dépôt.

Un fichier présent en local mais absent du dépôt ne se voit nulle part : tout
fonctionne sur la machine qui l'a produit, et rien ne fonctionne ailleurs. Ce
test s'en assure, parce que c'est exactement ce qui est arrivé — un motif
`data/` non ancré dans .gitignore masquait `model/data/`, et seule
l'intégration continue l'a vu.
"""

from __future__ import annotations

import shutil
import subprocess
from pathlib import Path

import pytest

RACINE = Path(__file__).resolve().parents[1]

#: Sans l'un de ces fichiers, le modèle ne démarre pas.
INDISPENSABLES = [
    "model/data/SFM_Morocco_16Age.mat",
    "model/data/POLYMOD_Morocco_16Age.mat",
    "model/data/regions_morocco.json",
]

sous_git = pytest.mark.skipif(
    shutil.which("git") is None or not (RACINE / ".git").exists(),
    reason="hors dépôt git : rien à vérifier",
)


@pytest.mark.parametrize("chemin", INDISPENSABLES)
def test_the_file_is_on_disk(chemin: str) -> None:
    assert (RACINE / chemin).is_file(), f"{chemin} manquant"


@sous_git
@pytest.mark.parametrize("chemin", INDISPENSABLES)
def test_the_file_is_tracked_by_git(chemin: str) -> None:
    """Présent sur le disque ne veut pas dire présent dans le dépôt."""
    suivi = subprocess.run(
        ["git", "ls-files", "--error-unmatch", chemin],
        cwd=RACINE,
        capture_output=True,
    )
    assert suivi.returncode == 0, (
        f"{chemin} existe mais n'est pas suivi par git. Vérifier .gitignore : "
        "un motif sans slash initial s'applique à tous les niveaux."
    )


@sous_git
def test_no_ignore_rule_hides_the_model_data() -> None:
    """Le piège exact : `data/` non ancré masque aussi model/data/."""
    masque = subprocess.run(
        ["git", "check-ignore", "model/data"],
        cwd=RACINE,
        capture_output=True,
    )
    assert masque.returncode != 0, (
        "model/data est ignoré par git. Ancrer le motif avec un slash initial "
        "(/data/) pour qu'il ne vise que la racine."
    )
