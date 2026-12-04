"""Chat service: prompts, turn schemas, validation of model output and errors."""

import json
from datetime import date
from types import SimpleNamespace

import pytest
from pydantic import BaseModel

from exceptions import (
    ChatFailedError,
    ChatUnavailableError,
)
from services import chat
from services.documents import documents
from services.models import (
    MAX_FIELD_LENGTH,
    ChatResult,
    ChatTurn,
    Message,
    chat_turn_model,
)
from tests.helpers import (
    NDA,
    blank_values,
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
        content="Which document would you like to draft?",
    ),
    Message(
        role="user",
        content="An NDA between Acme and Globex",
    ),
]


def _reply(
    document_id: str | None = NDA,
    values: dict[str, str] | None = None,
) -> ChatResult:
    """Run one chat turn on a document, or before one is chosen.

    Args:
        document_id: The document being drafted, or None while choosing.
        values: The document's values; blank by default.

    Returns:
        The turn's result.
    """
    if values is None:
        values = blank_values(document_id=document_id) if document_id else {}
    return chat.reply(
        messages=CONVERSATION,
        document=documents()[document_id] if document_id else None,
        values=values,
        today=TODAY,
    )


def _answer_with(
    monkeypatch: pytest.MonkeyPatch,
    *contents: str,
) -> list[tuple[list[Message], type[BaseModel]]]:
    """Make the stubbed LLM return the given contents in turn.

    Args:
        monkeypatch: Pytest's monkeypatch fixture.
        *contents: The answers, one per LLM call.

    Returns:
        The messages and schema of each call, filled in as calls are made.
    """
    answers = list(contents)
    calls: list[tuple[list[Message], type[BaseModel]]] = []

    def fake_complete(
        *,
        messages: list[Message],
        response_format: type[BaseModel],
    ) -> str:
        """Record the call and give the next canned answer."""
        calls.append((messages, response_format))
        return answers.pop(0)

    monkeypatch.setattr(
        target=chat,
        name="_complete",
        value=fake_complete,
    )
    return calls


@pytest.mark.parametrize(
    argnames="document_id",
    argvalues=list(documents()),
)
def test_every_turn_property_is_required_for_strict_structured_outputs(
    document_id: str,
) -> None:
    model = chat_turn_model(document=documents()[document_id])
    schema = model.model_json_schema()
    assert set(schema["required"]) == {"reply", "document", "asking", "updates"}
    updates = schema["$defs"]["Updates"]
    assert set(updates["required"]) == set(updates["properties"])
    assert list(updates["properties"]) == list(blank_values(document_id=document_id))
    assert model is chat_turn_model(document=documents()[document_id])


def test_turn_schema_states_the_formats_sanitize_accepts() -> None:
    schema = chat_turn_model(document=documents()[NDA]).model_json_schema()
    properties = schema["$defs"]["Updates"]["properties"]
    assert "YYYY-MM-DD" in properties["effectiveDate"]["description"]
    assert "'open'" in properties["mndaTerm"]["description"]


def test_turn_before_choosing_has_no_updates() -> None:
    model = chat_turn_model(document=None)
    assert model is ChatTurn
    assert set(model.model_json_schema()["required"]) == {"reply", "document"}


def test_prompt_before_choosing_lists_every_document_and_handles_unsupported() -> None:
    prompt = chat.build_system_prompt(
        document=None,
        values={},
        today=TODAY,
    )
    assert "Today is 2026-12-03." in prompt
    for spec in documents().values():
        assert f"- {spec.id}: {spec.name}." in prompt
    assert "not in the list" in prompt
    assert "closest document" in prompt


def test_prompt_for_a_document_includes_values_parties_and_required_fields() -> None:
    prompt = chat.build_system_prompt(
        document=documents()["csa"],
        values={**blank_values(document_id="csa"), "party1Name": "Jane Doe"},
        today=TODAY,
    )
    assert "drafting the Cloud Service Agreement (csa)" in prompt
    assert "Provider (party 1) and Customer (party 2)" in prompt
    assert '"party1Name": "Jane Doe"' in prompt
    assert (
        "Required fields: effectiveDate, product, subscriptionPeriod, fees, "
        "governingLaw, jurisdiction, party1Name, party1Address, party2Name, "
        "party2Address. All other fields are optional."
    ) in prompt


