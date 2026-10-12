"""Les migrations doivent décrire exactement le schéma que le code attend.

C'est la garantie qui manque à un ``create_all`` : une colonne ajoutée au
modèle et oubliée dans une migration ne se voit qu'à l'exécution, en
production, sur une base qui contient déjà des données.
"""

from __future__ import annotations

from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.migration import MigrationContext
from sqlalchemy import create_engine, text

from app import config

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


def test_session_version_migration_preserves_existing_accounts(tmp_path, monkeypatch):
    url = f"sqlite:///{tmp_path / 'ancienne-base.db'}"
    monkeypatch.setattr(config, "DATABASE_URL", url)
    migration = Config(str(config.REPO_ROOT / "alembic.ini"))
    migration.set_main_option("script_location", str(config.REPO_ROOT / "migrations"))
    migration.attributes["configure_logger"] = False
    command.upgrade(migration, "9e4b7c2d1f63")
    ancienne_base = create_engine(url)
    try:
        with ancienne_base.begin() as connection:
            connection.execute(
                text(
                    "INSERT INTO users (id, name, email, password_hash, role) "
                    "VALUES (17, 'Admin existant', 'admin@example.test', "
                    "'empreinte-conservee', 'admin')"
                )
            )
            connection.execute(
                text(
                    "INSERT INTO access_requests (id, first_name, last_name, email, user_id) "
                    "VALUES (23, 'Admin', 'existant', 'admin@example.test', 17)"
                )
            )
            connection.execute(
                text(
                    "INSERT INTO simulations (id, user_id, created_at, scope, "
                    "contact_set_label, context_label, request, result) "
                    "VALUES (31, 17, CURRENT_TIMESTAMP, 'viral', 'Référence', 'Test', '{}', '{}')"
                )
            )
        command.upgrade(migration, "head")
        with ancienne_base.connect() as connection:
            row = connection.execute(
                text(
                    "SELECT id, name, email, password_hash, role, token_version, is_active "
                    "FROM users"
                )
            ).one()
            assert tuple(row) == (
                17,
                "Admin existant",
                "admin@example.test",
                "empreinte-conservee",
                "admin",
                0,
                1,
            )
            assert connection.execute(text("SELECT id, user_id FROM access_requests")).one() == (
                23,
                17,
            )
            assert connection.execute(text("SELECT id, user_id FROM simulations")).one() == (31, 17)
            assert connection.execute(text("PRAGMA foreign_key_check")).all() == []
            for table in ("users", "access_requests"):
                sql = connection.scalar(
                    text("SELECT sql FROM sqlite_master WHERE name = :table"), {"table": table}
                )
                assert "AUTOINCREMENT" in sql
    finally:
        ancienne_base.dispose()
