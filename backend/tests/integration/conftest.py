"""Run persistence tests against a throwaway PostgreSQL in Docker."""

from collections.abc import Iterator
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import Engine
from testcontainers.community.postgres import PostgresContainer

from main import create_app
from repositories.database import create_db_engine

BACKEND_DIR = Path(__file__).resolve().parents[2]


def pytest_collection_modifyitems(items: list[pytest.Item]) -> None:
    """Mark every test in this directory as an integration test.

    Args:
        items: Collected tests, updated in place.
    """
    for item in items:
        if Path(item.path).is_relative_to(Path(__file__).parent):
            item.add_marker(marker=pytest.mark.integration)


@pytest.fixture(scope="session")
def database_url() -> Iterator[str]:
    """Start one PostgreSQL container for the test session.

    Session-scoped because starting a container takes seconds; each test still gets
    a freshly migrated schema from the ``engine`` fixture.
    """
    with PostgresContainer(
        image="postgres:17-alpine",
        driver="psycopg",
    ) as postgres:
        yield postgres.get_connection_url()


@pytest.fixture
def alembic_config(database_url: str) -> Config:
    """Alembic config pointed at the test database."""
    config = Config(file_=BACKEND_DIR / "alembic.ini")
    config.set_main_option(
        name="sqlalchemy.url",
        value=database_url.replace("%", "%%"),
    )
    return config


@pytest.fixture
def engine(
    alembic_config: Config,
    database_url: str,
) -> Iterator[Engine]:
    """Migrate an empty database to head, and back to empty after the test."""
    command.upgrade(
        config=alembic_config,
        revision="head",
    )
    engine = create_db_engine(database_url=database_url)
    try:
        yield engine
    finally:
        engine.dispose()
        command.downgrade(
            config=alembic_config,
            revision="base",
        )


@pytest.fixture
def client(
    engine: Engine,
    database_url: str,
    tmp_path: Path,
) -> Iterator[TestClient]:
    """A client of the whole app on the migrated test database."""
    app = create_app(
        frontend_export=tmp_path,
        database_url=database_url,
    )
    with TestClient(app=app) as test_client:
        yield test_client
