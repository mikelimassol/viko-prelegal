"""Pydantic request and response schemas for the HTTP API."""

from datetime import (
    date,
    datetime,
)
from typing import (
    Annotated,
    Literal,
)

from pydantic import (
    AfterValidator,
    Field,
    StringConstraints,
    field_validator,
)

from services.catalog import documents
from services.models import (
    CamelModel,
    FieldValue,
)

MAX_MESSAGES = 60
MAX_MESSAGE_LENGTH = 4000
# A saved chat also holds the app's own reminders, so it may run a little longer than
# what one chat request sends.
MAX_SAVED_MESSAGES = 200
MIN_PASSWORD_LENGTH = 8
# Argon2 hashes any length, but a cap stops huge passwords from tying up the server.
MAX_PASSWORD_LENGTH = 128

Email = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        max_length=320,
        pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$",
    ),
]


def _known_document(document: str) -> str:
    """Accept only a document id from the catalog.

    Args:
        document: A document id.

    Returns:
        The id unchanged.

    Raises:
        ValueError: If the id is unknown; FastAPI answers 422.
    """
    if document not in documents():
        raise ValueError(f"Unknown document {document!r}")
    return document


def _known_fields(answers: dict[str, str]) -> dict[str, str]:
    """Accept only answers for fields that some document has.

    Args:
        answers: Values by field id.

    Returns:
        The answers unchanged.

    Raises:
        ValueError: If a field is unknown; FastAPI answers 422.
    """
    known = {field.id for spec in documents().values() for field in spec.fields}
    if unknown := set(answers) - known:
        raise ValueError(f"Unknown fields {sorted(unknown)}")
    return answers


DocumentType = Annotated[str, AfterValidator(_known_document)]
Answers = Annotated[dict[str, FieldValue], AfterValidator(_known_fields)]


class HealthResponse(CamelModel):
    """Liveness report for the API process."""

    status: Literal["ok"]


class ChatMessage(CamelModel):
    """One message of the conversation."""

    role: Literal["user", "assistant"]
    content: str = Field(
        min_length=1,
        max_length=MAX_MESSAGE_LENGTH,
    )


class ChatRequest(CamelModel):
    """The conversation so far, the chosen document and the user's answers."""

    messages: list[ChatMessage] = Field(
        min_length=1,
        max_length=MAX_MESSAGES,
    )
    document: DocumentType | None = Field(
        description="Id of the document being drafted, or null while choosing one.",
    )
    answers: Answers = Field(
        description="Every value the user has given, by field id, for any document.",
    )
    today: date

    @field_validator("messages")
    @classmethod
    def _ends_with_user_message(
        cls,
        messages: list[ChatMessage],
    ) -> list[ChatMessage]:
        """Reject a conversation that does not end with the user's message.

        Args:
            messages: The conversation, already checked for length.

        Returns:
            The conversation unchanged.

        Raises:
            ValueError: If the last message is not the user's; FastAPI answers 422.
        """
        if messages[-1].role != "user":
            raise ValueError("The last message must be from the user")
        return messages


class ChatResponse(CamelModel):
    """The assistant's reply, the document the user chose, and the fields it changed."""

    reply: str
    document: str | None = Field(
        description="Id of the document the user just chose or switched to, else null.",
    )
    updates: dict[str, str]
    asking: str | None = Field(
        description="Id of the field the reply asks about, so the app can show it.",
    )


class SignUpRequest(CamelModel):
    """The details for a new account."""

    name: Annotated[
        str,
        StringConstraints(
            strip_whitespace=True,
            min_length=1,
            max_length=200,
        ),
    ]
    email: Email
    password: str = Field(
        min_length=MIN_PASSWORD_LENGTH,
        max_length=MAX_PASSWORD_LENGTH,
    )


class SignInRequest(CamelModel):
    """An email and password to check."""

    email: str = Field(max_length=320)
    password: str = Field(
        min_length=1,
        max_length=MAX_PASSWORD_LENGTH,
    )


class AccountResponse(CamelModel):
    """The signed-in user."""

    id: int
    name: str
    email: str


class SavedMessage(CamelModel):
    """One message of a saved chat, as the app shows it."""

    role: Literal["user", "assistant"]
    content: str = Field(
        min_length=1,
        max_length=MAX_MESSAGE_LENGTH,
    )
    filled: list[str] | None = Field(
        default=None,
        description="For an assistant reply, the fields it filled in, by chat name.",
    )
    reminder: bool | None = Field(
        default=None,
        description="True for a download reminder written by the app.",
    )


class CreateDocumentRequest(CamelModel):
    """The document to start drafting and the user's local date."""

    document_type: DocumentType
    created_on: date = Field(
        description="The user's local date; fields that default to today use it.",
    )


class UpdateDocumentRequest(CamelModel):
    """Changes to a draft. Leave out what has not changed."""

    document_type: DocumentType | None = None
    answers: Answers | None = Field(
        default=None,
        description="Every value the user has given, by field id, for any document.",
    )
    messages: list[SavedMessage] | None = Field(
        default=None,
        max_length=MAX_SAVED_MESSAGES,
    )


class DocumentSummary(CamelModel):
    """A saved draft in the document list."""

    id: int
    document_type: str
    title: str
    filled: int = Field(description="Required fields that have a value.")
    required: int = Field(description="Required fields the document has.")
    updated_at: datetime


class DocumentResponse(CamelModel):
    """A saved draft with everything needed to reopen it."""

    id: int
    document_type: str
    answers: dict[str, str]
    messages: list[SavedMessage]
    created_on: date
    updated_at: datetime
