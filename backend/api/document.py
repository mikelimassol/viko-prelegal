"""Start, list, reopen, save and delete the signed-in user's drafts."""

from typing import Annotated

from fastapi import (
    APIRouter,
    HTTPException,
    Path,
    status,
)

from api.dependencies import (
    CurrentAccount,
    DbSession,
)
from api.schemas import (
    CreateDocumentRequest,
    DocumentResponse,
    DocumentSummary,
    UpdateDocumentRequest,
)
from exceptions import DocumentNotFoundError
from services import document

router = APIRouter(prefix="/documents")

NOT_FOUND = "This document does not exist or has been deleted."

# Path parameters are part of the API, so they are camelCase too.
DocumentId = Annotated[int, Path(alias="documentId")]


@router.get(path="")
def list_documents(
    account: CurrentAccount,
    session: DbSession,
) -> list[DocumentSummary]:
    """List the user's drafts, most recently changed first.

    Args:
        account: The signed-in user.
        session: Request-scoped database session.

    Returns:
        Each draft's title and progress.
    """
    return [
        DocumentSummary.model_validate(
            obj=overview,
            from_attributes=True,
        )
        for overview in document.overview(
            session=session,
            user_id=account.id,
        )
    ]


@router.post(
    path="",
    status_code=status.HTTP_201_CREATED,
    response_model_exclude_none=True,
)
def create_document(
    body: CreateDocumentRequest,
    account: CurrentAccount,
    session: DbSession,
) -> DocumentResponse:
    """Start a draft.

    Args:
        body: The document to draft and the user's local date.
        account: The signed-in user.
        session: Request-scoped database session.

    Returns:
        The new, empty draft.
    """
    return DocumentResponse.model_validate(
        obj=document.start(
            session=session,
            user_id=account.id,
            document_type=body.document_type,
            created_on=body.created_on,
        ),
        from_attributes=True,
    )


# Leave out a saved message's unset flags, so the chat reopens exactly as it was saved.
@router.get(
    path="/{documentId}",
    response_model_exclude_none=True,
)
def get_document(
    document_id: DocumentId,
    account: CurrentAccount,
    session: DbSession,
) -> DocumentResponse:
    """Load a draft to reopen it.

    Args:
        document_id: The draft.
        account: The signed-in user.
        session: Request-scoped database session.

    Returns:
        The draft.

    Raises:
        HTTPException: 404 if the draft does not exist or is someone else's.
    """
    try:
        return DocumentResponse.model_validate(
            obj=document.load(
                session=session,
                user_id=account.id,
                document_id=document_id,
            ),
            from_attributes=True,
        )
    except DocumentNotFoundError as error:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=NOT_FOUND,
        ) from error


@router.patch(
    path="/{documentId}",
    response_model_exclude_none=True,
)
def update_document(
    document_id: DocumentId,
    body: UpdateDocumentRequest,
    account: CurrentAccount,
    session: DbSession,
) -> DocumentResponse:
    """Save changes to a draft.

    Args:
        document_id: The draft.
        body: What changed.
        account: The signed-in user.
        session: Request-scoped database session.

    Returns:
        The saved draft.

    Raises:
        HTTPException: 404 if the draft does not exist or is someone else's.
    """
    try:
        return DocumentResponse.model_validate(
            obj=document.save(
                session=session,
                user_id=account.id,
                document_id=document_id,
                document_type=body.document_type,
                answers=body.answers,
                messages=(
                    [message.model_dump(exclude_none=True) for message in body.messages]
                    if body.messages is not None
                    else None
                ),
            ),
            from_attributes=True,
        )
    except DocumentNotFoundError as error:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=NOT_FOUND,
        ) from error


@router.delete(
    path="/{documentId}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_document(
    document_id: DocumentId,
    account: CurrentAccount,
    session: DbSession,
) -> None:
    """Delete a draft.

    Args:
        document_id: The draft.
        account: The signed-in user.
        session: Request-scoped database session.

    Raises:
        HTTPException: 404 if the draft does not exist or is someone else's.
    """
    try:
        document.remove(
            session=session,
            user_id=account.id,
            document_id=document_id,
        )
    except DocumentNotFoundError as error:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=NOT_FOUND,
        ) from error
