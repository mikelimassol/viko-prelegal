"""Register the /api routes."""

import logging

from fastapi import (
    APIRouter,
    HTTPException,
    status,
)

from api.schemas import (
    ChatRequest,
    ChatResponse,
    HealthResponse,
)
from exceptions import (
    ChatFailedError,
    ChatUnavailableError,
)
from services import chat
from services.documents import documents
from services.models import Message

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api")


@router.get(path="/health")
async def health() -> HealthResponse:
    """Report that the API process is responding, without touching the database.

    Returns:
        A response whose status is always "ok".
    """
    return HealthResponse(status="ok")


# A plain def: FastAPI runs it in a worker thread, so the blocking LLM call does not
# hold up the event loop.
@router.post(path="/chat")
def post_chat(request: ChatRequest) -> ChatResponse:
    """Answer the user's latest message about the document they are drafting.

    Args:
        request: Conversation, chosen document, current field values and the user's
            local date.

    Returns:
        The assistant's reply, the document the user chose if it changed, and the
        field values it changed.

    Raises:
        HTTPException: 503 if no OpenAI key is configured, 502 if the LLM fails.
    """
    try:
        result = chat.reply(
            messages=[
                Message(
                    role=message.role,
                    content=message.content,
                )
                for message in request.messages
            ],
            document=documents()[request.document] if request.document else None,
            values=request.values,
            today=request.today,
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
    return ChatResponse(
        reply=result.reply,
        document=result.document,
        updates=result.updates,
        asking=result.asking,
    )
