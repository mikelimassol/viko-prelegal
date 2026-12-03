# viko-prelegal

Prelegal drafts legal agreements from the templates in [`templates/`](templates). A FastAPI
backend serves the API and a statically exported Next.js frontend, backed by PostgreSQL.

> **Status:** V1 foundation. Sign-in is a placeholder that accepts any email and password,
> and the platform offers the Mutual NDA creator.

## Run with Docker

Copy `.env.example` to `.env` and set the PostgreSQL credentials, then:

| | Start | Stop |
| --- | --- | --- |
| Mac | `scripts/start-mac.sh` | `scripts/stop-mac.sh` |
| Linux | `scripts/start-linux.sh` | `scripts/stop-linux.sh` |
| Windows | `scripts/start-windows.ps1` | `scripts/stop-windows.ps1` |

Open <http://localhost:8001>. Database migrations run when the app starts. Stopping keeps
the data in the `prelegal_pgdata` volume; `docker compose down --volumes` deletes it.

## Develop

Backend (`backend/`, Python 3.14 with [uv](https://docs.astral.sh/uv/)):

| Command | Purpose |
| --- | --- |
| `uv run pytest` | All tests; integration tests start PostgreSQL in Docker |
| `uv run pytest -m "not integration"` | Unit and API tests only, no Docker |
| `uv run ruff check .` / `uv run mypy` | Lint and type-check |
| `uv run alembic revision --autogenerate -m "..."` | New migration (needs `DATABASE_URL`) |

Frontend (`frontend/`):

| Command | Purpose |
| --- | --- |
| `npm test` | Run the tests |
| `npm run lint` | Run ESLint |
| `npm run build` | Export static files to `out/` |

The NDA wording is read from `templates/` when the frontend is built, so build from a full
checkout of this repository.

## License

Released under the [MIT License](LICENSE).

The agreements in `templates/` are by Common Paper under CC BY 4.0, and the fonts in
`frontend/public/fonts/` are under the SIL Open Font License.
