"""Provide a FastAPI client with a stand-in frontend export and no database."""

from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from api.dependencies import get_current_account
from main import create_app
from tests.helpers import (
    ACCOUNT,
    UNUSED_DATABASE_URL,
)


@pytest.fixture
def frontend_export(tmp_path: Path) -> Path:
    """Write a minimal static export with the pages FastAPI must serve."""
    out = tmp_path / "out"
    for page, heading in (
        ("login", "Sign in"),
        ("signup", "Create your account"),
        ("documents", "Your documents"),
    ):
        (out / page).mkdir(parents=True)
        (out / page / "index.html").write_text(data=f"<h1>{heading}</h1>")
    (out / "index.html").write_text(data="<h1>Home</h1>")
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


@pytest.fixture
def signed_in(app: FastAPI) -> Iterator[None]:
    """Treat every request as coming from ``ACCOUNT``, without a database."""
    app.dependency_overrides[get_current_account] = lambda: ACCOUNT
    try:
        yield
    finally:
        app.dependency_overrides.pop(get_current_account)
