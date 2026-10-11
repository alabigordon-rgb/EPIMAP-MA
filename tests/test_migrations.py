"""Les migrations doivent décrire exactement le schéma que le code attend.

C'est la garantie qui manque à un ``create_all`` : une colonne ajoutée au
modèle et oubliée dans une migration ne se voit qu'à l'exécution, en
production, sur une base qui contient déjà des données.
"""

from __future__ import annotations

from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext

# Importer les modules enregistre leurs tables sur Base.metadata.
from app.auth import models as _auth_models  # noqa: F401
from app.db import Base, engine
from app.modeles import models as _modeles_models  # noqa: F401
from app.publications import models as _publications_models  # noqa: F401
from app.simulations import models as _simulation_models  # noqa: F401


def test_the_migrations_match_the_models() -> None:
    """Aucune dérive entre ce que le code déclare et ce que la base porte."""
    with engine.connect() as connexion:
        contexte = MigrationContext.configure(connexion, opts={"compare_type": True})
        differences = compare_metadata(contexte, Base.metadata)

    assert differences == [], (
        "Le schéma de la base et les modèles ont divergé. Générer la migration "
        "manquante :  alembic revision --autogenerate -m '...'\n"
        f"Différences : {differences}"
    )


def test_every_table_the_application_needs_exists() -> None:
    from sqlalchemy import inspect

    tables = set(inspect(engine).get_table_names())
    assert {"users", "simulations"} <= tables
    # La table de suivi d'alembic : sa présence prouve que le schéma vient bien
    # des migrations et non d'un create_all résiduel.
    assert "alembic_version" in tables
