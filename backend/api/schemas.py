"""Pydantic request and response schemas for the HTTP API."""

from datetime import date
from typing import Literal

from pydantic import (
    BaseModel,
    Field,
    field_validator,
)

from services.nda import (
    ChatMessage,
    NdaFields,
)


class HealthResponse(BaseModel):
    """Liveness report for the API process."""

    status: Literal["ok"]


class ChatRequest(BaseModel):
    """The conversation so far and the NDA as the user currently sees it."""

    messages: list[ChatMessage] = Field(
        min_length=1,
        max_length=60,
    )
    values: NdaFields
    today: date

    @field_validator("messages")
    @classmethod
    def _ends_with_user_message(cls, messages: list[ChatMessage]) -> list[ChatMessage]:
        """Reject a conversation that does not end with the user's message."""
        if messages[-1].role != "user":
            raise ValueError("The last message must be from the user")
        return messages
