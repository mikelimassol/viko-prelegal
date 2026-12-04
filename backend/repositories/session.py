"""Read and write rows in the sessions table."""

from datetime import datetime

from sqlalchemy import (
    delete,
    select,
)
from sqlalchemy.orm import Session

from repositories.models import (
    User,
    UserSession,
)


def create_session(
    session: Session,
    user_id: int,
    token_hash: str,
    expires_at: datetime,
) -> UserSession:
    """Insert a sign-in session and flush it.

    Args:
        session: Session whose transaction the insert joins.
        user_id: The signed-in user.
        token_hash: SHA-256 hex digest of the cookie token.
        expires_at: When the session stops being accepted.

    Returns:
        The persisted session.
    """
    user_session = UserSession(
        user_id=user_id,
        token_hash=token_hash,
        expires_at=expires_at,
    )
    session.add(instance=user_session)
    session.flush()
    return user_session


def get_user_by_token_hash(
    session: Session,
    token_hash: str,
    now: datetime,
) -> User | None:
    """Find the user of an unexpired session.

    Args:
        session: Session to query with.
        token_hash: SHA-256 hex digest of the cookie token.
        now: The current time; sessions that expired by then are ignored.

    Returns:
        The signed-in user, or None if no unexpired session has this hash.
    """
    return session.scalars(
        statement=select(User)
        .join(target=UserSession)
        .where(
            UserSession.token_hash == token_hash,
            UserSession.expires_at > now,
        )
    ).one_or_none()


def delete_session(
    session: Session,
    token_hash: str,
) -> None:
    """Delete the session with this token hash, if there is one.

    Args:
        session: Session whose transaction the delete joins.
        token_hash: SHA-256 hex digest of the cookie token.
    """
    session.execute(
        statement=delete(table=UserSession).where(UserSession.token_hash == token_hash)
    )


def delete_expired_sessions(
    session: Session,
    user_id: int,
    now: datetime,
) -> None:
    """Delete a user's sessions that have expired.

    Args:
        session: Session whose transaction the delete joins.
        user_id: The user whose sessions to tidy up.
        now: The current time.
    """
    session.execute(
        statement=delete(table=UserSession).where(
            UserSession.user_id == user_id,
            UserSession.expires_at <= now,
        )
    )
