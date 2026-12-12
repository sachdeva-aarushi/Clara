"""Tests for configuration defaults, Groq adapter guardrails, error envelopes, and CORS."""

from typing import Callable

from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import BaseModel
import pytest

from app.core.exceptions import (
    AIProviderError,
    ConfigurationError,
    DatabaseError,
    NotFoundError,
    ValidationError,
)
from app.db.session import normalize_database_url
from app.services.ai.factory import get_ai_provider
from app.services.ai.groq_provider import GroqAIProvider, normalize_groq_base_url
from tests.conftest import build_test_settings


def test_settings_defaults_and_cors_parsing() -> None:
    """Verify baseline Settings defaults match docs/api-contracts.md."""
    settings = build_test_settings(
        cors_origins="http://localhost:3000, https://clara.example.com "
    )

    assert settings.app_name == "clara-backend"
    assert settings.app_version == "0.1.0"
    assert settings.ai_provider == "groq"
    assert settings.groq_model == "openai/gpt-oss-120b"
    assert settings.groq_base_url == "https://api.groq.com/openai/v1"
    assert settings.transcription_mode == "verified_transcript"
    assert settings.max_upload_mb == 15
    assert settings.min_cohort_size == 10
    assert settings.cors_origin_list == [
        "http://localhost:3000",
        "https://clara.example.com",
    ]


def test_normalize_groq_base_url_prevents_duplicate_openai_v1() -> None:
    """GROQ_BASE_URL ending with /openai/v1 is normalized for groq.Groq."""
    assert normalize_groq_base_url("https://api.groq.com/openai/v1") == "https://api.groq.com"
    assert normalize_groq_base_url("https://api.groq.com/openai/v1/") == "https://api.groq.com"
    assert normalize_groq_base_url("https://api.groq.com") == "https://api.groq.com"
    assert normalize_groq_base_url("") == "https://api.groq.com"

    with pytest.raises(ConfigurationError) as exc_info:
        normalize_groq_base_url("not-a-valid-url")
    assert exc_info.value.code == "CONFIGURATION_ERROR"


def test_get_ai_provider_requires_groq_and_valid_key() -> None:
    """get_ai_provider rejects unsupported providers and missing/placeholder keys."""
    bad_provider = build_test_settings(ai_provider="gemini", groq_api_key="gsk_123")
    with pytest.raises(ConfigurationError):
        get_ai_provider(bad_provider)

    missing_key = build_test_settings(ai_provider="groq", groq_api_key="your_groq_api_key_here")
    with pytest.raises(ConfigurationError):
        get_ai_provider(missing_key)

    valid_settings = build_test_settings(
        ai_provider="groq",
        groq_api_key="gsk_test_key",
        groq_model="openai/gpt-oss-120b",
        groq_base_url="https://api.groq.com/openai/v1",
    )
    provider = get_ai_provider(valid_settings)
    assert isinstance(provider, GroqAIProvider)
    assert provider.is_configured() is True
    assert provider.base_url == "https://api.groq.com"


def test_error_envelope_for_404_route(client: TestClient) -> None:
    """Unknown API routes return Clara's standard error envelope."""
    response = client.get("/api/does-not-exist")

    assert response.status_code == 404
    assert response.json() == {
        "error": {
            "code": "NOT_FOUND",
            "message": "Not Found",
            "details": None,
        }
    }


