from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import DATABASE_URL, REPO_ROOT


class Base(DeclarativeBase):
    pass


def _connect_args(url: str) -> dict:
    # SQLite refuses to reuse a connection across threads unless told otherwise,
    # and FastAPI runs synchronous endpoints in a thread pool.
    return {"check_same_thread": False} if url.startswith("sqlite") else {}


engine = create_engine(
    DATABASE_URL,
    connect_args=_connect_args(DATABASE_URL),
    # PostgreSQL ferme les connexions inactives ; sans ce test, la première
    # requête après une pause échoue au lieu de rouvrir.
    pool_pre_ping=not DATABASE_URL.startswith("sqlite"),
    future=True,
)

if DATABASE_URL.startswith("sqlite"):

    @event.listens_for(engine, "connect")
    def sqlite_foreign_keys(connection, _record):
        # Un calcul finissant pendant une suppression ne doit pas recréer un orphelin.
        cursor = connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def run_migrations() -> None:
    """Amener la base au dernier schéma connu.

    Remplace un ``create_all``, qui ne crée que les tables absentes et ignore
    silencieusement toute colonne ajoutée depuis : le jour où le modèle change,
    l'erreur ne sort qu'à l'exécution, sur une base qui contient déjà des
    données.

    L'appel est fait au démarrage de l'application (voir le ``lifespan`` de
    ``app.main``) et par le conteneur avant de lancer le serveur. Avec plusieurs
    répliques, il faudrait le sortir dans une étape de déploiement à part, pour
    qu'une seule migration s'exécute à la fois.
    """
    prefixe = "sqlite:///"
    if DATABASE_URL.startswith(prefixe):
        fichier = DATABASE_URL[len(prefixe) :]
        if fichier and fichier != ":memory:":
            Path(fichier).parent.mkdir(parents=True, exist_ok=True)

    config = Config(str(REPO_ROOT / "alembic.ini"))
    config.set_main_option("script_location", str(REPO_ROOT / "migrations"))
    # L'application garde sa propre journalisation : laisser alembic.ini la
    # reconfigurer éteindrait les loggers d'uvicorn (voir migrations/env.py).
    config.attributes["configure_logger"] = False
    command.upgrade(config, "head")


def get_session() -> Iterator[Session]:
    with SessionLocal() as session:
        yield session
