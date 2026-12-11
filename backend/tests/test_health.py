"""Tests for GET /api/health contract and Groq-only AI policy."""

from datetime import datetime
from pathlib import Path
from typing import Callable

from fastapi import FastAPI
from fastapi.testclient import TestClient
from pytest import MonkeyPatch

from app.core.config import Settings
import app.db.session as db_session_module
from tests.conftest import build_test_settings

BACKEND_ROOT = Path(__file__).resolve().parents[1]


def test_health_ok_when_database_connected_and_groq_unconfigured(
    make_test_app: Callable[..., FastAPI],
) -> None:
    """GET /api/health returns status='ok' when SQLite SELECT 1 succeeds."""
    settings = build_test_settings(
        database_url="sqlite+pysqlite:///:memory:",
        groq_api_key="your_gro",
    )
    application = make_test_app(settings)

    with TestClient(application) as client:
        response = client.get("/api/health")

    assert response.status_code == 200
    payload = response.json()

    assert payload["status"] == "ok"
    assert payload["service"] == "clara-backend"
    assert payload["version"] == "0.1.0"
    assert payload["environment"] == "test"
    assert payload["demo_mode"] is True
    assert payload["timestamp"].endswith("Z")
    datetime.fromisoformat(payload["timestamp"].replace("Z", "+00:00"))

    assert payload["database"] == {
        "status": "connected",
        "detail": None,
    }
    assert payload["ai"] == {
        "provider": "groq",
        "model": "openai/gpt-oss-120b",
        "configured": False,
    }


def test_health_degraded_when_database_unconfigured(
    make_test_app: Callable[..., FastAPI],
) -> None:
    """GET /api/health returns status='degraded' when DATABASE_URL is absent or placeholder."""
    for db_url in (
        "",
        "postgresql+psycopg://postgres:YOUR_DB_PASSWORD@YOUR_HOST:5432/postgres",
    ):
        settings = build_test_settings(database_url=db_url, groq_api_key="gsk_test_12345")
        application = make_test_app(settings)

        with TestClient(application) as client:
            response = client.get("/api/health")

        assert response.status_code == 200
        payload = response.json()
        assert payload["status"] == "degraded"
        assert payload["database"]["status"] == "unconfigured"
        assert payload["database"]["detail"] is not None
        assert payload["ai"]["provider"] == "groq"
        assert payload["ai"]["configured"] is True


def test_health_degraded_when_database_disconnected_and_sanitizes_credentials(
    make_test_app: Callable[..., FastAPI],
    monkeypatch: MonkeyPatch,
) -> None:
    """GET /api/health reports disconnected and never leaks DB credentials in detail."""

    class _BrokenEngine:
        def connect(self) -> object:
            raise RuntimeError(
                "connection failed for postgresql+psycopg://postgres:supersecret@db.host:5432/postgres"
            )

    monkeypatch.setattr(db_session_module, "get_engine", lambda _s=None: _BrokenEngine())

    settings = build_test_settings(
        database_url="postgresql+psycopg://postgres:supersecret@db.host:5432/postgres"
    )
    application = make_test_app(settings)

    with TestClient(application) as client:
        response = client.get("/api/health")

    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "degraded"
    assert payload["database"]["status"] == "disconnected"
    detail = payload["database"]["detail"]
    assert detail is not None
    assert "supersecret" not in detail


def test_health_ai_configured_flags_placeholders_false(
    make_test_app: Callable[..., FastAPI],
) -> None:
    """Placeholder Groq keys must report ai.configured=False while valid keys report True."""
    for placeholder in ("", "your_gro", "your_groq_api_key_here", "replace_me"):
        settings = build_test_settings(
            database_url="sqlite+pysqlite:///:memory:",
            groq_api_key=placeholder,
        )
        with TestClient(make_test_app(settings)) as client:
            payload = client.get("/api/health").json()
        assert payload["ai"]["configured"] is False

    configured_settings = build_test_settings(
        database_url="sqlite+pysqlite:///:memory:",
        groq_api_key="gsk_test_live_1234567890",
        groq_model="openai/gpt-oss-120b",
    )
    with TestClient(make_test_app(configured_settings)) as client:
        payload = client.get("/api/health").json()
    assert payload["ai"] == {
        "provider": "groq",
        "model": "openai/gpt-oss-120b",
        "configured": True,
    }


def test_no_gemini_packages_or_env_vars_present() -> None:
    """Ensure backend dependencies, .env.example, and Settings contain zero Gemini artifacts."""
    requirements_text = (BACKEND_ROOT / "requirements.txt").read_text(encoding="utf-8").lower()
    env_example_text = (BACKEND_ROOT / ".env.example").read_text(encoding="utf-8").lower()

    assert "gemini" not in requirements_text
    assert "google-generativeai" not in requirements_text
    assert "google-genai" not in requirements_text

    assert "gemini" not in env_example_text
    assert "ai_provider=groq" in env_example_text
    assert "groq_api_key=" in env_example_text
    assert "groq_model=" in env_example_text
    assert "groq_base_url=" in env_example_text

    field_names = set(Settings.model_fields.keys())
    assert not any("gemini" in name.lower() for name in field_names)
