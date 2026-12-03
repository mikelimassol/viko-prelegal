---
name: alembic-migrations
description: Use when creating or changing SQLAlchemy models, writing or reviewing Alembic migrations, renaming or dropping columns/tables, or setting up the PostgreSQL schema in backend/. Covers project setup, autogenerate review, safe renames and drops, and downgrade rules.
---

# Alembic Migrations (Prelegal backend)

The backend uses SQLAlchemy 2.x models, PostgreSQL, and Alembic. Migrations are
the **only** way the schema changes. `Base.metadata.create_all()` must never be
used to manage the schema (it creates missing tables but never alters existing ones).

## Setup (once)

```bash
cd backend
uv add sqlalchemy alembic "psycopg[binary]"
uv run alembic init migrations
```

Base with a naming convention, so every constraint has a stable name that
autogenerate can diff:

```python
# backend/db/base.py
from sqlalchemy import MetaData
from sqlalchemy.orm import DeclarativeBase

NAMING_CONVENTION = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}

class Base(DeclarativeBase):
    metadata = MetaData(naming_convention=NAMING_CONVENTION)
```

In `migrations/env.py`:
- Import every model module so all tables are registered, then set
  `target_metadata = Base.metadata`.
- Read the URL from the environment (`DATABASE_URL`), never hard-code credentials:
  `config.set_main_option("sqlalchemy.url", os.environ["DATABASE_URL"])`.
- Pass `compare_type=True` to `context.configure(...)` so column type changes are detected.

Run `alembic upgrade head` on backend startup (container entrypoint, before
uvicorn starts), not via `create_all()`.

## Workflow for every schema change

1. Change the SQLAlchemy model.
2. `uv run alembic revision --autogenerate -m "<short description>"`
3. **Read the generated file.** Autogenerate is a draft, not a result. Check it against the table below.
4. Write or fix `downgrade()` so it reverses `upgrade()`.
5. Test it against a real Postgres: `alembic upgrade head`, `alembic downgrade -1`, `alembic upgrade head`.
6. Commit the model change and the migration together.

| Autogenerate detects | Autogenerate does NOT detect |
|---|---|
| Table/column add & remove | Table/column **renames** (shows as drop + add) |
| Nullable changes | Unnamed constraints |
| Indexes, named unique constraints, FKs | Enum changes on some backends |
| Type changes (with `compare_type=True`) | Data changes (write them by hand) |

## Renames

Autogenerate turns a rename into `drop_column` + `add_column`, which **destroys data**.

- **Only the Python name should change?** Don't migrate. Map the attribute to the existing column:
  ```python
  full_name: Mapped[str] = mapped_column("name")  # DB column stays "name"
  ```
- **The DB column/table should change?** Replace the generated drop+add with:
  ```python
  def upgrade():
      op.alter_column("users", "name", new_column_name="full_name")

  def downgrade():
      op.alter_column("users", "full_name", new_column_name="name")
  ```
  Use `op.rename_table("old", "new")` for tables. Rename any constraints/indexes whose
  names derive from the old name so they still match the naming convention.

## Drops

Two separate changes, never one:

1. Remove every code usage of the column/table (models, queries, schemas, tests). Ship it.
2. In a later change, add the migration that drops it.

`downgrade()` must recreate the column with its original type and nullability.
Note in the migration docstring that the downgrade restores structure, not data.
If a column is `nullable=False` with no default, recreate it as nullable in
`downgrade()` (or give it a `server_default`) so the downgrade can run on existing rows.

## Adding NOT NULL columns to existing tables

Add with a `server_default` (or add nullable → backfill with `op.execute(...)` →
`alter_column(..., nullable=False)`). A plain non-null column without a default
fails on any table that already has rows.

## Data migrations

Use `op.execute(sa.text(...))` or a lightweight `sa.table(...)` definition inside the
migration. Never import application models into a migration: they change over time
and the migration must keep working against the schema as it was.

## Red flags in a generated migration

- `drop_column` / `drop_table` you did not intend → probably a rename; see above.
- `downgrade()` that is just `pass`.
- Constraint operations with `None` as the name → missing naming convention.
- Empty `upgrade()` after a model change → model module not imported in `env.py`.
