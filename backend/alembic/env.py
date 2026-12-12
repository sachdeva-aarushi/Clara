"""Alembic environment configuration loading DATABASE_URL from app settings."""

from logging.config import fileConfig

from alembic import context
from sqlalchemy import create_engine, pool

from app.core.config import get_settings
from app.db.session import normalize_database_url
from app.models import Base  # noqa: F401 - ensures all ORM models register on Base.metadata

config = context.config

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def _resolve_migration_url(*, offline: bool) -> str:
    settings = get_settings()
    if settings.is_database_configured:
        return normalize_database_url(settings.database_url)
    if offline:
        fallback_url = config.get_main_option("sqlalchemy.url")
        if fallback_url:
            return fallback_url
        return "postgresql+psycopg://postgres:postgres@localhost:5432/postgres"
    raise RuntimeError(
        "DATABASE_URL is not configured. Set a valid PostgreSQL connection string "
        "in backend/.env or environment variables before running migrations."
    )


def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode (SQL script emission)."""
    url = _resolve_migration_url(offline=True)
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        compare_type=True,
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    """Run migrations in 'online' mode against a live database."""
    url = _resolve_migration_url(offline=False)
    connectable = create_engine(url, poolclass=pool.NullPool)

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
