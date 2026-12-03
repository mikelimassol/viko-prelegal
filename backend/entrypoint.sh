#!/bin/sh
# Bring the schema up to date, then serve. A failed migration stops the container.
set -eu
alembic upgrade head
exec uvicorn main:create_app --factory --host 0.0.0.0 --port 8000
