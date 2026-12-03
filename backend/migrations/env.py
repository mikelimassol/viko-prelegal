"""Run Alembic migrations against the application database.

The URL comes from ``sqlalchemy.url`` when a caller (such as the tests) sets it, and
otherwise from the required ``DATABASE_URL`` environment variable.
"""

from logging.config import fileConfig
from os import environ

from alembic import context
from sqlalchemy import (
    engine_from_config,
    pool,
)

from repositories.models import Base

config = context.config

if config.config_file_name is not None:
    fileConfig(fname=config.config_file_name)

# Tests set the URL on the config; everywhere else it comes from the environment.
if not config.get_main_option(name="sqlalchemy.url"):
    config.set_main_option(
        name="sqlalchemy.url",
        value=environ["DATABASE_URL"].replace("%", "%%"),
    )

target_metadata = Base.metadata


def run_migrations_offline() -> None:
    """Emit the migration SQL without connecting to a database."""
    context.configure(
        url=config.get_main_option(name="sqlalchemy.url"),
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        compare_type=True,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    """Connect to the database and apply the migrations in one transaction."""
    connectable = engine_from_config(
        configuration=config.get_section(
            name=config.config_ini_section,
            default={},
        ),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            compare_type=True,
        )
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
