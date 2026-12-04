"""HTTP contract of the auth routes that needs no database: who may call the API,
what sign-up accepts, rate limits and the session cookie."""

from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from api.dependencies import SESSION_COOKIE
from services.rate_limit import SlidingWindowLimiter
from tests.helpers import NDA

PROTECTED: list[tuple[str, str, dict[str, Any] | None]] = [
    ("GET", "/api/auth/me", None),
    ("GET", "/api/documents", None),
    ("POST", "/api/documents", {"documentType": NDA, "createdOn": "2026-12-04"}),
    ("GET", "/api/documents/1", None),
    ("PATCH", "/api/documents/1", {"answers": {}}),
    ("DELETE", "/api/documents/1", None),
    (
        "POST",
        "/api/chat",
        {
            "messages": [{"role": "user", "content": "Hi"}],
            "document": None,
            "answers": {},
            "today": "2026-12-04",
        },
    ),
]


@pytest.mark.parametrize(
    argnames=("method", "path", "body"),
    argvalues=PROTECTED,
)
def test_routes_need_a_signed_in_user(
    client: TestClient,
    method: str,
    path: str,
    body: dict[str, Any] | None,
) -> None:
    response = client.request(
        method=method,
        url=path,
        json=body,
    )
    assert response.status_code == 401
    assert response.json() == {"detail": "Sign in to continue."}


def test_me_returns_the_signed_in_account(
    client: TestClient,
    signed_in: None,
) -> None:
    response = client.get(url="/api/auth/me")
    assert response.status_code == 200
    assert response.json() == {
        "id": 1,
        "name": "Ada Lovelace",
        "email": "ada@example.com",
    }


@pytest.mark.parametrize(
    argnames="body",
    argvalues=[
        {"name": "Ada", "email": "ada@example.com", "password": "short"},
        {"name": "Ada", "email": "ada@example.com", "password": "x" * 129},
        {"name": "Ada", "email": "not-an-email", "password": "long enough"},
        {"name": "   ", "email": "ada@example.com", "password": "long enough"},
        {"email": "ada@example.com", "password": "long enough"},
    ],
)
def test_sign_up_rejects_invalid_details(
    client: TestClient,
    body: dict[str, str],
) -> None:
    response = client.post(
        url="/api/auth/sign-up",
        json=body,
    )
    assert response.status_code == 422


def test_sign_out_without_a_session_clears_the_cookie(client: TestClient) -> None:
    response = client.post(url="/api/auth/sign-out")
    assert response.status_code == 204
    cookie = response.headers["set-cookie"]
    assert cookie.startswith(f"{SESSION_COOKIE}=")
    assert "Max-Age=0" in cookie


def _full(app: FastAPI, name: str, key: str) -> None:
    """Replace one of the app's limiters with one that has used up ``key``.

    Args:
        app: The app.
        name: The limiter's attribute on the app state.
        key: The key to use up.
    """
    limiter = SlidingWindowLimiter(
        limit=1,
        window=60,
    )
    limiter.acquire(key=key)
    setattr(app.state, name, limiter)


def test_sign_in_is_refused_after_too_many_failures_for_the_email(
    app: FastAPI,
    client: TestClient,
) -> None:
    _full(
        app=app,
        name="auth_limiter",
        key="sign-in-failed:ada@example.com",
    )
    response = client.post(
        url="/api/auth/sign-in",
        json={"email": " ADA@example.com", "password": "anything"},
    )
    assert response.status_code == 429
    assert int(response.headers["retry-after"]) > 0


def test_sign_in_is_limited_per_client_address(
    app: FastAPI,
    client: TestClient,
) -> None:
    _full(
        app=app,
        name="address_limiter",
        key="sign-in:testclient",
    )
    response = client.post(
        url="/api/auth/sign-in",
        json={"email": "grace@example.com", "password": "anything"},
    )
    assert response.status_code == 429


def test_sign_up_is_limited_per_client_address(
    app: FastAPI,
    client: TestClient,
) -> None:
    _full(
        app=app,
        name="auth_limiter",
        key="sign-up:testclient",
    )
    response = client.post(
        url="/api/auth/sign-up",
        json={"name": "Ada", "email": "ada@example.com", "password": "long enough"},
    )
    assert response.status_code == 429
