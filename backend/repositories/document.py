"""Read and write rows in the documents table.

Every function takes the owner's id, so one user can never reach another's documents.
"""

from datetime import date
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from repositories.models import Document


def create_document(
    session: Session,
    user_id: int,
    document_type: str,
    created_on: date,
) -> Document:
    """Insert an empty draft and flush it, loading its generated values.

    Args:
        session: Session whose transaction the insert joins.
        user_id: The owner.
        document_type: Id of the document in documents.json.
        created_on: The user's local date when the draft was started.

    Returns:
        The persisted document, with empty answers and messages.
    """
    document = Document(
        user_id=user_id,
        document_type=document_type,
        answers={},
        messages=[],
        created_on=created_on,
    )
    session.add(instance=document)
    session.flush()
    session.refresh(instance=document)
    return document


def list_documents(
    session: Session,
    user_id: int,
) -> list[Document]:
    """List a user's documents, most recently changed first.

    Args:
        session: Session to query with.
        user_id: The owner.

    Returns:
        The user's documents.
    """
    return list(
        session.scalars(
            statement=select(Document)
            .where(Document.user_id == user_id)
            .order_by(
                Document.updated_at.desc(),
                Document.id.desc(),
            )
        )
    )


def get_document(
    session: Session,
    user_id: int,
    document_id: int,
) -> Document | None:
    """Find one of a user's documents.

    Args:
        session: Session to query with.
        user_id: The owner.
        document_id: The document.

    Returns:
        The document, or None if it does not exist or belongs to someone else.
    """
    return session.scalars(
        statement=select(Document).where(
            Document.id == document_id,
            Document.user_id == user_id,
        )
    ).one_or_none()


def update_document(
    session: Session,
    document: Document,
    document_type: str | None = None,
    answers: dict[str, str] | None = None,
    messages: list[dict[str, Any]] | None = None,
) -> Document:
    """Change a document and flush it, loading the new updated_at.

    Args:
        session: Session the document belongs to.
        document: The document to change.
        document_type: The new document id, or None to keep it.
        answers: The new answers, or None to keep them.
        messages: The new chat, or None to keep it.

    Returns:
        The updated document.
    """
    if document_type is not None:
        document.document_type = document_type
    if answers is not None:
        document.answers = answers
    if messages is not None:
        document.messages = messages
    session.flush()
    session.refresh(instance=document)
    return document


def delete_document(
    session: Session,
    document: Document,
) -> None:
    """Delete a document and flush it.

    Args:
        session: Session the document belongs to.
        document: The document to delete.
    """
    session.delete(instance=document)
    session.flush()
