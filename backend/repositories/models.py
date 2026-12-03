"""SQLAlchemy mapped models and the declarative base shared with Alembic."""

from datetime import datetime

from sqlalchemy import (
    DateTime,
    Identity,
    MetaData,
    String,
    func,
)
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
