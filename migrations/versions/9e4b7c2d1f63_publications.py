"""publications de l'accueil

Revision ID: 9e4b7c2d1f63
Revises: 5c1d2e9a7b40
Create Date: 2026-10-11 21:00:00

Reprend les trois publications jusque-là écrites en dur dans la page d'accueil,
pour que l'accueil affiche la même chose avant toute modification.
"""

from collections.abc import Sequence
from datetime import UTC, datetime

import sqlalchemy as sa
from alembic import op

revision: str = "9e4b7c2d1f63"
down_revision: str | Sequence[str] | None = "5c1d2e9a7b40"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    table = op.create_table(
        "publications",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("title", sa.String(length=300), nullable=False),
        sa.Column("authors", sa.String(length=300), nullable=False),
        sa.Column("venue", sa.String(length=200), nullable=False),
        sa.Column("year", sa.Integer(), nullable=False),
        sa.Column("url", sa.String(length=500), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    maintenant = datetime.now(UTC)
    op.bulk_insert(
        table,
        [
            {
                "title": "Dynamique virale et réponse immunitaire retardée",
                "authors": "Lamghari A., Jebrane A.",
                "venue": "Mathematical Biosciences and Engineering",
                "year": 2026,
                "url": "https://doi.org/10.3934/mbe.2026066",
                "created_at": maintenant,
            },
            {
                "title": "Matrices de contacts de la population marocaine",
                "authors": "Kanté D.S.I., Jebrane A., Boukamel A., Hakim A.",
                "venue": "PLOS ONE",
                "year": 2024,
                "url": "https://doi.org/10.1371/journal.pone.0296740",
                "created_at": maintenant,
            },
            {
                "title": "Modélisation épidémique et distanciation physique",
                "authors": "Lamghari A., Kanté D.S.I., Jebrane A., Hakim A.",
                "venue": "Mathematical Biosciences and Engineering",
                "year": 2024,
                "url": "https://www.aimspress.com/article/doi/10.3934/mbe.2024193",
                "created_at": maintenant,
            },
        ],
    )


def downgrade() -> None:
    op.drop_table("publications")
