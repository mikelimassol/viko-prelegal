"""Report that the API is up."""

from fastapi import APIRouter

from api.schemas import HealthResponse

router = APIRouter()


@router.get(path="/health")
async def health() -> HealthResponse:
    """Report that the API process is responding, without touching the database.

    Returns:
        A response whose status is always "ok".
    """
    return HealthResponse(status="ok")
