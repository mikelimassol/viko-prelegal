# Prelegal Project

## Overview

This is a SaaS product to allow users to draft legal agreements based on templates in the templates directory.
The user can carry out AI chat in order to establish what document they want and how to fill in the fields.
The available documents are covered in the catalog.json file in the project root, included here:

@catalog.json

The finished V1 will support all 11 document types via AI chat with full user authentication and document persistence. See [Implementation status](#implementation-status) for what is built so far.

## Development process

Follow the development process and the rules for keeping this file up to date in the user-level `~/.claude/CLAUDE.md`. For this project the Jira project is VIKO (see [Implementation status](#implementation-status)), the Python backend is `backend/`, and decisions go in [Decisions and local setup](#decisions-and-local-setup).

## AI design

When writing code to make calls to LLMs, use your openai skill to use LiteLLM with OpenAI directly (not OpenRouter) and the `openai/gpt-6-luna` model. You should use Structured Outputs so that you can interpret the results and populate fields in the legal document.

There is an OPENAI_API_KEY in the .env file in the project root.

## Technical design

The app (backend + frontend) should be packaged into a Docker container, run alongside a PostgreSQL container via docker compose.  
The backend should be in backend/ and be a uv project, using FastAPI.  
APIs always return camelCase JSON attributes: Pydantic models keep snake_case attributes with camelCase aliases (user-level Python conventions, API naming).  
The frontend should be in frontend/  
The database is PostgreSQL, with a users table for sign up and sign in. Migrations live in backend/migrations/; the user-level database and Python rules cover everything else.  

Consider statically building the frontend and serving it via FastAPI, if that will work.  
Start/stop scripts in scripts/ follow the user-level Docker projects convention.  
Backend available at http://localhost:8000

## Color Scheme
- Accent Yellow: `#ecad0a`
- Blue Primary: `#209dd7`
- Purple Secondary: `#753991` (submit buttons)
- Dark Navy: `#032147` (headings)
- Gray Text: `#888888`

## Implementation status

Jira project: VIKO on mikelimassol.atlassian.net (there is no VIKO-3). Build the tickets in this order:

| Ticket | Goal | Status |
| --- | --- | --- |
| VIKO-1 | Curate Common Paper templates into `templates/` and `catalog.json` | Done, PR #3 merged |
| VIKO-2 | Prototype Mutual NDA creator (form, filled preview, download) | Done, PR #4 merged |
| VIKO-4 | V1 foundation: frontend, backend, PostgreSQL + Alembic, start/stop scripts, fake login | Done, PR #5 merged (Jira still To Do) |
| VIKO-5 | Replace the NDA form with freeform AI chat that asks about the fields and fills the document | Done, PR #6 merged (Jira still To Do) |
| VIKO-6 | Support all catalog document types; for unsupported requests, explain and offer the closest supported document | Done, PR #7 merged (Jira still To Do) |
| VIKO-7 | Real sign up / sign in, stored and re-openable past documents, professional SaaS polish, "draft, subject to legal review" disclaimer | PR #9 open |

### Built so far

- **VIKO-1:** 12 Common Paper markdown templates in `templates/` (11 document types; the Mutual NDA is split into a cover page and standard terms), a CC BY 4.0 `LICENSE.txt`, and `catalog.json` listing name, description and filename for each.
- **VIKO-2:** Mutual NDA creator in the frontend: the user fills in a form, sees the NDA with the fields filled in, and downloads it.
- **VIKO-4** (PR #5, merged):
  - FastAPI backend (uv, Python 3.14) serving the statically exported Next.js frontend, with `/api/health` and JSON 404s for unknown API paths.
  - PostgreSQL 17 via SQLAlchemy 2.x; Alembic runs `upgrade head` in the container entrypoint. The first migration creates the `users` table.
  - docker compose with a healthchecked `db` service and the `prelegal_pgdata` volume; start/stop scripts for Mac, Linux and Windows.
  - Placeholder sign-in (replaced by real accounts in VIKO-7).
  - Backend unit, API and testcontainers integration tests; vitest tests for the session, login, gate and header.
- **VIKO-5** (PR #6, merged):
  - `/platform` left pane opens on an AI chat, with a Chat / Form toggle (`nda-chat.tsx`, `nda-creator.tsx`). Both edit the same `answers`; the chat stays mounted while hidden, so the conversation survives toggling. Download is always available and opens the form at missing fields.
  - Stateless `POST /api/chat` (`backend/services/nda.py`): the browser sends the history, current values and local date; LiteLLM Structured Outputs return `{reply, updates}` with nullable per-field updates. `sanitize` drops blank, over-long, bad-date and bad-year values. Missing key gives 503, LLM failure 502.
  - A reply never overwrites a field edited in the form while the assistant was answering. Limits: 60 messages of 4000 characters, fields of 2000.
- **VIKO-6** (PR #7, merged):
  - All 11 document types. `documents.json` (repo root) defines shared fields (label, kind `text`/`multiline`/`date`/`term`, LLM description, hint, default) and each document's template, party roles, fields, optional fields and label overrides. Its `partyFields` define the details asked of both parties, generated as `party1Name`, `party2Address`, …. Backend `services/catalog.py` and frontend `lib/documents/catalog.ts` both resolve it. A field `"default": "today"` means the user's local date.
  - Every document, the NDA included, gets a generated cover page (key terms + signature table) followed by its Standard Terms word for word, parsed by `lib/documents/terms.ts` (nested 1. / 1.1 / (a) lists, header spans bold). The NDA's official `Mutual-NDA-coverpage.md` is no longer used.
  - Chat mode opens by asking which document and lists all 11 as buttons (name + description); form mode has a Document select. `POST /api/chat` takes `document` (id or null) and `answers` (every value the user has given, for any document; the backend applies the document's defaults); with no document the prompt lists the catalog and handles unsupported requests (closest document, or none for e.g. a will). When the assistant chooses or switches document, the backend answers the turn again with the new document's schema so details in that message are kept.
  - One `answers` map across documents, so shared fields carry over on a switch. A late assistant choice never overrides a document picked in the form meanwhile.
  - The assistant asks one field per reply, in `documents.json` order: the prompt lists the missing required fields (then the optional ones), and the turn schema has `asking` (the field the reply asks about). If `asking` is not the next missing required field (including asking nothing, which is how it once skipped the customer fields), `reply()` asks the model once more naming that field; `asking` is returned to the app and falls back to the next required field. Left to itself the model picked the order freely and sometimes skipped fields.
  - The preview outlines and scrolls to the field just asked about (chat mode). Opening the form (toggle, "Fill in the form instead", "Use the form") focuses that field, else the first gap, else the Document select.
  - Under the latest assistant reply the chat shows "Filled in: …" (fields that reply changed) and "Still needed: …" (computed from the document, not the model), so a missed answer is visible at once. Download in chat mode with gaps stays in the chat: the app adds a reminder listing what is missing (sent to the model as an assistant message) and a "Fill in the form instead" button; in form mode it still jumps to the first gap. Form errors only show after a download attempt.
- **VIKO-7** (PR #9, open):
  - Accounts: `POST /api/auth/sign-up|sign-in|sign-out`, `GET /api/auth/me` (`api/auth.py`, `services/auth.py`). Argon2 hashes (pwdlib); emails stored trimmed and lowercase. A random token in the httpOnly, SameSite=Lax `prelegal_session` cookie (30 days) is stored only as a SHA-256 hash in `sessions`; sign-out and signing in again delete the old row. Sign-in for an unknown email still runs a dummy hash check.
  - `/api/chat`, `/api/auth/me` and every `/api/documents` route need a session (`CurrentAccount`, 401 otherwise). In-process sliding-window limits (`services/rate_limit.py`): 20 chat messages per user per minute, 10 failed sign-ins per email, 30 sign-in attempts and 10 sign-ups per client address, all answering 429 with Retry-After.
  - Drafts: `documents` table and `GET/POST /api/documents`, `GET/PATCH/DELETE /api/documents/{documentId}`, scoped to the owner (another user's draft is a 404). A draft is created when a document is chosen and stores the type, `answers`, the chat `messages` and `createdOn` (the user's local date, used as "today" on reopen). The list returns a server-made title (document name + party companies/names) and required-field progress.
  - Frontend: `lib/api.ts` (fetch with cookie, `ApiError`, any 401 signs out), `lib/session.ts` (server-backed `useSession`), `/login/` and `/signup/` (`AuthForm`, navy brand panel), `/` redirects by session, `/documents/` dashboard (`DocumentList`: progress bar, open, delete with confirm, empty state), editor at `/platform/?id=N` (`DocumentEditor` loads in Suspense; a new draft's id goes into the URL with `history.replaceState`). The chat history now lives in `DocumentCreator` so it can be saved and restored.
  - Autosave (`lib/documents/autosave.ts`): 800 ms after the last change, one save at a time so the newest always wins, nothing saved on merely opening a draft, pending changes sent on page hide/close (keepalive under 60 KB) and before sign-out (`flushPendingSaves`). The editor shows Saved / Saving… / Not saved.
  - Disclaimer "Draft, subject to legal review" on the preview (yellow band), every PDF page footer and the dashboard (`lib/documents/disclaimer.ts`).
  - Restyle: the green "desk" palette is gone; tokens in `globals.css` are canvas, line, ink, muted (AA-safe instead of the brand gray for small text), desk, pen, highlighter, success, plus the brand colours. Shared `ui/button.ts` (submit = purple, primary = blue) and `ui/notice.tsx`.
- **Project configuration:** `.claude/` holds the openai skill and the database and backend rules. The python-developer / python-reviewer agents, the general Python and database rules (`python-conventions.md`, `database.md`), the alembic-migrations skill and the development process live in the user-level `~/.claude/`.

## Decisions and local setup

- **LLM provider:** switched from OpenRouter + Cerebras (`gpt-oss-120b`) to OpenAI directly, because only an OpenAI key is available and OpenAI's API cannot route to Cerebras. The model is `gpt-6-luna`: about 7-9x cheaper than `gpt-5.4-mini`, and it extracted NDA fields correctly with Structured Outputs in a smoke test. If quality is poor in real chats, compare against `gpt-5.4-mini` before changing.
- **`.env`** (git-ignored; `.env.example` is the template) needs `OPENAI_API_KEY`, `POSTGRES_USER`, `POSTGRES_PASSWORD` and `POSTGRES_DB`. The password goes into a URL, so avoid `@ : / % # ?`. Postgres only reads these when the volume is first created; to change the password, remove the `viko-prelegal_prelegal_pgdata` volume.
- **Port 8000:** the app is published on `127.0.0.1:8000`. Another local project (`pm-app-1`) also uses 8000; stop it (`docker stop pm-app-1`) before `scripts/start-mac.sh`. Moving Prelegal to 8001 was tried and reverted.
- **pgAdmin:** a local, uncommitted `compose.override.yaml` (excluded via `.git/info/exclude`) publishes the database on `127.0.0.1:5433`, because 5432 is used by other databases on this machine. Connect with host `127.0.0.1`, port `5433`, and the `.env` user, password and database.
- **Documents (VIKO-6):** add or change a document or field in `documents.json` only; both sides read it, the Docker image copies it to `/build/documents.json` and `/app/documents.json`, and the backend validates it at startup (`extra="forbid"`, no duplicate or `party*` field ids). Field labels use Common Paper's variable names (e.g. Chosen Courts, General Cap Amount) because the Standard Terms refer to the cover page by them. The `purpose` description asks for a full clause; without it the model shortened it to a few words.
- **Sessions and limits (VIKO-7):** opaque DB-backed sessions rather than JWTs, so sign-out really revokes. Rate limits live in the app process, which is fine for the single Uvicorn process; a second worker or container would need a shared store. Behind Docker's published port every browser has the gateway's address, so the per-address limits are effectively global until a proxy forwards client addresses (`--proxy-headers --forwarded-allow-ips`). One chat message can make up to three LLM calls, so 20 messages a minute is up to 60 calls. Sign-up's 409 reveals whether an email has an account (a product choice).
- **`COOKIE_SECURE=true`** marks the session cookie Secure; set it when a proxy serves the app over HTTPS (the app itself only sees HTTP). `CORS_ORIGINS` may not contain `*`, since CORS now allows credentials.
- **Autosave limits:** saves send the whole draft. A save already on its way when the tab closes can delay the final one past the page's life; in-app navigation and sign-out are safe. There is no conflict check between two tabs editing one draft (last write wins).
- **Frontend against the API in dev:** static export ignores Next rewrites, so set `CORS_ORIGINS=http://localhost:3000` in `.env`, restart the app, and run `NEXT_PUBLIC_API_BASE=http://localhost:8000 npm run dev`.
