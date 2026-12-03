"""Provide a FastAPI client with a stand-in frontend export and no database."""

from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from main import create_app

# The engine connects lazily and the API routes under test never open a session,
# so no PostgreSQL server is needed.
UNUSED_DATABASE_URL = "postgresql+psycopg://unused:unused@127.0.0.1:1/unused"


@pytest.fixture
def frontend_export(tmp_path: Path) -> Path:
    """Write a minimal static export with the pages FastAPI must serve."""
    out = tmp_path / "out"
    (out / "login").mkdir(parents=True)
    (out / "index.html").write_text(data="<h1>Home</h1>")
    (out / "login" / "index.html").write_text(data="<h1>Sign in</h1>")
    (out / "404.html").write_text(data="<h1>Page not found</h1>")
    return out


@pytest.fixture
def app(frontend_export: Path) -> FastAPI:
    return create_app(
        frontend_export=frontend_export,
        database_url=UNUSED_DATABASE_URL,
    )


@pytest.fixture
def client(app: FastAPI) -> Iterator[TestClient]:
    with TestClient(app=app) as test_client:
        yield test_client