def test_prompt_lists_missing_fields_in_document_order() -> None:
    prompt = chat.build_system_prompt(
        document=documents()["pilot"],
        values={
            **blank_values(document_id="pilot"),
            "effectiveDate": "2026-12-03",
            "pilotPeriod": "90 days",
            "party1Name": "Jane Doe",
        },
        today=TODAY,
    )
    assert (
        "Missing required fields, in the order to ask about them: product (Product), "
        "governingLaw (Governing Law), jurisdiction (Chosen Courts), party1Address "
        "(Provider notice address), party2Name (Customer print name), party2Address "
        "(Customer notice address)."
    ) in prompt
    assert (
        "Missing optional fields, in order: fees (Fees), generalCapAmount (General Cap "
        "Amount), party1Title (Provider title), party1Company (Provider company), "
        "party2Title (Customer title), party2Company (Customer company)."
    ) in prompt


def test_prompt_says_when_no_fields_are_missing() -> None:
    prompt = chat.build_system_prompt(
        document=documents()["baa"],
        values=dict.fromkeys(blank_values(document_id="baa"), "x"),
        today=TODAY,
    )
    assert "Missing required fields, in the order to ask about them: none." in prompt
    assert "Missing optional fields, in order: none." in prompt


def test_prompt_says_when_no_required_fields_are_missing() -> None:
    values = {field.id: "x" for field in documents()["baa"].fields if field.required}
    prompt = chat.build_system_prompt(
        document=documents()["baa"],
        values=values,
        today=TODAY,
    )
    assert "Missing required fields, in the order to ask about them: none." in prompt


def test_carry_over_keeps_shared_values_and_defaults_the_rest() -> None:
    values = chat.carry_over(
        values={
            **blank_values(),
            "party1Company": "Acme",
            "purpose": "NDA only",
        },
        document=documents()["csa"],
        today=TODAY,
    )
    assert values["party1Company"] == "Acme"
    assert values["effectiveDate"] == ""
    assert values["product"] == ""
    assert "purpose" not in values
    assert (
        chat.carry_over(
            values={},
            document=documents()[NDA],
            today=TODAY,
        )["effectiveDate"]
        == "2026-12-03"
    )


def test_sanitize_keeps_valid_changes_and_strips_whitespace() -> None:
    assert chat.sanitize(
        updates={
            "party1Name": "  Jane Doe ",
            "effectiveDate": "2026-12-03",
            "mndaTerm": "open",
            "confidentialityTerm": "2",
            "purpose": None,
        },
        document=documents()[NDA],
    ) == {
        "party1Name": "Jane Doe",
        "effectiveDate": "2026-12-03",
        "mndaTerm": "open",
        "confidentialityTerm": "2",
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
        ("mndaTerm", "0"),
        ("mndaTerm", "100"),
        ("confidentialityTerm", "two"),
        ("subscriptionPeriod", "12 months"),
    ],
)
def test_sanitize_drops_invalid_blank_or_unknown_values(
    field: str,
    value: str,
) -> None:
    assert (
        chat.sanitize(
            updates={field: value},
            document=documents()[NDA],
        )
        == {}
    )


def test_reply_returns_reply_and_valid_updates(
    monkeypatch: pytest.MonkeyPatch,
    api_key: None,
) -> None:
    calls = _answer_with(
        monkeypatch,
        turn_json(
            reply=" Got it. ",
            asking="purpose",
            party1Company="Acme",
            mndaTerm="zero",
        ),
    )
    assert _reply() == ChatResult(
        reply="Got it.",
        document=None,
        updates={"party1Company": "Acme"},
        asking="purpose",
    )
    [(messages, _)] = calls
    assert messages[0]["role"] == "system"
    assert messages[1:] == CONVERSATION


def test_reply_answers_again_for_a_chosen_document_to_fill_its_fields(
    monkeypatch: pytest.MonkeyPatch,
    api_key: None,
) -> None:
    calls = _answer_with(
        monkeypatch,
        turn_json(
            reply="An NDA it is.",
            chosen=NDA,
            drafting=None,
        ),
        turn_json(
            reply="Which state's law governs the NDA?",
            asking="governingLaw",
            party1Company="Acme",
            party2Company="Globex",
        ),
    )
    assert _reply(document_id=None) == ChatResult(
        reply="Which state's law governs the NDA?",
        document=NDA,
        updates={
            "party1Company": "Acme",
            "party2Company": "Globex",
        },
        asking="governingLaw",
    )
    [(first_messages, first_schema), (second_messages, second_schema)] = calls
    assert first_schema is ChatTurn
    assert second_schema is chat_turn_model(document=documents()[NDA])
    assert "has not chosen a document" in first_messages[0]["content"]
    assert "drafting the Mutual Non-Disclosure" in second_messages[0]["content"]
    assert '"effectiveDate": "2026-12-03"' in second_messages[0]["content"]
    assert second_messages[1:] == CONVERSATION


