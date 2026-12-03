#!/bin/sh
# Build and start Prelegal and its database, then wait until both are healthy.
set -eu
repo_root=$(CDPATH= cd "$(dirname "$0")/.." && pwd)
if [ ! -f "$repo_root/.env" ]; then
  echo "Missing $repo_root/.env. Copy .env.example to .env and fill it in." >&2
  exit 1
fi
docker compose --project-directory "$repo_root" up --build --detach --wait
echo "Prelegal is running at http://localhost:8001"
