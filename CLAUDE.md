# Prelegal Project

## Overview

This is a SaaS product to allow users to draft legal agreements based on templates in the templates directory.
The user can carry out AI chat in order to establish what document they want and how to fill in the fields.
The available documents are covered in the catalog.json file in the project root, included here:

@catalog.json

The finished V1 will support all 11 document types via AI chat with full user authentication and document persistence. See [Implementation status](#implementation-status) for what is built so far.

## Development process

When instructed to build a feature:
1. Use your Atlassian tools to read the feature instructions from Jira
2. Develop the feature - do not skip any step from the feature-dev 7 step process
3. Thoroughly test the feature with unit tests and integration tests and fix any issues
4. If the change touches `backend/`, run the `python-api-reviewer` agent on the backend diff, fix everything it finds (record anything deliberately deferred in this file instead), and re-run the backend checks and tests
5. Submit a PR using your github tools
6. Update this file: move the ticket's row in [Implementation status](#implementation-status), summarise what was built, and add any decisions or gotchas from the conversation to [Decisions and local setup](#decisions-and-local-setup)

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
Backend available at http://localhost:8000

## Color Scheme
- Accent Yellow: `#ecad0a`
- Blue Primary: `#209dd7`
- Purple Secondary: `#753991` (submit buttons)
- Dark Navy: `#032147` (headings)
- Gray Text: `#888888`

## Keeping this file up to date

This file is the source of truth for project progress. Update it yourself, without being asked, whenever:
- a Jira ticket is started, opened as a PR, or merged (re-read the VIKO project in Jira first, since tickets may have been added or changed)
- a decision is made in conversation that changes how the project is built or run (models, ports, env variables, tooling)
- you hit a setup problem and find the fix, so the next session does not repeat it

Keep entries short and factual, include the ticket key and PR number, and remove anything that is no longer true.

## Implementation status

Jira project: VIKO on mikelimassol.atlassian.net (there is no VIKO-3). Build the tickets in this order:

| Ticket | Goal | Status |
| --- | --- | --- |
| VIKO-1 | Curate Common Paper templates into `templates/` and `catalog.json` | Done, PR #3 merged |
| VIKO-2 | Prototype Mutual NDA creator (form, filled preview, download) | Done, PR #4 merged |
| VIKO-4 | V1 foundation: frontend, backend, PostgreSQL + Alembic, start/stop scripts, fake login | Done, PR #5 merged (Jira still To Do) |
| VIKO-5 | Replace the NDA form with freeform AI chat that asks about the fields and fills the document | Built, PR #6 open (Jira still To Do) |
| VIKO-6 | Support all catalog document types; for unsupported requests, explain and offer the closest supported document | To do |
| VIKO-7 | Real sign up / sign in, stored and re-openable past documents, professional SaaS polish, "draft, subject to legal review" disclaimer | To do |

### Built so far

- **VIKO-1:** 12 Common Paper markdown templates in `templates/` (11 document types; the Mutual NDA is split into a cover page and standard terms), a CC BY 4.0 `LICENSE.txt`, and `catalog.json` listing name, description and filename for each.
- **VIKO-2:** Mutual NDA creator in the frontend: the user fills in a form, sees the NDA with the fields filled in, and downloads it.
- **VIKO-4** (PR #5, merged):
  - FastAPI backend (uv, Python 3.14) serving the statically exported Next.js frontend, with `/api/health` and JSON 404s for unknown API paths.
  - PostgreSQL 17 via SQLAlchemy 2.x; Alembic runs `upgrade head` in the container entrypoint. The first migration creates the `users` table.
  - docker compose with a healthchecked `db` service and the `prelegal_pgdata` volume; start/stop scripts for Mac, Linux and Windows.
  - Placeholder sign-in: `/login` accepts any email and password, keeps the email in sessionStorage, and gates `/platform`, which hosts the Mutual NDA creator.
  - Backend unit, API and testcontainers integration tests; vitest tests for the session, login, gate and header.
- **VIKO-5** (PR #6, open):
  - `/platform` left pane opens on an AI chat, with a Chat / Form toggle (`nda-chat.tsx`, `nda-creator.tsx`). Both edit the same `answers`; the chat stays mounted while hidden, so the conversation survives toggling. Download is always available and opens the form at missing fields.
  - Stateless `POST /api/chat` (`backend/services/nda.py`): the browser sends the history, current values and local date; LiteLLM Structured Outputs return `{reply, updates}` with nullable per-field updates. `sanitize` drops blank, over-long, bad-date and bad-year values. Missing key gives 503, LLM failure 502.
  - A reply never overwrites a field edited in the form while the assistant was answering. Limits: 60 messages of 4000 characters, fields of 2000.
- **Project configuration:** `.claude/` holds the openai and alembic-migrations skills, the database and Python API rules, and the python-api-developer / python-api-reviewer agents.

## Decisions and local setup

- **LLM provider:** switched from OpenRouter + Cerebras (`gpt-oss-120b`) to OpenAI directly, because only an OpenAI key is available and OpenAI's API cannot route to Cerebras. The model is `gpt-6-luna`: about 7-9x cheaper than `gpt-5.4-mini`, and it extracted NDA fields correctly with Structured Outputs in a smoke test. If quality is poor in real chats, compare against `gpt-5.4-mini` before changing.
- **`.env`** (git-ignored; `.env.example` is the template) needs `OPENAI_API_KEY`, `POSTGRES_USER`, `POSTGRES_PASSWORD` and `POSTGRES_DB`. The password goes into a URL, so avoid `@ : / % # ?`. Postgres only reads these when the volume is first created; to change the password, remove the `viko-prelegal_prelegal_pgdata` volume.
- **Port 8000:** the app is published on `127.0.0.1:8000`. Another local project (`pm-app-1`) also uses 8000; stop it (`docker stop pm-app-1`) before `scripts/start-mac.sh`. Moving Prelegal to 8001 was tried and reverted.
- **pgAdmin:** a local, uncommitted `compose.override.yaml` (excluded via `.git/info/exclude`) publishes the database on `127.0.0.1:5433`, because 5432 is used by other databases on this machine. Connect with host `127.0.0.1`, port `5433`, and the `.env` user, password and database.
- **NDA chat design (VIKO-5):** the field list is defined twice, `NdaValues` in `frontend/src/lib/mnda/` and `NdaFields`/`NdaUpdates` in `backend/services/models.py`; change both together. VIKO-6 is expected to generalise this module into per-document definitions. The prompt tells the model to write `purpose` as a full clause; without it the model shortened it to a few words.
- **VIKO-7 must secure `/api/chat`:** it has no sign-in or rate limit, so anyone who can reach the app can spend OpenAI credit. That is acceptable while the app listens only on `127.0.0.1`; add auth (and ideally a rate limit) to the route when real sign-in lands.
- **Frontend against the API in dev:** static export ignores Next rewrites, so set `CORS_ORIGINS=http://localhost:3000` in `.env`, restart the app, and run `NEXT_PUBLIC_API_BASE=http://localhost:8000 npm run dev`.
- **GitHub tooling:** the `gh` CLI is not installed; PRs go through the github plugin connector. If it fails in Claude Desktop with "Authorization header is badly formatted", authenticate it from the CLI (`claude`, then `/mcp` → github) and reconnect it in the desktop session.
- **Module layout (backend):** models always go in their own module per package (`repositories/models.py`, `api/schemas.py`, `services/models.py`), and exception classes in an `exceptions.py`: common ones shared across packages in `backend/exceptions.py`, package-only ones in that package's `exceptions.py`; see `.claude/rules/python-api-conventions.md`.
- **Commits:** stage only the files for the change at hand; leave unrelated working-tree edits uncommitted and point them out.
