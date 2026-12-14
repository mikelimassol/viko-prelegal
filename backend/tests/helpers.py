"""Values and builders shared by the backend tests."""

import json
from typing import Any

from fastapi.testclient import TestClient

from services.catalog import documents
from services.models import Account

# The engine connects lazily and the API routes under test never open a session,
# so no PostgreSQL server is needed.
UNUSED_DATABASE_URL = "postgresql+psycopg://unused:unused@127.0.0.1:1/unused"

NDA = "mutual-nda"

ACCOUNT = Account(
    id=1,
    name="Ada Lovelace",
    email="ada@example.com",
)

PASSWORD = "correct horse battery"


class FakeClock:
    """A clock that tests move by hand.

    Attributes:
        now: The time it reads, in seconds.
    """

    def __init__(self) -> None:
        """Start at an arbitrary time."""
        self.now = 1000.0

    def __call__(self) -> float:
        """Read the clock.

        Returns:
            The current fake time.
        """
        return self.now


def blank_values(document_id: str = NDA) -> dict[str, str]:
    """Give every field of a document an empty value.

    Args:
        document_id: The document.

    Returns:
        Field id to empty string.
    """
    return {field.id: "" for field in documents()[document_id].fields}


def turn_json(
    reply: str = "Who is the other party?",
    chosen: str | None = None,
    drafting: str | None = NDA,
    asking: str | None = None,
    **updates: str,
) -> str:
    """Write an LLM answer in the shape of the turn schema.

    Args:
        reply: The assistant's message.
        chosen: The document the assistant chose in this turn, if any.
        drafting: The document the turn is about, which decides the update fields;
            None for a turn before a document is chosen, which has no updates.
        asking: The field the reply asks about, for a turn about a document.
        **updates: Fields to change; every other field is null.

    Returns:
        The answer as the JSON string the LLM would return.
    """
    answer: dict[str, object] = {
        "reply": reply,
        "document": chosen,
    }
    if drafting is not None:
        answer["asking"] = asking
        answer["updates"] = {
            **dict.fromkeys(blank_values(document_id=drafting)),
            **updates,
        }
    return json.dumps(obj=answer)


def sign_up(
    client: TestClient,
    email: str = "ada@example.com",
    name: str = "Ada Lovelace",
) -> dict[str, Any]:
    """Create an account through the API, leaving the client signed in.

    Args:
        client: The client, which keeps the session cookie.
        email: The account's email.
        name: The account's name.

    Returns:
        The account the API returned.
    """
    response = client.post(
        url="/api/auth/sign-up",
        json={"name": name, "email": email, "password": PASSWORD},
    )
    assert response.status_code == 201, response.text
    return response.json()


def create_draft(
    client: TestClient,
    document_type: str = NDA,
) -> dict[str, Any]:
    """Start a draft through the API as the signed-in user.

    Args:
        client: A signed-in client.
        document_type: The document to draft.

    Returns:
        The draft the API returned.
    """
    response = client.post(
        url="/api/documents",
        json={"documentType": document_type, "createdOn": "2026-12-04"},
    )
    assert response.status_code == 201, response.text
    return response.json()
