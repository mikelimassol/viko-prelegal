---
paths:
  - "backend/**"
---

# Python API conventions

Project-specific decisions for `backend/`. General Python practice (Google-style docstrings, import grouping, naming case, KISS, pytest basics) comes from the `python-code-style`, `python-design-patterns` and `python-testing-patterns` skills. Where those skills disagree with this file, this file wins.

## Project coding standards

- Use the latest versions of libraries and current idiomatic approaches.
- Avoid unnecessary defensive code and features outside the request. Keep the README minimal and omit emojis.
- When investigating an issue, establish its root cause with evidence before making a fix.

## Formatting and calls

- Use multiline parentheses for multiple names in a `from` import, multiple parameters in a definition, and multiple arguments in a call. Put one item per line and include the trailing comma, even when the formatter accepts a single line.
- Pass arguments as `parameter=value` whenever the signature supports keywords. Keep positional arguments only for positional-only and variadic parameters.

## Docstrings

- Every public service and repository function documents `Args` for each parameter other than `self`/`cls`, `Returns`, `Yields` for generators and context managers, and `Raises` for errors callers are expected to handle. Apply the same sections to private helpers when callers need them.

## Module structure

- HTTP concerns in `api/`, business logic in `services/`, data access in `repositories/`. Dependencies flow routes → services → repositories; keep session lifetimes explicit.
- Name modules after their feature with no suffix: `services/document.py`, `repositories/document.py` (not `document_service.py` or `document_repository.py`).
- Models always live in their own module inside their package, never beside routes, services or repository logic. This covers SQLAlchemy mapped models, Pydantic models, TypedDicts and the type aliases they use:
  - `repositories/models.py`: SQLAlchemy mapped models.
  - `api/schemas.py`: Pydantic request and response schemas for the HTTP API.
  - `services/models.py`: models that services take, return or send to an LLM.
  - Any new package that needs models gets its own `models.py` (or `schemas.py` for an HTTP layer).
- Exception classes always live in an `exceptions.py`; other modules raise and catch them but never define them.
  - Common exceptions, used by more than one package (for example raised in `services/` and caught in `api/`), live outside the packages in `backend/exceptions.py`.
  - An exception used only inside one package lives in that package's `exceptions.py`, for example `repositories/exceptions.py`.

## Database access

- Use SQLAlchemy 2.x mapped models with session-based `select()`, `insert()`, `update()` and `delete()`, kept in repositories.
- Handwritten SQL for ordinary reads and writes (including `text()`) is a convention gap. Use raw SQL only for dialect-specific operations that need it, explain why, and bind input values.
- Change the schema only through Alembic migrations. Follow the `alembic-migrations` skill and [database.md](database.md).

## Testing layout

- `backend/tests/unit/`: pure service and validation tests. Stub external services such as OpenAI at the provider boundary.
- `backend/tests/api/`: HTTP contract tests. Build a fresh app with `create_app()` and use `TestClient` as a context manager so startup and shutdown run. Assert status codes and bodies, plus headers or cookies when they are part of the contract. For a specific identity, use a scoped dependency override and restore it after the test.
- `backend/tests/integration/`: persistence tests using the production models, engine factory and repositories against a real PostgreSQL database migrated with `alembic upgrade head`, isolated per test. Cover the guarantees in [database.md](database.md).
- Write module-level `test_*` functions, not test classes. Keep fixtures function-scoped by default. Unit and API tests must not depend on Docker, live credentials or the network.
