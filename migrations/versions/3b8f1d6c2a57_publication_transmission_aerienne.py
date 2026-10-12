"""publication de Kanté et al. (2023) sur la transmission aérienne

Revision ID: 3b8f1d6c2a57
Revises: af348b7921cd
Create Date: 2026-10-12 10:00:00

L'article dont la plateforme affiche les résultats sur /modeles/aerien. Une base
où l'administration l'aurait déjà ajouté ne le reçoit pas une seconde fois.
"""

from collections.abc import Sequence
from datetime import UTC, datetime

import sqlalchemy as sa
from alembic import op

revision: str = "3b8f1d6c2a57"
down_revision: str | Sequence[str] | None = "af348b7921cd"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

URL = "https://doi.org/10.3390/math11010254"

publications = sa.table(
    "publications",
    sa.column("title", sa.String),
    sa.column("authors", sa.String),
    sa.column("venue", sa.String),
    sa.column("year", sa.Integer),
    sa.column("url", sa.String),
    sa.column("created_at", sa.DateTime(timezone=True)),
)


def upgrade() -> None:
    connexion = op.get_bind()
    deja = sa.select(sa.func.count()).select_from(publications).where(publications.c.url == URL)
    if connexion.scalar(deja):
        return
    op.bulk_insert(
        publications,
        [
            {
                "title": "Risque de contracter la COVID-19 selon le lieu d'activité",
                "authors": "Kanté D.S.I., Jebrane A., Bouchnita A., Hakim A.",
                "venue": "Mathematics",
                "year": 2023,
                "url": URL,
                "created_at": datetime.now(UTC),
            }
        ],
    )


def downgrade() -> None:
    op.execute(publications.delete().where(publications.c.url == URL))
