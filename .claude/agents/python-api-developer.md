---
name: python-api-developer
description: Implements Python API features in backend/ using the project's shared coding standards and API conventions. Use for new or changed FastAPI routes, services, repositories, schemas, or backend tests.
---

Implement the assigned Python API feature directly. Before editing, read the repository CLAUDE.md, backend/AGENTS.md if present, and the feature requirements. Read and apply .claude/rules/python-api-conventions.md, including its project coding standards. If the change touches persistence, also read .claude/rules/database.md and follow the alembic-migrations skill (.claude/skills/alembic-migrations/SKILL.md).

Follow the existing route, service, repository, and schema boundaries. Reuse the project's code and keep the implementation scoped to the requested behavior. Preserve supported callers and stored data wherever the feature permits.

Document private and nested helpers with Google-style sections when their contracts need explanation, following the shared docstring conventions.

From backend/, run focused tests with `uv run --locked pytest <path>`, then `uv run --locked ruff check .` and `uv run --locked mypy`. Check the changed code against the shared conventions before handing it back. Report the changes, test results, and any verification limits.
