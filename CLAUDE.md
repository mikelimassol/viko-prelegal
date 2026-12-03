# Prelegal Project

## Overview

This is a SaaS product to allow users to draft legal agreements based on templates in the templates directory.
The user can carry out AI chat in order to establish what document they want and how to fill in the fields.
The available documents are covered in the catalog.json file in the project root, included here:

@catalog.json

The current implementation supports all 11 document types via AI chat with full user authentication and document persistence.

## Development process

When instructed to build a feature:
1. Use your Atlassian tools to read the feature instructions from Jira
2. Develop the feature - do not skip any step from the feature-dev 7 step process
3. Thoroughly test the feature with unit tests and integration tests and fix any issues
4. Submit a PR using your github tools

## AI design

When writing code to make calls to LLMs, use your openai skill to use LiteLLM with OpenAI directly (not OpenRouter) and the `openai/gpt-6-luna` model. You should use Structured Outputs so that you can interpret the results and populate fields in the legal document.

There is an OPENAI_API_KEY in the .env file in the project root.

## Technical design

The app (backend + frontend) should be packaged into a Docker container, run alongside a PostgreSQL container via docker compose.  
The backend should be in backend/ and be a uv project, using FastAPI.  
The frontend should be in frontend/  
The database should use PostgreSQL, with a named docker volume so data persists across restarts, allowing for a users table with sign up and sign in.  
Database access uses SQLAlchemy 2.x models. Schema changes are managed with Alembic migrations in backend/migrations/, applied automatically with `alembic upgrade head` on backend startup. Never use `Base.metadata.create_all()` to manage the schema. Use the alembic-migrations skill whenever creating or changing models or migrations.  

Migration rules:
- Renames: autogenerate emits drop+add, which loses data. Always hand-edit to `op.alter_column(..., new_column_name=...)` / `op.rename_table(...)`. If only the Python attribute name should change, map it instead (`mapped_column("old_db_name")`) and skip the migration.
- Drops: first remove all code usage, then drop the column/table in a separate, later migration.
- Every migration must have a working `downgrade()` and be reviewed before committing.
- All constraints are named via the SQLAlchemy `MetaData(naming_convention=...)` so autogenerate can track them.


Consider statically building the frontend and serving it via FastAPI, if that will work.  
There should be scripts in scripts/ for:  
```bash
# Mac
scripts/start-mac.sh    # Start
scripts/stop-mac.sh     # Stop

# Linux
scripts/start-linux.sh
scripts/stop-linux.sh

# Windows
scripts/start-windows.ps1
scripts/stop-windows.ps1
```
Backend available at http://localhost:8001

## Color Scheme
- Accent Yellow: `#ecad0a`
- Blue Primary: `#209dd7`
- Purple Secondary: `#753991` (submit buttons)
- Dark Navy: `#032147` (headings)
- Gray Text: `#888888`
