"""Answer the signed-in user's chat messages about the document they are drafting."""

import logging

from fastapi import (
    APIRouter,
    HTTPException,
    status,
)

from api.dependencies import (
    ChatLimiter,
    CurrentAccount,
    too_many_requests,
)
from api.schemas import (
    ChatRequest,
    ChatResponse,
)
from exceptions import (
    ChatFailedError,
    ChatUnavailableError,
    RateLimitedError,
)
from services import chat
from services.catalog import documents
from services.models import Message

logger = logging.getLogger(__name__)

router = APIRouter()


# A plain def: FastAPI runs it in a worker thread, so the blocking LLM call does not
# hold up the event loop.
@router.post(path="/chat")
def post_chat(
    body: ChatRequest,
    account: CurrentAccount,
    limiter: ChatLimiter,
) -> ChatResponse:
    """Answer the user's latest message about the document they are drafting.

    Args:
        body: Conversation, chosen document, the user's answers and local date.
        account: The signed-in user; each message spends OpenAI credit, so the chat
            needs one.
        limiter: Limits how many messages each user may send a minute.

    Returns:
        The assistant's reply, the document the user chose if it changed, and the
        field values it changed.

    Raises:
        HTTPException: 401 if not signed in, 429 if over the limit, 503 if no OpenAI
            key is configured, 502 if the LLM fails.
    """
    try:
        limiter.acquire(key=f"chat:{account.id}")
    except RateLimitedError as error:
        raise too_many_requests(error=error) from error
    try:
        result = chat.reply(
            messages=[
                Message(
                    role=message.role,
                    content=message.content,
                )
                for message in body.messages
            ],
            document=documents()[body.document] if body.document else None,
            answers=body.answers,
            today=body.today,
        )
    except ChatUnavailableError as error:
        logger.error("Chat unavailable: %s", error)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="The AI assistant is not set up. Use the form instead.",
        ) from error
    except ChatFailedError as error:
        logger.exception("Chat failed")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="The AI assistant could not answer. Try again.",
        ) from error
    return ChatResponse.model_validate(
        obj=result,
        from_attributes=True,
    )