def test_error_envelope_for_validation_custom_errors_and_unhandled_exceptions(
    make_test_app: Callable[..., FastAPI],
) -> None:
    """RequestValidationError, ClaraError subclasses, and 500s return the global envelope."""
    application = make_test_app(build_test_settings())

    class _ItemPayload(BaseModel):
        title: str

    @application.post("/api/_test/validate")
    def _validate_endpoint(payload: _ItemPayload) -> dict[str, str]:
        return {"title": payload.title}

    @application.get("/api/_test/error/{kind}")
    def _error_endpoint(kind: str) -> None:
        if kind == "validation":
            raise ValidationError("Invalid file type.", details={"ext": ".exe"})
        if kind == "not_found":
            raise NotFoundError("Role not found.", details={"role_id": "abc"})
        if kind == "config":
            raise ConfigurationError("Missing GROQ_API_KEY.")
        if kind == "ai":
            raise AIProviderError("Upstream Groq failure.", details={"provider": "groq"})
        if kind == "db":
            raise DatabaseError("Database unavailable.")
        raise RuntimeError("Boom")

    with TestClient(application, raise_server_exceptions=False) as test_client:
        val_resp = test_client.post("/api/_test/validate", json={})
        assert val_resp.status_code == 422
        val_body = val_resp.json()
        assert val_body["error"]["code"] == "VALIDATION_ERROR"
        assert val_body["error"]["message"] == "Request validation failed."
        assert isinstance(val_body["error"]["details"], list)

        cases = [
            ("validation", 400, "VALIDATION_ERROR", {"ext": ".exe"}),
            ("not_found", 404, "NOT_FOUND", {"role_id": "abc"}),
            ("config", 503, "CONFIGURATION_ERROR", None),
            ("ai", 502, "AI_PROVIDER_ERROR", {"provider": "groq"}),
            ("db", 503, "DATABASE_ERROR", None),
            ("boom", 500, "INTERNAL_ERROR", None),
        ]
        for kind, expected_status, expected_code, expected_details in cases:
            resp = test_client.get(f"/api/_test/error/{kind}")
            assert resp.status_code == expected_status
            body = resp.json()
            assert set(body.keys()) == {"error"}
            assert set(body["error"].keys()) == {"code", "message", "details"}
            assert body["error"]["code"] == expected_code
            assert isinstance(body["error"]["message"], str)
            assert body["error"]["details"] == expected_details


def test_cors_headers_allow_configured_origin_and_block_unlisted(
    make_test_app: Callable[..., FastAPI],
) -> None:
    """CORS middleware reflects configured frontend origin and omits unlisted origins."""
    settings = build_test_settings(
        database_url="sqlite+pysqlite:///:memory:",
        cors_origins="http://localhost:3000",
    )
    application = make_test_app(settings)

    with TestClient(application) as test_client:
        allowed = test_client.get(
            "/api/health",
            headers={"Origin": "http://localhost:3000"},
        )
        assert allowed.status_code == 200
        assert allowed.headers.get("access-control-allow-origin") == "http://localhost:3000"

        disallowed = test_client.get(
            "/api/health",
            headers={"Origin": "https://evil.example.com"},
        )
        assert disallowed.status_code == 200
        assert "access-control-allow-origin" not in disallowed.headers


def test_cors_normalization_allowed_origins_and_production_wildcard_guard(
    make_test_app: Callable[..., FastAPI],
) -> None:
    """CORS parsing strips trailing slashes, supports ALLOWED_ORIGINS, and blocks '*' in prod."""
    prod_settings = build_test_settings(
        app_env="production",
        cors_origins="https://clara-app.vercel.app/, *, http://localhost:3000/",
        allowed_origins="https://preview-clara.vercel.app/",
    )
    assert prod_settings.cors_origin_list == [
        "https://clara-app.vercel.app",
        "http://localhost:3000",
        "https://preview-clara.vercel.app",
    ]

    application = make_test_app(prod_settings)
    with TestClient(application) as test_client:
        vercel_resp = test_client.get(
            "/api/health",
            headers={"Origin": "https://clara-app.vercel.app"},
        )
        assert vercel_resp.headers.get("access-control-allow-origin") == "https://clara-app.vercel.app"
        assert vercel_resp.headers.get("access-control-allow-credentials") == "true"

        evil_resp = test_client.get(
            "/api/health",
            headers={"Origin": "https://unlisted.example.com"},
        )
        assert "access-control-allow-origin" not in evil_resp.headers


def test_normalize_database_url_converts_postgres_schemes() -> None:
    """postgres:// and postgresql:// URLs normalize to postgresql+psycopg:// for psycopg3."""
    assert (
        normalize_database_url("postgres://user:pass@db.example.com:5432/postgres")
        == "postgresql+psycopg://user:pass@db.example.com:5432/postgres"
    )
    assert (
        normalize_database_url("postgresql://user:pass@db.example.com:5432/postgres?sslmode=require")
        == "postgresql+psycopg://user:pass@db.example.com:5432/postgres?sslmode=require"
    )
    assert (
        normalize_database_url("postgresql+psycopg://user:pass@localhost:5432/postgres")
        == "postgresql+psycopg://user:pass@localhost:5432/postgres"
    )
