from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import DATABASE_URL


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

SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def init_database() -> None:
    """Create the database file (SQLite) and the tables if they are missing.

    ``create_all`` is enough while the schema only grows. A migration tool
    (Alembic) becomes necessary the first time an existing column changes.
    """
    prefix = "sqlite:///"
    if DATABASE_URL.startswith(prefix):
        fichier = DATABASE_URL[len(prefix) :]
        if fichier and fichier != ":memory:":
            Path(fichier).parent.mkdir(parents=True, exist_ok=True)

    # Importing the modules registers their tables on ``Base.metadata``.
    from app.auth import models as _auth_models  # noqa: F401
    from app.simulations import models as _simulation_models  # noqa: F401

    Base.metadata.create_all(engine)


def get_session() -> Iterator[Session]:
    with SessionLocal() as session:
        yield session
