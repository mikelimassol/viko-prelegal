"""HTTP contract for health, static frontend serving, unknown API paths and CORS."""

import re
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from main import create_app
from tests.helpers import UNUSED_DATABASE_URL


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


def test_cors_is_off_unless_configured(client: TestClient) -> None:
    response = client.options(
        url="/api/chat",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert "access-control-allow-origin" not in response.headers


def test_cors_allows_configured_dev_origin(
    monkeypatch: pytest.MonkeyPatch,
    frontend_export: Path,
) -> None:
    monkeypatch.setenv(
        name="CORS_ORIGINS",
        value="http://localhost:5173, http://localhost:3000",
    )
    app = create_app(
        frontend_export=frontend_export,
        database_url=UNUSED_DATABASE_URL,
    )
    with TestClient(app=app) as client:
        response = client.options(
            url="/api/chat",
            headers={
                "Origin": "http://localhost:3000",
                "Access-Control-Request-Method": "POST",
            },
        )
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"


def test_every_api_name_is_camel_case(app: FastAPI) -> None:
    openapi = app.openapi()
    names = {
        f"{name}.{prop}"
        for name, schema in openapi["components"]["schemas"].items()
        for prop in schema.get("properties", {})
    } | {
        f"{path} {method}.{parameter['name']}"
        for path, operations in openapi["paths"].items()
        for method, operation in operations.items()
        for parameter in operation.get("parameters", [])
    }
    assert names
    assert not {
        name
        for name in names
        if not re.fullmatch(
            pattern=r"[a-z][a-zA-Z0-9]*",
            string=name.rsplit(".", maxsplit=1)[1],
        )
    }


def test_cors_refuses_any_origin_with_credentials(
    monkeypatch: pytest.MonkeyPatch,
    frontend_export: Path,
) -> None:
    monkeypatch.setenv(
        name="CORS_ORIGINS",
        value="*",
    )
    with pytest.raises(
        expected_exception=ValueError,
        match="not '\\*'",
    ):
        create_app(
            frontend_export=frontend_export,
            database_url=UNUSED_DATABASE_URL,
        )
