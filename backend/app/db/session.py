"""Database engine, session management, and safe health probe."""

from collections.abc import Generator
from functools import lru_cache
import re
from typing import Literal
from urllib.parse import urlparse

from sqlalchemy import Engine, create_engine, text
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import Settings, get_settings
from app.core.exceptions import DatabaseError

DatabaseHealthStatus = Literal["connected", "disconnected", "unconfigured"]

_CREDENTIAL_URL_RE = re.compile(r"([a-zA-Z0-9+._-]+://)([^/@\s]+)@")


def normalize_database_url(database_url: str) -> str:
    """Normalize PostgreSQL URLs to use the installed psycopg (v3) driver."""
    cleaned = database_url.strip()
    if cleaned.startswith("postgres://"):
        return f"postgresql+psycopg://{cleaned[len('postgres://'):]}"
    if cleaned.startswith("postgresql://"):
        return f"postgresql+psycopg://{cleaned[len('postgresql://'):]}"
    return cleaned


def sanitize_database_error(exc: Exception, database_url: str = "") -> str:
    """Return a concise diagnostic string without leaking DB credentials."""
    raw = str(exc) or exc.__class__.__name__
    if database_url:
        raw = raw.replace(database_url, "[REDACTED_DATABASE_URL]")
    sanitized = _CREDENTIAL_URL_RE.sub(r"\1***@", raw)
    first_line = sanitized.splitlines()[0].strip()
    if len(first_line) > 200:
        first_line = f"{first_line[:197]}..."
    return f"{exc.__class__.__name__}: {first_line}"


@lru_cache(maxsize=4)
def _build_engine(database_url: str) -> Engine:
    normalized_url = normalize_database_url(database_url)
    connect_args: dict[str, object] = {}
    if normalized_url.lower().startswith("postgresql"):
        connect_args["connect_timeout"] = 5
        parsed = urlparse(normalized_url)
        host = (parsed.hostname or "").lower()
        if (
            "sslmode=" not in normalized_url.lower()
            and host not in {"", "localhost", "127.0.0.1", "::1"}
        ):
            connect_args["sslmode"] = "require"
    return create_engine(
        normalized_url,
        pool_pre_ping=True,
        pool_recycle=300,
        connect_args=connect_args,
    )


def get_engine(settings: Settings | None = None) -> Engine | None:
    """Return the cached SQLAlchemy Engine or None if DATABASE_URL is unconfigured."""
    active_settings = settings or get_settings()
    if not active_settings.is_database_configured:
        return None
    return _build_engine(active_settings.database_url.strip())


def get_session_factory(
    settings: Settings | None = None,
) -> sessionmaker[Session] | None:
    """Return a SQLAlchemy sessionmaker bound to the configured engine."""
    engine = get_engine(settings)
    if engine is None:
        return None
    return sessionmaker(
        bind=engine,
        autocommit=False,
        autoflush=False,
        expire_on_commit=False,
        class_=Session,
    )


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency yielding a database session per request."""
    session_factory = get_session_factory()
    if session_factory is None:
        raise DatabaseError(
            "Database is not configured.",
            details=None,
        )

    session = session_factory()
    try:
        yield session
    finally:
        session.close()


def check_database_health(
    settings: Settings | None = None,
) -> tuple[DatabaseHealthStatus, str | None]:
    """Probe database connectivity with SELECT 1 without raising unhandled errors."""
    active_settings = settings or get_settings()
    if not active_settings.is_database_configured:
        return ("unconfigured", "Database URL is not configured.")

    try:
        engine = get_engine(active_settings)
        if engine is None:
            return ("unconfigured", "Database URL is not configured.")
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return ("connected", None)
    except Exception as exc:
        return ("disconnected", sanitize_database_error(exc, active_settings.database_url))
