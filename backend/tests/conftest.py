"""Helpers shared by the NDA chat tests: field values, canned answers, an API key."""

import json

import pytest

from services import nda

NO_UPDATES = dict.fromkeys(nda.NdaUpdates.model_fields)
BLANK_VALUES = dict.fromkeys(nda.NdaFields.model_fields, "")


def turn_json(
    reply: str = "Who is the other party?",
    **updates: str,
) -> str:
    """Write an LLM answer in the ChatTurn shape, changing only the given fields."""
    return json.dumps(
        obj={
            "reply": reply,
            "updates": {**NO_UPDATES, **updates},
        },
    )


@pytest.fixture
def api_key(monkeypatch: pytest.MonkeyPatch) -> None:
    """Set a fake OpenAI key, whatever the developer's .env holds."""
    monkeypatch.setenv(
        name="OPENAI_API_KEY",
        value="test-key",
    )
