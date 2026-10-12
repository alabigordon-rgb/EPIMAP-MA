"""Révocation des sessions lors d'un changement d'identifiants.

Les comptes et les jetons existants démarrent à la version zéro.
"""

import sqlalchemy as sa
from alembic import op

revision = "af348b7921cd"
down_revision = "9e4b7c2d1f63"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "users", sa.Column("token_version", sa.Integer(), nullable=False, server_default="0")
    )


def downgrade() -> None:
    with op.batch_alter_table("users") as batch:
        batch.drop_column("token_version")
