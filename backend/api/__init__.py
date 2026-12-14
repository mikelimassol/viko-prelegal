"""Register the /api routes."""

from fastapi import APIRouter

from api import (
    auth,
    chat,
    document,
    health,
)

router = APIRouter(prefix="/api")
for feature in (health, auth, document, chat):
    router.include_router(router=feature.router)
