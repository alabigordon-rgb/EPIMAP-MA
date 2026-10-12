"""Désactivation des comptes et identifiants non réutilisables après suppression."""

import sqlalchemy as sa
from alembic import op

revision = "c7d291a64e80"
down_revision = "3b8f1d6c2a57"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "users", sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true())
    )
    if op.get_bind().dialect.name == "sqlite":
        # Empêche un ancien JWT de désigner un nouveau compte réutilisant le même id.
        # Alembic ouvre sa propre connexion SQLite (contraintes FK désactivées).
        for table in ("users", "access_requests"):
            with op.batch_alter_table(
                table, recreate="always", table_kwargs={"sqlite_autoincrement": True}
            ):
                pass


def downgrade():
    with op.batch_alter_table("users") as batch:
        batch.drop_column("is_active")
