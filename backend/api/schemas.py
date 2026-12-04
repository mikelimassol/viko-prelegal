"""Pydantic request and response schemas for the HTTP API."""

from datetime import date
from typing import (
    Literal,
    Self,
)

from pydantic import (
    Field,
    field_validator,
    model_validator,
)

from services.documents import documents
from services.models import (
    CamelModel,
    FieldValue,
)

MAX_MESSAGES = 60
MAX_MESSAGE_LENGTH = 4000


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
    document: str | None = Field(
        description="Id of the document being drafted, or null while choosing one.",
    )
    answers: dict[str, FieldValue] = Field(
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

    @model_validator(mode="after")
    def _document_and_fields_are_known(self) -> Self:
        """Reject an unknown document, or answers for fields no document has.

        Returns:
            The request unchanged.

        Raises:
            ValueError: If the document id is unknown, or an answer is for a field
                that no document has; FastAPI answers 422.
        """
        if self.document is not None and self.document not in documents():
            raise ValueError(f"Unknown document {self.document!r}")
        known = {field.id for spec in documents().values() for field in spec.fields}
        if unknown := set(self.answers) - known:
            raise ValueError(f"Unknown fields {sorted(unknown)}")
        return self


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