def test_reply_switching_document_carries_values_and_fills_the_new_one(
    monkeypatch: pytest.MonkeyPatch,
    api_key: None,
) -> None:
    calls = _answer_with(
        monkeypatch,
        turn_json(
            reply="Switching.",
            chosen="csa",
            governingLaw="Delaware",
        ),
        turn_json(
            reply="When does it take effect?",
            drafting="csa",
            asking="effectiveDate",
            fees="$100 a month",
            purpose="ignored",
        ),
    )
    result = _reply(values={**blank_values(), "party1Company": "Acme"})
    assert result == ChatResult(
        reply="When does it take effect?",
        document="csa",
        updates={"fees": "$100 a month"},
        asking="effectiveDate",
    )
    [_, (second_messages, _)] = calls
    assert '"party1Company": "Acme"' in second_messages[0]["content"]


@pytest.mark.parametrize(
    argnames="chosen",
    argvalues=[NDA, "employment-contract"],
)
def test_reply_ignores_the_current_or_an_unknown_document(
    monkeypatch: pytest.MonkeyPatch,
    api_key: None,
    chosen: str,
) -> None:
    calls = _answer_with(
        monkeypatch,
        turn_json(
            chosen=chosen,
            asking="purpose",
        ),
    )
    assert _reply().document is None
    assert len(calls) == 1


def test_reply_before_choosing_has_no_updates(
    monkeypatch: pytest.MonkeyPatch,
    api_key: None,
) -> None:
    _answer_with(
        monkeypatch,
        turn_json(
            reply="Which document?",
            party1Name="Jane",
        ),
    )
    assert _reply(document_id=None) == ChatResult(
        reply="Which document?",
        document=None,
        updates={},
        asking=None,
    )


def _nda_values(**overrides: str) -> dict[str, str]:
    """Give the NDA its defaults, then the given values.

    Args:
        **overrides: Field values to set.

    Returns:
        The NDA's values.
    """
    return {
        **chat.carry_over(
            values={},
            document=documents()[NDA],
            today=TODAY,
        ),
        **overrides,
    }


def test_reply_asks_again_when_the_model_skips_the_next_field(
    monkeypatch: pytest.MonkeyPatch,
    api_key: None,
) -> None:
    calls = _answer_with(
        monkeypatch,
        turn_json(
            reply="Who signs for the other party?",
            asking="party2Name",
        ),
        turn_json(
            reply="Which state's law governs the NDA?",
            asking="governingLaw",
        ),
    )
    result = _reply(values=_nda_values())
    assert result.reply == "Which state's law governs the NDA?"
    assert result.asking == "governingLaw"
    [(first, _), (second, _)] = calls
    assert "did not ask about the right field" not in first[0]["content"]
    assert (
        "ask exactly one question, about governingLaw (Governing Law), and set "
        "asking to governingLaw."
    ) in second[0]["content"]


def test_reply_asks_again_when_the_model_asks_nothing_while_fields_are_missing(
    monkeypatch: pytest.MonkeyPatch,
    api_key: None,
) -> None:
    calls = _answer_with(
        monkeypatch,
        turn_json(
            reply="The NDA is ready.",
            governingLaw="Delaware",
        ),
        turn_json(
            reply="Which courts should hear disputes?",
            asking="jurisdiction",
            governingLaw="Delaware",
        ),
    )
    result = _reply(values=_nda_values())
    assert len(calls) == 2
    assert result.updates == {"governingLaw": "Delaware"}
    assert result.asking == "jurisdiction"


def test_reply_keeps_values_from_the_first_answer_when_asking_again(
    monkeypatch: pytest.MonkeyPatch,
    api_key: None,
) -> None:
    calls = _answer_with(
        monkeypatch,
        turn_json(
            reply="Noted.",
            governingLaw="Delaware",
            party1Company="Acme",
        ),
        turn_json(
            reply="Which courts should hear disputes?",
            asking="jurisdiction",
        ),
    )
    result = _reply(values=_nda_values())
    assert result.updates == {
        "governingLaw": "Delaware",
        "party1Company": "Acme",
    }
    assert result.asking == "jurisdiction"
    [_, (second, _)] = calls
    assert '"governingLaw": "Delaware"' in second[0]["content"]


def test_reply_points_to_nothing_if_asking_again_still_asks_nothing(
    monkeypatch: pytest.MonkeyPatch,
    api_key: None,
) -> None:
    _answer_with(
        monkeypatch,
        turn_json(reply="Thanks."),
        turn_json(reply="Thanks again."),
    )
    result = _reply(values=_nda_values())
    assert result.reply == "Thanks again."
    assert result.asking is None


