"""Register the /api routes."""

from fastapi import APIRouter

from api.schemas import HealthResponse

router = APIRouter(prefix="/api")


@router.get(path="/health")
async def health() -> HealthResponse:
    """Report that the API process is responding, without touching the database.

    Returns:
        A response whose status is always "ok".
    """
    return HealthResponse(status="ok")
