"""HTTP contract for health, static frontend serving and unknown API paths."""

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from main import create_app


def test_health_reports_ok(client: TestClient) -> None:
    response = client.get(url="/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


@pytest.mark.parametrize(
    argnames=("path", "body"),
    argvalues=[
        ("/", "<h1>Home</h1>"),
        ("/login/", "<h1>Sign in</h1>"),
    ],
)
def test_serves_exported_pages(
    client: TestClient,
    path: str,
    body: str,
) -> None:
    response = client.get(url=path)
    assert response.status_code == 200
    assert response.text == body


def test_login_without_trailing_slash_redirects_to_the_page(client: TestClient) -> None:
    response = client.get(
        url="/login",
        follow_redirects=False,
    )
    assert response.status_code == 307
    assert response.headers["location"].endswith("/login/")


def test_unknown_page_serves_the_frontend_404(client: TestClient) -> None:
    response = client.get(url="/no-such-page/")
    assert response.status_code == 404
    assert response.text == "<h1>Page not found</h1>"


@pytest.mark.parametrize(
    argnames=("method", "path"),
    argvalues=[
        ("GET", "/api/no-such-route"),
        ("POST", "/api/no-such-route"),
        ("DELETE", "/api/no-such-route"),
        ("GET", "/api"),
    ],
)
def test_unknown_api_path_returns_json_404(
    client: TestClient,
    method: str,
    path: str,
) -> None:
    response = client.request(
        method=method,
        url=path,
    )
    assert response.status_code == 404
    assert response.json()["detail"].startswith("No API route for /api")


def test_requires_a_database_url(
    monkeypatch: pytest.MonkeyPatch,
    frontend_export: Path,
) -> None:
    monkeypatch.delenv(
        name="DATABASE_URL",
        raising=False,
    )
    with pytest.raises(KeyError):
        create_app(frontend_export=frontend_export)
