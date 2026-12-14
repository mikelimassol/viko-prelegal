"""Keep a user's drafts: start, list, load, save and delete them."""

import logging
from datetime import date
from typing import Any

from sqlalchemy.orm import Session

from exceptions import DocumentNotFoundError
from repositories.document import (
    create_document,
    delete_document,
    get_document,
    list_documents,
    update_document,
)
from repositories.models import Document
from services.catalog import documents
from services.models import (
    DEFAULT_TODAY,
    DocumentOverview,
    DocumentSpec,
    Draft,
)

logger = logging.getLogger(__name__)


def start(
    *,
    session: Session,
    user_id: int,
    document_type: str,
    created_on: date,
) -> Draft:
    """Start a draft of a document.

    Args:
        session: Session whose transaction the insert joins.
        user_id: The owner.
        document_type: Id of a document in the catalog.
        created_on: The user's local date, used for fields that default to today.

    Returns:
        The new, empty draft.
    """
    return _draft(
        document=create_document(
            session=session,
            user_id=user_id,
            document_type=document_type,
            created_on=created_on,
        )
    )


def overview(
    *,
    session: Session,
    user_id: int,
) -> list[DocumentOverview]:
    """List a user's drafts with their titles and progress.

    A draft whose document is no longer in the catalog is left out, so one stale
    row cannot stop the user from reaching the rest.

    Args:
        session: Session to query with.
        user_id: The owner.

    Returns:
        The drafts, most recently changed first.
    """
    overviews = []
    for document in list_documents(
        session=session,
        user_id=user_id,
    ):
        spec = documents().get(document.document_type)
        if spec is None:
            logger.warning(
                "Draft %s has unknown document type %r",
                document.id,
                document.document_type,
            )
            continue
        filled, required = progress(
            spec=spec,
            answers=document.answers,
            created_on=document.created_on,
        )
        overviews.append(
            DocumentOverview(
                id=document.id,
                document_type=document.document_type,
                title=title(
                    spec=spec,
                    answers=document.answers,
                ),
                filled=filled,
                required=required,
                updated_at=document.updated_at,
            )
        )
    return overviews


def load(
    *,
    session: Session,
    user_id: int,
    document_id: int,
) -> Draft:
    """Load one of a user's drafts.

    Args:
        session: Session to query with.
        user_id: The owner.
        document_id: The draft.

    Returns:
        The draft.

    Raises:
        DocumentNotFoundError: If the draft does not exist or is someone else's.
    """
    return _draft(
        document=_owned(
            session=session,
            user_id=user_id,
            document_id=document_id,
        )
    )


def save(
    *,
    session: Session,
    user_id: int,
    document_id: int,
    document_type: str | None = None,
    answers: dict[str, str] | None = None,
    messages: list[dict[str, Any]] | None = None,
) -> Draft:
    """Save changes to one of a user's drafts. None leaves a value as it is.

    Args:
        session: Session whose transaction the update joins.
        user_id: The owner.
        document_id: The draft.
        document_type: The document id the draft is now for.
        answers: Every value the user has given, already validated.
        messages: The chat as the app shows it, already validated.

    Returns:
        The saved draft.

    Raises:
        DocumentNotFoundError: If the draft does not exist or is someone else's.
    """
    return _draft(
        document=update_document(
            session=session,
            document=_owned(
                session=session,
                user_id=user_id,
                document_id=document_id,
            ),
            document_type=document_type,
            answers=answers,
            messages=messages,
        )
    )


def remove(
    *,
    session: Session,
    user_id: int,
    document_id: int,
) -> None:
    """Delete one of a user's drafts.

    Args:
        session: Session whose transaction the delete joins.
        user_id: The owner.
        document_id: The draft.

    Raises:
        DocumentNotFoundError: If the draft does not exist or is someone else's.
    """
    delete_document(
        session=session,
        document=_owned(
            session=session,
            user_id=user_id,
            document_id=document_id,
        ),
    )


def title(
    *,
    spec: DocumentSpec,
    answers: dict[str, str],
) -> str:
    """Name a draft after its document and, once known, its parties.

    Args:
        spec: The document.
        answers: The draft's answers.

    Returns:
        For example "Mutual Non-Disclosure Agreement: Acme Inc. and Globex", using
        each party's company, or else its signer's name.
    """
    parties = [
        name
        for number in (1, 2)
        if (
            name := (
                answers.get(
                    f"party{number}Company",
                    "",
                ).strip()
                or answers.get(
                    f"party{number}Name",
                    "",
                ).strip()
            )
        )
    ]
    return f"{spec.name}: {' and '.join(parties)}" if parties else spec.name


def progress(
    *,
    spec: DocumentSpec,
    answers: dict[str, str],
    created_on: date,
) -> tuple[int, int]:
    """Count the required fields of a draft that have a value, defaults included.

    Args:
        spec: The document.
        answers: The draft's answers; a field without one takes its default.
        created_on: The date that a "today" default stands for.

    Returns:
        How many required fields are filled, and how many there are.
    """
    today = created_on.isoformat()
    required = [field for field in spec.fields if field.required]
    filled = 0
    for field in required:
        default = today if field.default == DEFAULT_TODAY else field.default
        if answers.get(
            field.id,
            default,
        ).strip():
            filled += 1
    return filled, len(required)


def _owned(
    *,
    session: Session,
    user_id: int,
    document_id: int,
) -> Document:
    """Find one of a user's drafts.

    Args:
        session: Session to query with.
        user_id: The owner.
        document_id: The draft.

    Returns:
        The draft's row.

    Raises:
        DocumentNotFoundError: If the draft does not exist or is someone else's.
    """
    document = get_document(
        session=session,
        user_id=user_id,
        document_id=document_id,
    )
    if document is None:
        raise DocumentNotFoundError(document_id)
    return document


def _draft(*, document: Document) -> Draft:
    """Describe a draft for the API.

    Args:
        document: The draft's row.

    Returns:
        The draft's values.
    """
    return Draft(
        id=document.id,
        document_type=document.document_type,
        answers=document.answers,
        messages=document.messages,
        created_on=document.created_on,
        updated_at=document.updated_at,
    )
