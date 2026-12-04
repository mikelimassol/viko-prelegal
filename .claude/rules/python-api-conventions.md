---
paths:
  - "backend/**"
---

# Prelegal backend conventions

The general rules for Python code are in the user-level `~/.claude/rules/python-conventions.md`, with migrations in the `alembic-migrations` skill. This file adds what is specific to Prelegal's `backend/` and wins where the two differ.

- The Python project is `backend/` (a uv project, FastAPI, Python 3.14). Run checks from there.
- Common exceptions shared across packages live in `backend/exceptions.py`; service models in `backend/services/models.py`.
- The camelCase base model is `CamelModel` in `backend/services/models.py`; API schemas and the `documents.json` catalog models subclass it. Field ids from the catalog are data and stay as written.
- The documents and their fields come from the repo-root `documents.json`, shared with the frontend and loaded by `services/catalog.py` (`/app/documents.json` in Docker). Add or change a document there, not in code.
- Stub OpenAI at the provider boundary (`services.chat._complete` or `services.chat.completion`); no test calls OpenAI.
- Persistence follows [database.md](database.md) and the user-level database rule; integration tests cover their guarantees against PostgreSQL.
- Routes live in one module per feature under `api/` (`health`, `auth`, `document`, `chat`), assembled in `api/__init__.py`; each route maps service exceptions to `HTTPException` itself.
- Signed-in routes take `CurrentAccount` (`api/dependencies.py`), which reads the `prelegal_session` cookie with its own short DB session. Rate limits use the `ChatLimiter`, `AuthLimiter` and `AddressLimiter` dependencies, backed by `SlidingWindowLimiter` instances on `app.state`.
- API tests run without a database: the `signed_in` fixture overrides `get_current_account`, and limit tests swap a limiter on `app.state`. Anything that needs real rows is an integration test (`tests/integration/`, the `client` fixture runs the whole app on the test database).
