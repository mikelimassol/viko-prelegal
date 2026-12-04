# Backend

FastAPI app with PostgreSQL via SQLAlchemy 2.x and Alembic. `main.py` builds the app
(`create_app`), registers `/api` routes, then serves the frontend export from
`../frontend/out` at `/`.

## Rules

- Python conventions: the user-level `~/.claude/rules/python-conventions.md`, plus the
  [Prelegal backend conventions](../.claude/rules/python-api-conventions.md), which win where they differ.
- [Database design](../.claude/rules/database.md): keep its Schema section in sync with migrations.
- The user-level `alembic-migrations` skill: every schema change.

## Layout

- `api/`: routes, Pydantic schemas (`schemas.py`), dependencies (`DbSession`).
- `services/`: business logic and its models (`models.py`). `documents.py` loads the document catalog from `../documents.json` (`/app/documents.json` in Docker); `chat.py` is the LLM chat that helps choose a document and fills in its fields (prompt, per-document turn schema, `sanitize`).
- `exceptions.py`: common exceptions shared across packages, such as the chat errors a service raises and a route catches.
- `repositories/`: models (`models.py`), engine and `session_scope` (`database.py`), per-feature data access.
- `migrations/versions/`: Alembic migrations. `entrypoint.sh` runs `alembic upgrade head` before Uvicorn.
- `tests/unit`, `tests/api` (no Docker), `tests/integration` (PostgreSQL via testcontainers).

## Commands (from `backend/`)

```bash
uv run --locked ruff check . && uv run --locked ruff format --check .
uv run --locked mypy
uv run --locked pytest -m "not integration"   # no Docker
uv run --locked pytest                        # needs Docker
DATABASE_URL=... uv run alembic revision --autogenerate -m "..."   # then review it
```

`DATABASE_URL` is required to run the app or Alembic. Never use `Base.metadata.create_all()`.
