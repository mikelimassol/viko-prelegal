"""SQLAlchemy mapped models and the declarative base shared with Alembic."""

from datetime import (
    date,
    datetime,
)
from typing import Any

from sqlalchemy import (
    Date,
    DateTime,
    ForeignKey,
    Identity,
    MetaData,
    String,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import (
    DeclarativeBase,
    Mapped,
    mapped_column,
)

# Stable constraint names so Alembic autogenerate can detect and rename them.
NAMING_CONVENTION = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}


class Base(DeclarativeBase):
    """Declarative base whose metadata names every constraint."""

    metadata = MetaData(naming_convention=NAMING_CONVENTION)


class User(Base):
    """A person who can sign in to Prelegal.

    Attributes:
        id: Surrogate primary key.
        email: Unique sign-in address.
        name: Display name.
        password_hash: Encoded password hash, or None until a password is set.
        created_at: When the row was inserted, set by the database.
    """

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(
        Identity(),
        primary_key=True,
    )
    email: Mapped[str] = mapped_column(
        String(length=320),
        unique=True,
    )
    name: Mapped[str] = mapped_column(String(length=200))
    password_hash: Mapped[str | None] = mapped_column(String(length=255))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
    )


class UserSession(Base):
    """A signed-in browser, identified by the hash of its session cookie.

    Named UserSession so it does not clash with SQLAlchemy's Session.

    Attributes:
        id: Surrogate primary key.
        user_id: The signed-in user; the session goes when the user does.
        token_hash: SHA-256 hex digest of the cookie token. The token itself is never
            stored, so a database leak does not leak live sessions.
        expires_at: When the session stops being accepted.
        created_at: When the user signed in, set by the database.
    """

    __tablename__ = "sessions"

    id: Mapped[int] = mapped_column(
        Identity(),
        primary_key=True,
    )
    user_id: Mapped[int] = mapped_column(
        ForeignKey(
            column="users.id",
            ondelete="CASCADE",
        ),
        index=True,
    )
    token_hash: Mapped[str] = mapped_column(
        String(length=64),
        unique=True,
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
    )


class Document(Base):
    """A document a user is drafting, saved as they go.

    Attributes:
        id: Surrogate primary key.
        user_id: The owner; their documents go when they do.
        document_type: Id of the document in documents.json, such as "mutual-nda".
        answers: Every value the user has given, by field id, for any document type.
        messages: The chat conversation, as the app shows it.
        created_on: The user's local date when the draft was started. Fields that
            default to "today" use it, so they do not change when the draft is reopened.
        created_at: When the row was inserted, set by the database.
        updated_at: When the draft last changed, set by the database.
    """

    __tablename__ = "documents"

    id: Mapped[int] = mapped_column(
        Identity(),
        primary_key=True,
    )
    user_id: Mapped[int] = mapped_column(
        ForeignKey(
            column="users.id",
            ondelete="CASCADE",
        ),
        index=True,
    )
    document_type: Mapped[str] = mapped_column(String(length=100))
    answers: Mapped[dict[str, str]] = mapped_column(
        JSONB,
        server_default=text(text="'{}'::jsonb"),
    )
    messages: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB,
        server_default=text(text="'[]'::jsonb"),
    )
    created_on: Mapped[date] = mapped_column(Date)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
    )
