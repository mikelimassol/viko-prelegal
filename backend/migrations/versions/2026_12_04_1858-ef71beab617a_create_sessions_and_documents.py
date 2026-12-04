"""Create the sessions and documents tables.

Revision ID: ef71beab617a
Revises: 64b3dcad2f74
Create Date: 2026-12-04 18:58:28.884124

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "ef71beab617a"
down_revision: str | Sequence[str] | None = "64b3dcad2f74"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Create sessions and documents, both deleted with their user."""
    op.create_table(
        "documents",
        sa.Column("id", sa.Integer(), sa.Identity(always=False), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("document_type", sa.String(length=100), nullable=False),
        sa.Column(
            "answers",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text(text="'{}'::jsonb"),
            nullable=False,
        ),
        sa.Column(
            "messages",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text(text="'[]'::jsonb"),
            nullable=False,
        ),
        sa.Column("created_on", sa.Date(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text(text="now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text(text="now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            columns=["user_id"],
            refcolumns=["users.id"],
            name=op.f(name="fk_documents_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f(name="pk_documents")),
    )
    op.create_index(
        index_name=op.f(name="ix_documents_user_id"),
        table_name="documents",
        columns=["user_id"],
        unique=False,
    )
    op.create_table(
        "sessions",
        sa.Column("id", sa.Integer(), sa.Identity(always=False), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text(text="now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            columns=["user_id"],
            refcolumns=["users.id"],
            name=op.f(name="fk_sessions_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f(name="pk_sessions")),
        sa.UniqueConstraint("token_hash", name=op.f(name="uq_sessions_token_hash")),
    )
    op.create_index(
        index_name=op.f(name="ix_sessions_user_id"),
        table_name="sessions",
        columns=["user_id"],
        unique=False,
    )


def downgrade() -> None:
    """Drop sessions and documents and every row in them."""
    op.drop_index(
        index_name=op.f(name="ix_sessions_user_id"),
        table_name="sessions",
    )
    op.drop_table(table_name="sessions")
    op.drop_index(
        index_name=op.f(name="ix_documents_user_id"),
        table_name="documents",
    )
    op.drop_table(table_name="documents")
