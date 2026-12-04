"""Pydantic request and response schemas for the HTTP API."""

from datetime import date
from typing import Literal

from pydantic import (
    BaseModel,
    Field,
    field_validator,
)

from services.models import NdaFields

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
    """The conversation so far and the NDA as the user currently sees it."""

    messages: list[ChatMessage] = Field(
        min_length=1,
        max_length=MAX_MESSAGES,
    )
    values: NdaFields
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


class ChatResponse(BaseModel):
    """The assistant's reply and the NDA fields it changed."""

    reply: str
    updates: dict[str, str]
