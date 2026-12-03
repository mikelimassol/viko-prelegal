"""Persist and read users through the repository on PostgreSQL."""

from datetime import datetime
from pathlib import Path

import pytest
from fastapi import (
    APIRouter,
    FastAPI,
)
from fastapi.testclient import TestClient
from sqlalchemy import Engine
from sqlalchemy.exc import IntegrityError

from api.dependencies import DbSession
from main import create_app
from repositories.database import session_scope
from repositories.models import User
from repositories.user import (
    create_user,
    get_user_by_email,
)


def test_created_user_is_found_by_email(engine: Engine) -> None:
    with session_scope(engine=engine) as session:
        created_id = create_user(
            session=session,
            email="ada@example.com",
            name="Ada Lovelace",
        ).id
    with session_scope(engine=engine) as session:
        found = get_user_by_email(
            session=session,
            email="ada@example.com",
        )
        assert found is not None
        assert found.id == created_id
        assert found.name == "Ada Lovelace"
        assert found.password_hash is None
        assert isinstance(found.created_at, datetime)
        assert found.created_at.tzinfo is not None


def test_unknown_email_is_not_found(engine: Engine) -> None:
    with session_scope(engine=engine) as session:
        assert (
            get_user_by_email(
                session=session,
                email="nobody@example.com",
            )
            is None
        )


def test_duplicate_email_is_rejected(engine: Engine) -> None:
    with session_scope(engine=engine) as session:
        create_user(
            session=session,
            email="ada@example.com",
            name="Ada",
        )
    with (
        pytest.raises(
            expected_exception=IntegrityError,
            match="uq_users_email",
        ),
        session_scope(engine=engine) as session,
    ):
        create_user(
            session=session,
            email="ada@example.com",
            name="Another Ada",
        )


def test_failed_transaction_rolls_back(engine: Engine) -> None:
    with (
        pytest.raises(expected_exception=RuntimeError),
        session_scope(engine=engine) as session,
    ):
        create_user(
            session=session,
            email="ada@example.com",
            name="Ada",
        )
        raise RuntimeError("abort")
    with session_scope(engine=engine) as session:
        assert (
            get_user_by_email(
                session=session,
                email="ada@example.com",
            )
            is None
        )


def _app_with_route(
    database_url: str,
    frontend_export: Path,
    router: APIRouter,
) -> FastAPI:
    """Build the app with test-only routes placed ahead of the frontend mount.

    Args:
        database_url: URL of the migrated test database.
        frontend_export: Directory to serve as the frontend.
        router: Routes to add.

    Returns:
        The app.
    """
    app = create_app(
        frontend_export=frontend_export,
        database_url=database_url,
    )
    # include_router would append after the "/" mount, which would then match first.
    app.router.routes[0:0] = router.routes
    return app


def test_request_session_commits_before_the_response(
    engine: Engine,
    database_url: str,
    tmp_path: Path,
) -> None:
    router = APIRouter()

    @router.post(path="/test-users")
    def add_user(session: DbSession) -> dict[str, int]:
        """Create a user through the request-scoped session."""
        user = create_user(
            session=session,
            email="grace@example.com",
            name="Grace Hopper",
        )
        return {"id": user.id}

    app = _app_with_route(
        database_url=database_url,
        frontend_export=tmp_path,
        router=router,
    )
    with TestClient(app=app) as client:
        response = client.post(url="/test-users")
    assert response.status_code == 200
    with session_scope(engine=engine) as session:
        user = get_user_by_email(
            session=session,
            email="grace@example.com",
        )
        assert user is not None
        assert user.id == response.json()["id"]


def test_failed_commit_is_reported_to_the_client(
    engine: Engine,
    database_url: str,
    tmp_path: Path,
) -> None:
    with session_scope(engine=engine) as session:
        create_user(
            session=session,
            email="grace@example.com",
            name="Grace Hopper",
        )
    router = APIRouter()

    @router.post(path="/test-users")
    def add_duplicate(session: DbSession) -> dict[str, str]:
        """Stage a duplicate user that only fails when the session commits."""
        session.add(
            instance=User(
                email="grace@example.com",
                name="Second Grace",
            )
        )
        return {"status": "created"}

    app = _app_with_route(
        database_url=database_url,
        frontend_export=tmp_path,
        router=router,
    )
    with TestClient(
        app=app,
        raise_server_exceptions=False,
    ) as client:
        response = client.post(url="/test-users")
    assert response.status_code == 500
