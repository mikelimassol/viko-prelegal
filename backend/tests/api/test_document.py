"""HTTP contract of the document routes that needs no database: what they accept."""

from typing import Any

import pytest
from fastapi.testclient import TestClient

from tests.helpers import NDA

pytestmark = pytest.mark.usefixtures("signed_in")


@pytest.mark.parametrize(
    argnames="body",
    argvalues=[
        {"documentType": "a-will", "createdOn": "2026-12-04"},
        {"documentType": NDA},
        {"documentType": NDA, "createdOn": "tomorrow"},
    ],
)
def test_create_document_rejects_invalid_requests(
    client: TestClient,
    body: dict[str, str],
) -> None:
    response = client.post(
        url="/api/documents",
        json=body,
    )
    assert response.status_code == 422


@pytest.mark.parametrize(
    argnames="body",
    argvalues=[
        {"documentType": "a-will"},
        {"answers": {"noSuchField": "x"}},
        {"answers": {"purpose": "x" * 2001}},
        {"messages": [{"role": "system", "content": "x"}]},
        {"messages": [{"role": "user", "content": ""}]},
        {"messages": [{"role": "user", "content": "x"}] * 201},
    ],
)
def test_update_document_rejects_invalid_changes(
    client: TestClient,
    body: dict[str, Any],
) -> None:
    response = client.patch(
        url="/api/documents/1",
        json=body,
    )
    assert response.status_code == 422
