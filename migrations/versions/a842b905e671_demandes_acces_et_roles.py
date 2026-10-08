"""Demandes d'accès et rôle administrateur, sans modifier les comptes existants."""

import sqlalchemy as sa
from alembic import op

revision = "a842b905e671"
down_revision = "fb1b47482acd"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("users", sa.Column("role", sa.String(16), nullable=False, server_default="user"))
    op.create_table(
        "access_requests",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("first_name", sa.String(50), nullable=False),
        sa.Column("last_name", sa.String(50), nullable=False),
        sa.Column("email", sa.String(320), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True
        ),
    )
    op.create_index("ix_access_requests_email", "access_requests", ["email"], unique=True)


def downgrade():
    op.drop_table("access_requests")
    with op.batch_alter_table("users") as batch:
        batch.drop_column("role")
