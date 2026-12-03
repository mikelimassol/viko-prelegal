"""Create the users table.

Revision ID: 64b3dcad2f74
Revises:
Create Date: 2026-12-03 15:45:32.713041

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "64b3dcad2f74"
down_revision: str | Sequence[str] | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Create users with a unique email."""
    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), sa.Identity(always=False), nullable=False),
        sa.Column("email", sa.String(length=320), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("password_hash", sa.String(length=255), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text(text="now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id", name=op.f(name="pk_users")),
        sa.UniqueConstraint("email", name=op.f(name="uq_users_email")),
    )


def downgrade() -> None:
    """Drop users and every row in it."""
    op.drop_table(table_name="users")
