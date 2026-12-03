"""FastAPI dependencies shared by API routes."""

from collections.abc import Iterator
from typing import Annotated

from fastapi import (
    Depends,
    Request,
)
from sqlalchemy.orm import Session

from repositories.database import session_scope


def get_session(request: Request) -> Iterator[Session]:
    """Provide a database session for one request.

    Args:
        request: Incoming request whose app state holds the engine.

    Yields:
        A session whose transaction commits after the route returns, or rolls back
        if it raises.
    """
    with session_scope(engine=request.app.state.engine) as session:
        yield session


# scope="function" commits before the response is sent, so a failed commit is
# reported to the client instead of after it has already seen a success.
DbSession = Annotated[
    Session,
    Depends(
        dependency=get_session,
        scope="function",
    ),
]
