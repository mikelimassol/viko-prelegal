---
paths:
  - "backend/**"
---

# Prelegal backend conventions

The general rules for Python code are in the user-level `~/.claude/rules/python-conventions.md`, with migrations in the `alembic-migrations` skill. This file adds what is specific to Prelegal's `backend/` and wins where the two differ.

- The Python project is `backend/` (a uv project, FastAPI, Python 3.14). Run checks from there.
- Common exceptions shared across packages live in `backend/exceptions.py`; service models in `backend/services/models.py`.
- The camelCase base model is `CamelModel` in `backend/services/models.py`; API schemas and the `documents.json` catalog models subclass it. Field ids from the catalog are data and stay as written.
- The documents and their fields come from the repo-root `documents.json`, shared with the frontend and loaded by `services/documents.py` (`/app/documents.json` in Docker). Add or change a document there, not in code.
- Stub OpenAI at the provider boundary (`services.chat._complete` or `services.chat.completion`); no test calls OpenAI.
- Persistence follows [database.md](database.md) and the user-level database rule; integration tests cover their guarantees against PostgreSQL.
