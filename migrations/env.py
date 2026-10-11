"""Contexte d'exécution des migrations.

La configuration ne vient pas d'alembic.ini mais de l'application : l'URL est
celle que lit le reste du code, pour qu'il n'y ait jamais deux bases — une que
l'application utilise et une que les migrations modifient.
"""

from __future__ import annotations

from logging.config import fileConfig

from alembic import context
from sqlalchemy import engine_from_config, pool

# Importer les modules enregistre leurs tables sur Base.metadata : sans cela,
# l'autogénération croirait le schéma vide et proposerait de tout supprimer.
from app.auth import models as _auth_models  # noqa: F401
from app.config import DATABASE_URL
from app.db import Base
from app.modeles import models as _modeles_models  # noqa: F401
from app.publications import models as _publications_models  # noqa: F401
from app.simulations import models as _simulation_models  # noqa: F401

config = context.config
config.set_main_option("sqlalchemy.url", DATABASE_URL)

# `fileConfig` désactive par défaut tous les loggers déjà créés. Lancé depuis la
# ligne de commande alembic c'est sans conséquence ; appelé depuis
# l'application, cela éteint ceux d'uvicorn — l'erreur suivante a lieu mais
# plus personne ne peut l'écrire, et le conteneur meurt en silence.
#
# L'application pose donc `configure_logger` à faux : elle a déjà sa
# journalisation, et n'a pas à en hériter d'alembic.ini.
if config.config_file_name is not None and config.attributes.get("configure_logger", True):
    fileConfig(config.config_file_name, disable_existing_loggers=False)

target_metadata = Base.metadata

# SQLite ne sait pas modifier une colonne existante. Le mode « batch » recrée la
# table et recopie les données à sa place ; sans lui, la première migration qui
# touche une colonne échouerait en développement tout en passant en PostgreSQL.
BATCH = DATABASE_URL.startswith("sqlite")


def run_migrations_offline() -> None:
    """Émettre le SQL sans se connecter, pour relecture avant application."""
    context.configure(
        url=DATABASE_URL,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        render_as_batch=BATCH,
        compare_type=True,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            render_as_batch=BATCH,
            # Sans cela, un changement de type de colonne passerait inaperçu à
            # l'autogénération.
            compare_type=True,
        )
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
