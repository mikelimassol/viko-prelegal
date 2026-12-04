"""Create the Prelegal API and serve the exported frontend."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from os import environ
from pathlib import Path

from fastapi import (
    FastAPI,
    HTTPException,
    status,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from api import router as api_router
from repositories.database import create_db_engine
from services.documents import documents

FRONTEND_EXPORT = Path(__file__).resolve().parent.parent / "frontend" / "out"


async def _api_not_found(path: str = "") -> None:
    """Answer unknown API paths with JSON instead of the frontend's 404 page.

    Args:
        path: Unmatched path below /api.

    Raises:
        HTTPException: Always, with status 404.
    """
    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail=f"No API route for /api/{path}",
    )


@asynccontextmanager
async def _lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Dispose of the database engine when the app shuts down.

    Args:
        app: App whose state holds the engine.

    Yields:
        Control to FastAPI while the app serves requests.
    """
    try:
        yield
    finally:
        app.state.engine.dispose()


def create_app(
    frontend_export: Path = FRONTEND_EXPORT,
    database_url: str | None = None,
) -> FastAPI:
    """Create the app. Schema migrations run before this, in the container entrypoint.

    Set ``CORS_ORIGINS`` (comma-separated) to let a frontend dev server on another
    origin call the API. Docker leaves it unset: the frontend is served same-origin.

    Args:
        frontend_export: Directory containing the static frontend export.
        database_url: SQLAlchemy URL of the application database. Defaults to the
            ``DATABASE_URL`` environment variable. The engine connects lazily.

    Returns:
        The configured FastAPI application.

    Raises:
        KeyError: If no database URL is given and ``DATABASE_URL`` is not set.
        OSError: If the document catalog cannot be read.
        pydantic.ValidationError: If the document catalog is invalid.
    """
    # Read the catalog now, so a broken documents.json stops the app from starting.
    documents()
    app = FastAPI(
        title="Prelegal",
        lifespan=_lifespan,
    )
    app.state.engine = create_db_engine(
        database_url=database_url or environ["DATABASE_URL"]
    )

    if cors_origins := environ.get("CORS_ORIGINS"):
        app.add_middleware(
            CORSMiddleware,
            allow_origins=[origin.strip() for origin in cors_origins.split(sep=",")],
            allow_methods=["*"],
            allow_headers=["*"],
        )

    # Order matters: API routers, then the /api catch-all, then the frontend mount.
    # Include new routers above the catch-all so it never shadows them.
    app.include_router(router=api_router)
    for path in ("/api", "/api/{path:path}"):
        app.add_api_route(
            path=path,
            endpoint=_api_not_found,
            methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
            include_in_schema=False,
        )
    app.mount(
        path="/",
        app=StaticFiles(
            directory=frontend_export,
            html=True,
        ),
        name="frontend",
    )
    return app
