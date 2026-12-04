"""Values and builders shared by the backend tests."""

import json

from services.models import (
    NdaFields,
    NdaUpdates,
)

# The engine connects lazily and the API routes under test never open a session,
# so no PostgreSQL server is needed.
UNUSED_DATABASE_URL = "postgresql+psycopg://unused:unused@127.0.0.1:1/unused"

NO_UPDATES = dict.fromkeys(NdaUpdates.model_fields)
BLANK_VALUES = dict.fromkeys(NdaFields.model_fields, "")


def turn_json(
    reply: str = "Who is the other party?",
    **updates: str,
) -> str:
    """Write an LLM answer in the ChatTurn shape.

    Args:
        reply: The assistant's message.
        **updates: Fields to change; every other field is null.

    Returns:
        The answer as the JSON string the LLM would return.
    """
    return json.dumps(
        obj={
            "reply": reply,
            "updates": {**NO_UPDATES, **updates},
        },
    )
