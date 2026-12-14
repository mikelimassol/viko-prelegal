"""Titles and progress of saved drafts."""

from datetime import date

from services.catalog import documents
from services.document import (
    progress,
    title,
)
from tests.helpers import NDA

CREATED_ON = date(
    year=2026,
    month=12,
    day=4,
)


def test_title_is_the_document_name_until_a_party_is_known() -> None:
    assert (
        title(
            spec=documents()[NDA],
            answers={},
        )
        == "Mutual Non-Disclosure Agreement"
    )


def test_title_names_each_party_by_company_or_else_signer() -> None:
    answers = {
        "party1Company": "Acme Inc.",
        "party1Name": "Ada Lovelace",
        "party2Company": "  ",
        "party2Name": "Grace Hopper",
    }
    assert (
        title(
            spec=documents()[NDA],
            answers=answers,
        )
        == "Mutual Non-Disclosure Agreement: Acme Inc. and Grace Hopper"
    )


def test_progress_counts_defaults_as_filled() -> None:
    spec = documents()[NDA]
    required = [field for field in spec.fields if field.required]
    with_default = [field for field in required if field.default]
    filled, total = progress(
        spec=spec,
        answers={},
        created_on=CREATED_ON,
    )
    assert total == len(required)
    assert filled == len(with_default)
    assert filled > 0


def test_progress_counts_answers_and_ignores_blanked_defaults() -> None:
    spec = documents()[NDA]
    required = [field for field in spec.fields if field.required]
    filled, total = progress(
        spec=spec,
        answers={field.id: "x" for field in required} | {"effectiveDate": " "},
        created_on=CREATED_ON,
    )
    assert (filled, total) == (total - 1, len(required))
