"""Create the PostgreSQL engine and open transactional sessions."""

from collections.abc import Iterator
from contextlib import contextmanager

from sqlalchemy import (
    Engine,
    create_engine,
)
from sqlalchemy.orm import Session


def create_db_engine(database_url: str) -> Engine:
    """Create an engine for the application database.

    The engine connects lazily, so creating it does not require the database to be up.

    Args:
        database_url: SQLAlchemy URL, such as ``postgresql+psycopg://user:password@db:5432/prelegal``.

    Returns:
        An engine that checks pooled connections before reusing them.
    """
    return create_engine(
        url=database_url,
        pool_pre_ping=True,
    )


@contextmanager
def session_scope(engine: Engine) -> Iterator[Session]:
    """Open a session for one transaction.

    Args:
        engine: Engine connected to the application database.

    Yields:
        The session. The transaction commits on normal exit or rolls back on an
        exception. The session closes in either case.
    """
    with Session(bind=engine) as session, session.begin():
        yield session
