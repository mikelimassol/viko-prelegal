"""Values and builders shared by the backend tests."""

import json

from services.documents import documents

# The engine connects lazily and the API routes under test never open a session,
# so no PostgreSQL server is needed.
UNUSED_DATABASE_URL = "postgresql+psycopg://unused:unused@127.0.0.1:1/unused"

NDA = "mutual-nda"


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
