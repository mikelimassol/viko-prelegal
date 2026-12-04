"""Pydantic request and response schemas for the HTTP API."""

from datetime import date
from typing import (
    Literal,
    Self,
)

from pydantic import (
    BaseModel,
    Field,
    field_validator,
    model_validator,
)

from services.documents import documents
from services.models import FieldValue

MAX_MESSAGES = 60
MAX_MESSAGE_LENGTH = 4000


class HealthResponse(BaseModel):
    """Liveness report for the API process."""

    status: Literal["ok"]


class ChatMessage(BaseModel):
    """One message of the conversation."""

    role: Literal["user", "assistant"]
    content: str = Field(
        min_length=1,
        max_length=MAX_MESSAGE_LENGTH,
    )


class ChatRequest(BaseModel):
    """The conversation so far and the document as the user currently sees it."""

    messages: list[ChatMessage] = Field(
        min_length=1,
        max_length=MAX_MESSAGES,
    )
    document: str | None = Field(
        description="Id of the document being drafted, or null while choosing one.",
    )
    values: dict[str, FieldValue]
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
    def _values_fit_the_document(self) -> Self:
        """Reject an unknown document, or values for fields it does not have.

        Returns:
            The request unchanged.

        Raises:
            ValueError: If the document id is unknown, or a value is not one of the
                document's fields (any value, while no document is chosen); FastAPI
                answers 422.
        """
        if self.document is None:
            known: set[str] = set()
        elif spec := documents().get(self.document):
            known = {field.id for field in spec.fields}
        else:
            raise ValueError(f"Unknown document {self.document!r}")
        if unknown := set(self.values) - known:
            raise ValueError(f"Unknown fields {sorted(unknown)}")
        return self


class ChatResponse(BaseModel):
    """The assistant's reply, the document the user chose, and the fields it changed."""

    reply: str
    document: str | None = Field(
        description="Id of the document the user just chose or switched to, else null.",
    )
    updates: dict[str, str]
    asking: str | None = Field(
        description="Id of the field the reply asks about, so the app can show it.",
    )
