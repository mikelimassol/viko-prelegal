"""NDA chat service: prompt, validation of model output and error handling."""

import json
from datetime import date
from types import SimpleNamespace

import pytest

from services import nda
from services.exceptions import (
    ChatFailedError,
    ChatUnavailableError,
)
from services.models import (
    MAX_FIELD_LENGTH,
    ChatResult,
    ChatTurn,
    Message,
    NdaFields,
    NdaUpdates,
)
from tests.helpers import (
    BLANK_VALUES,
    NO_UPDATES,
    turn_json,
)

TODAY = date(
    year=2026,
    month=12,
    day=3,
)
CONVERSATION = [
    Message(
        role="assistant",
        content="What is the NDA for?",
    ),
    Message(
        role="user",
        content="Acme and Globex",
    ),
]


def _chat() -> ChatResult:
    """Run one chat turn on a blank NDA."""
    return nda.chat(
        messages=CONVERSATION,
        values=NdaFields(**BLANK_VALUES),
        today=TODAY,
    )


def _answer_with(
    monkeypatch: pytest.MonkeyPatch,
    content: str,
) -> None:
    """Make the stubbed LLM return the given content."""
    monkeypatch.setattr(
        target=nda,
        name="_complete",
        value=lambda *, messages: content,
    )


def test_every_update_field_is_required_for_strict_structured_outputs() -> None:
    schema = ChatTurn.model_json_schema()
    updates = schema["$defs"]["NdaUpdates"]
    assert set(updates["required"]) == set(updates["properties"])
    assert set(schema["required"]) == {"reply", "updates"}


def test_update_fields_match_document_fields() -> None:
    assert list(NdaUpdates.model_fields) == list(NdaFields.model_fields)


def test_prompt_includes_today_current_values_and_required_fields() -> None:
    prompt = nda.build_system_prompt(
        values=NdaFields(**{**BLANK_VALUES, "party1Name": "Jane Doe"}),
        today=TODAY,
    )
    assert "Today is 2026-12-03." in prompt
    assert '"party1Name": "Jane Doe"' in prompt
    for field in nda.REQUIRED_FIELDS:
        assert field in prompt


def test_sanitize_keeps_valid_changes_and_strips_whitespace() -> None:
    updates = NdaUpdates.model_validate(
        obj={
            **NO_UPDATES,
            "party1Name": "  Jane Doe ",
            "effectiveDate": "2026-12-03",
            "mndaTerm": "open",
            "mndaTermYears": "2",
        },
    )
    assert nda.sanitize(updates=updates) == {
        "party1Name": "Jane Doe",
        "effectiveDate": "2026-12-03",
        "mndaTerm": "open",
        "mndaTermYears": "2",
    }


@pytest.mark.parametrize(
    argnames=("field", "value"),
    argvalues=[
        ("party2Name", ""),
        ("party2Name", "   "),
        ("modifications", "x" * (MAX_FIELD_LENGTH + 1)),
        ("effectiveDate", "December 3, 2026"),
        ("effectiveDate", "2026-02-30"),
        ("effectiveDate", "20261203"),
        ("mndaTermYears", "0"),
        ("mndaTermYears", "100"),
        ("confidentialityTermYears", "two"),
    ],
)
def test_sanitize_drops_invalid_or_blank_values(
    field: str,
    value: str,
) -> None:
    updates = NdaUpdates.model_validate(obj={**NO_UPDATES, field: value})
    assert nda.sanitize(updates=updates) == {}


def test_chat_returns_reply_and_valid_updates(
    monkeypatch: pytest.MonkeyPatch,
    api_key: None,
) -> None:
    prompts: list[list[Message]] = []

    def fake_complete(*, messages: list[Message]) -> str:
        prompts.append(messages)
        return turn_json(
            reply=" Got it. ",
            party1Company="Acme",
            mndaTermYears="zero",
        )

    monkeypatch.setattr(
        target=nda,
        name="_complete",
        value=fake_complete,
    )
    assert _chat() == ChatResult(
        reply="Got it.",
        updates={"party1Company": "Acme"},
    )
    [messages] = prompts
    assert messages[0]["role"] == "system"
    assert messages[1:] == [
        {"role": "assistant", "content": "What is the NDA for?"},
        {"role": "user", "content": "Acme and Globex"},
    ]


def test_chat_without_api_key_is_unavailable(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv(
        name="OPENAI_API_KEY",
        raising=False,
    )
    with pytest.raises(ChatUnavailableError):
        _chat()


def test_chat_with_empty_api_key_is_unavailable(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv(
        name="OPENAI_API_KEY",
        value="",
    )
    with pytest.raises(ChatUnavailableError):
        _chat()


@pytest.mark.parametrize(
    argnames="content",
    argvalues=[
        "not json",
        json.dumps(obj={"reply": "Hi"}),
        turn_json(reply="  "),
    ],
)
def test_chat_rejects_unusable_answers(
    monkeypatch: pytest.MonkeyPatch,
    api_key: None,
    content: str,
) -> None:
    _answer_with(
        monkeypatch=monkeypatch,
        content=content,
    )
    with pytest.raises(ChatFailedError):
        _chat()


def test_complete_wraps_provider_errors(monkeypatch: pytest.MonkeyPatch) -> None:
    def failing_completion(**kwargs: object) -> None:
        raise RuntimeError("provider down")

    monkeypatch.setattr(
        target=nda,
        name="completion",
        value=failing_completion,
    )
    with pytest.raises(ChatFailedError):
        nda._complete(messages=[])


def test_complete_requests_structured_output_from_the_project_model(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    received: dict[str, object] = {}

    def fake_completion(**kwargs: object) -> SimpleNamespace:
        received.update(kwargs)
        message = SimpleNamespace(content=turn_json())
        return SimpleNamespace(choices=[SimpleNamespace(message=message)])

    monkeypatch.setattr(
        target=nda,
        name="completion",
        value=fake_completion,
    )
    assert nda._complete(messages=[]) == turn_json()
    assert received["model"] == "openai/gpt-6-luna"
    assert received["response_format"] is ChatTurn
    assert received["reasoning_effort"] == "low"
