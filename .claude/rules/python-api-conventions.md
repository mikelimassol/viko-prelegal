---
paths:
  - "backend/**"
---

# Prelegal backend conventions

The general rules for Python code are in the user-level `~/.claude/rules/python-conventions.md`, with migrations in the `alembic-migrations` skill. This file adds what is specific to Prelegal's `backend/` and wins where the two differ.

- The Python project is `backend/` (a uv project, FastAPI, Python 3.14). Run checks from there.
- Common exceptions shared across packages live in `backend/exceptions.py`; service models in `backend/services/models.py`.
- API tests build the app with `main.create_app()`; the shared values for tests live in `backend/tests/helpers.py`.
- Stub OpenAI at the provider boundary (`services.nda._complete` or `services.nda.completion`); no test calls OpenAI.
- Persistence follows [database.md](database.md); integration tests cover its guarantees against PostgreSQL.
