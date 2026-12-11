"""Shared pytest fixtures for isolated Clara backend tests."""

from collections.abc import Callable, Generator
from pathlib import Path
import sys

from fastapi import FastAPI
from fastapi.testclient import TestClient
import pytest
from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.core.config import Settings, get_settings  # noqa: E402
from app.db.base import Base  # noqa: E402
import app.db.session as db_session_module  # noqa: E402
from app.db.session import get_db  # noqa: E402
from app.main import create_app  # noqa: E402
import app.models  # noqa: E402, F401  Ensure all ORM models are registered on Base.metadata


@pytest.fixture(autouse=True)
def _thread_safe_sqlite_engine_cache(monkeypatch: pytest.MonkeyPatch) -> Generator[None, None, None]:
    """Ensure SQLite test engines tolerate FastAPI sync threadpool execution cleanly."""
    original_build_engine = db_session_module._build_engine

    def _test_build_engine(database_url: str) -> Engine:
        if database_url.lower().startswith("sqlite"):
            return create_engine(
                database_url,
                connect_args={"check_same_thread": False},
                poolclass=StaticPool,
            )
        return original_build_engine(database_url)

    monkeypatch.setattr(db_session_module, "_build_engine", _test_build_engine)
    yield
    original_build_engine.cache_clear()


def build_test_settings(**overrides: object) -> Settings:
    """Construct deterministic Settings isolated from local .env files."""
    defaults: dict[str, object] = {
        "app_env": "test",
        "demo_mode": True,
        "cors_origins": "http://localhost:3000",
        "database_url": "",
        "ai_provider": "groq",
        "groq_api_key": "",
        "groq_model": "openai/gpt-oss-120b",
        "groq_base_url": "https://api.groq.com/openai/v1",
    }
    defaults.update(overrides)
    return Settings(_env_file=None, **defaults)  # type: ignore[arg-type]


@pytest.fixture()
def db_session() -> Generator[Session, None, None]:
    """Provide an isolated in-memory SQLite session per test."""
    engine = create_engine(
        "sqlite+pysqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    session_factory = sessionmaker(
        bind=engine,
        autocommit=False,
        autoflush=False,
        expire_on_commit=False,
        class_=Session,
    )
    session = session_factory()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()


@pytest.fixture()
def make_test_app(
    db_session: Session,
) -> Callable[..., FastAPI]:
    """Factory creating a FastAPI app with get_db overridden to the test SQLite session."""

    def _make_app(settings: Settings | None = None) -> FastAPI:
        active_settings = settings or build_test_settings()
        application = create_app(active_settings)

        def _override_get_db() -> Generator[Session, None, None]:
            yield db_session

        application.dependency_overrides[get_settings] = lambda: active_settings
        application.dependency_overrides[get_db] = _override_get_db
        return application

    return _make_app


@pytest.fixture()
def client(make_test_app: Callable[..., FastAPI]) -> Generator[TestClient, None, None]:
    """Default TestClient backed by isolated test settings."""
    application = make_test_app()
    with TestClient(application) as test_client:
        yield test_client