def test_reply_switching_document_can_ask_again_for_the_new_one(
    monkeypatch: pytest.MonkeyPatch,
    api_key: None,
) -> None:
    calls = _answer_with(
        monkeypatch,
        turn_json(
            reply="Switching.",
            chosen="csa",
        ),
        turn_json(
            reply="Who is the customer?",
            drafting="csa",
            asking="party2Name",
        ),
        turn_json(
            reply="What is the product?",
            drafting="csa",
            asking="product",
        ),
    )
    result = _reply(
        values=_nda_values(
            governingLaw="Delaware",
            party1Company="Acme",
        ),
    )
    assert len(calls) == 3
    assert result.document == "csa"
    assert result.asking == "product"
    third = calls[2][0][0]["content"]
    assert "drafting the Cloud Service Agreement" in third
    assert "about product (Product), and set asking to product." in third
    assert '"party1Company": "Acme"' in third


def test_reply_moves_on_when_the_answer_fills_the_field_it_asked_about(
    monkeypatch: pytest.MonkeyPatch,
    api_key: None,
) -> None:
    calls = _answer_with(
        monkeypatch,
        turn_json(
            reply="Which courts should hear disputes?",
            asking="jurisdiction",
            governingLaw="Delaware",
        ),
    )
    assert _reply(values=_nda_values()).asking == "jurisdiction"
    assert len(calls) == 1


def test_reply_points_to_the_next_field_if_the_model_names_a_filled_one(
    monkeypatch: pytest.MonkeyPatch,
    api_key: None,
) -> None:
    calls = _answer_with(
        monkeypatch,
        turn_json(
            reply="Which courts?",
            asking="governingLaw",
            governingLaw="Delaware",
        ),
        turn_json(
            reply="Which courts?",
            asking="governingLaw",
            governingLaw="Delaware",
        ),
    )
    assert _reply(values=_nda_values()).asking == "jurisdiction"
    assert len(calls) == 2


def test_reply_accepts_no_question_once_required_fields_are_filled(
    monkeypatch: pytest.MonkeyPatch,
    api_key: None,
) -> None:
    complete = _nda_values(
        governingLaw="Delaware",
        jurisdiction="courts located in New Castle, DE",
        party1Name="Jane",
        party1Address="jane@acme.test",
        party2Name="Bob",
        party2Address="bob@globex.test",
    )
    calls = _answer_with(
        monkeypatch,
        turn_json(reply="Want to add anything optional?"),
        turn_json(
            reply="What changes to the standard terms?",
            asking="modifications",
        ),
    )
    assert _reply(values=complete).asking is None
    assert _reply(values=complete).asking == "modifications"
    assert len(calls) == 2


def test_reply_without_api_key_is_unavailable(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv(
        name="OPENAI_API_KEY",
        raising=False,
    )
    with pytest.raises(ChatUnavailableError):
        _reply()


def test_reply_with_empty_api_key_is_unavailable(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv(
        name="OPENAI_API_KEY",
        value="",
    )
    with pytest.raises(ChatUnavailableError):
        _reply()


@pytest.mark.parametrize(
    argnames="content",
    argvalues=[
        "not json",
        json.dumps(obj={"reply": "Hi", "document": None}),
        turn_json(reply="  "),
    ],
)
def test_reply_rejects_unusable_answers(
    monkeypatch: pytest.MonkeyPatch,
    api_key: None,
    content: str,
) -> None:
    _answer_with(
        monkeypatch,
        content,
    )
    with pytest.raises(ChatFailedError):
        _reply()


def test_complete_wraps_provider_errors(monkeypatch: pytest.MonkeyPatch) -> None:
    def failing_completion(**kwargs: object) -> None:
        """Fail as LiteLLM does when the provider is down."""
        raise RuntimeError("provider down")

    monkeypatch.setattr(
        target=chat,
        name="completion",
        value=failing_completion,
    )
    with pytest.raises(ChatFailedError):
        chat._complete(
            messages=[],
            response_format=ChatTurn,
        )


def test_complete_requests_structured_output_from_the_project_model(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    received: dict[str, object] = {}

    def fake_completion(**kwargs: object) -> SimpleNamespace:
        """Record the arguments and answer like LiteLLM."""
        received.update(kwargs)
        message = SimpleNamespace(content=turn_json())
        return SimpleNamespace(choices=[SimpleNamespace(message=message)])

    monkeypatch.setattr(
        target=chat,
        name="completion",
        value=fake_completion,
    )
    model = chat_turn_model(document=documents()[NDA])
    assert (
        chat._complete(
            messages=[],
            response_format=model,
        )
        == turn_json()
    )
    assert received["model"] == "openai/gpt-6-luna"
    assert received["response_format"] is model
    assert received["reasoning_effort"] == "low"
