"""Read and write rows in the users table."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from repositories.models import User


def create_user(
    session: Session,
    email: str,
    name: str,
    password_hash: str | None = None,
) -> User:
    """Insert a user and flush it, loading its generated id and created_at.

    Args:
        session: Session whose transaction the insert joins.
        email: Unique sign-in address.
        name: Display name.
        password_hash: Encoded password hash, or None if no password is set yet.

    Returns:
        The persisted user, including its id and created_at.

    Raises:
        sqlalchemy.exc.IntegrityError: If a user with the same email already exists.
    """
    user = User(
        email=email,
        name=name,
        password_hash=password_hash,
    )
    session.add(instance=user)
    session.flush()
    return user


def get_user_by_email(
    session: Session,
    email: str,
) -> User | None:
    """Find a user by exact email.

    Args:
        session: Session to query with.
        email: Sign-in address to look up.

    Returns:
        The matching user, or None if there is none.
    """
    return session.scalars(
        statement=select(User).where(User.email == email)
    ).one_or_none()
