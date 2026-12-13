"""Tests for configuration defaults, Groq adapter guardrails, error envelopes, and CORS."""

import json
from typing import Callable

from fastapi import FastAPI
from fastapi.testclient import TestClient
from groq import Groq
from httpx import Client as HttpxClient
from httpx import MockTransport, Request, Response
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


def test_gpt_oss_structured_request_uses_supported_payload_and_endpoint() -> None:
    class StructuredOutput(BaseModel):
        answer: str

    captured: dict[str, object] = {}

    def handle_request(request: Request) -> Response:
        captured["url"] = str(request.url)
        captured["payload"] = request.read().decode()
        return Response(
            200,
            json={
                "id": "chatcmpl-test",
                "object": "chat.completion",
                "created": 1,
                "model": "openai/gpt-oss-120b",
                "choices": [
                    {
                        "index": 0,
                        "message": {"role": "assistant", "content": '{"answer":"ok"}'},
                        "finish_reason": "stop",
                    }
                ],
                "usage": {
                    "prompt_tokens": 1,
                    "completion_tokens": 1,
                    "total_tokens": 2,
                },
            },
        )

    http_client = HttpxClient(transport=MockTransport(handle_request))
    client = Groq(
        api_key="gsk_test_key",
        base_url="https://api.groq.com",
        http_client=http_client,
    )
    provider = GroqAIProvider(
        api_key="gsk_test_key",
        model="openai/gpt-oss-120b",
        base_url="https://api.groq.com/openai/v1",
        client=client,
    )

    try:
        result = provider.generate_structured("system", "question", StructuredOutput)
    finally:
        http_client.close()

    payload = json.loads(str(captured["payload"]))
    assert result.answer == "ok"
    assert captured["url"] == "https://api.groq.com/openai/v1/chat/completions"
    assert payload["model"] == "openai/gpt-oss-120b"
    assert "max_tokens" not in payload
    assert payload["max_completion_tokens"] == 2500
    assert payload["reasoning_effort"] == "low"
    assert payload["response_format"]["type"] == "json_schema"
    assert payload["response_format"]["json_schema"]["strict"] is True
    assert payload["response_format"]["json_schema"]["schema"]["required"] == ["answer"]


def test_non_gpt_oss_text_request_keeps_compatible_token_parameter() -> None:
    captured: dict[str, str] = {}

    def handle_request(request: Request) -> Response:
        captured["payload"] = request.read().decode()
        return Response(
            200,
            json={
                "id": "chatcmpl-test",
                "object": "chat.completion",
                "created": 1,
                "model": "llama-3.3-70b-versatile",
                "choices": [
                    {
                        "index": 0,
                        "message": {"role": "assistant", "content": "ok"},
                        "finish_reason": "stop",
                    }
                ],
                "usage": {
                    "prompt_tokens": 1,
                    "completion_tokens": 1,
                    "total_tokens": 2,
                },
            },
        )

    http_client = HttpxClient(transport=MockTransport(handle_request))
    client = Groq(
        api_key="gsk_test_key",
        base_url="https://api.groq.com",
        http_client=http_client,
    )
    provider = GroqAIProvider(
        api_key="gsk_test_key",
        model="llama-3.3-70b-versatile",
        client=client,
    )

    try:
        assert provider.generate_text("system", "question", max_tokens=128) == "ok"
    finally:
        http_client.close()

    payload = json.loads(captured["payload"])
    assert payload["max_tokens"] == 128
    assert "max_completion_tokens" not in payload


def test_structured_request_failure_classifies_unsupported_format_without_exposing_body() -> None:
    class StructuredOutput(BaseModel):
        answer: str

    def handle_request(_request: Request) -> Response:
        return Response(
            400,
            json={
                "error": {
                    "message": "response_format json_schema is not supported for this model",
                    "type": "invalid_request_error",
                    "param": "response_format",
                    "code": "response_format_not_supported",
                }
            },
        )

    http_client = HttpxClient(transport=MockTransport(handle_request))
    client = Groq(
        api_key="gsk_test_key",
        base_url="https://api.groq.com",
        http_client=http_client,
    )
    provider = GroqAIProvider(
        api_key="gsk_test_key",
        model="custom-compatible-model",
        client=client,
    )

    try:
        with pytest.raises(AIProviderError) as exc_info:
            provider.generate_structured("system", "question", StructuredOutput)
    finally:
        http_client.close()

    assert exc_info.value.details == {
        "provider": "groq",
        "model": "custom-compatible-model",
        "status_code": 400,
        "structured_output_unsupported": True,
    }


@pytest.mark.parametrize(
    ("status_code", "error_code"),
    ((429, "rate_limit_exceeded"), (503, "internal_error")),
)
def test_provider_failures_preserve_internal_status(
    status_code: int,
    error_code: str,
) -> None:
    def handle_request(_request: Request) -> Response:
        return Response(
            status_code,
            json={
                "error": {
                    "message": "private provider diagnostic",
                    "type": "provider_error",
                    "code": error_code,
                }
            },
        )

    http_client = HttpxClient(transport=MockTransport(handle_request))
    client = Groq(
        api_key="gsk_test_key",
        base_url="https://api.groq.com",
        http_client=http_client,
    )
    provider = GroqAIProvider(
        api_key="gsk_test_key",
        model="openai/gpt-oss-120b",
        client=client,
    )

    try:
        with pytest.raises(AIProviderError) as exc_info:
            provider.generate_text("system", "question", max_tokens=128)
    finally:
        http_client.close()

    assert exc_info.value.details["status_code"] == status_code
    assert "private provider diagnostic" not in str(exc_info.value)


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
    caplog: pytest.LogCaptureFixture,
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
        if kind == "rate_limit":
            raise AIProviderError(
                "Groq rate limit response with private details.",
                details={
                    "provider": "groq",
                    "model": "internal-model-name",
                    "status_code": 429,
                },
            )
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
            ("ai", 502, "AI_PROVIDER_ERROR", None),
            ("db", 503, "DATABASE_ERROR", None),
            ("boom", 500, "INTERNAL_ERROR", None),
            ("rate_limit", 429, "AI_PROVIDER_ERROR", None),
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
            if kind in {"config", "ai", "rate_limit"}:
                assert "groq" not in body["error"]["message"].lower()
                assert "internal-model-name" not in str(body)

            if kind == "config":
                assert body["error"]["message"] == (
                    "Clara is not configured for this operation. Please contact your administrator."
                )
            elif kind == "ai":
                assert body["error"]["message"] == (
                    "Clara couldn't complete that request. Please try again."
                )
            elif kind == "rate_limit":
                assert body["error"]["message"] == (
                    "Clara is temporarily busy. Please try again shortly."
                )

        assert "Upstream Groq failure." in caplog.text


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


def test_cors_allows_loopback_dev_frontend_ports_but_not_in_production(
    make_test_app: Callable[..., FastAPI],
) -> None:
    development_app = make_test_app(
        build_test_settings(
            app_env="development",
            database_url="sqlite+pysqlite:///:memory:",
        )
    )
    with TestClient(development_app) as test_client:
        preflight = test_client.options(
            "/api/assistant/chat",
            headers={
                "Origin": "http://127.0.0.1:3035",
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "content-type",
            },
        )
        assert preflight.status_code == 200
        assert preflight.headers.get("access-control-allow-origin") == (
            "http://127.0.0.1:3035"
        )

        non_local_origin = test_client.options(
            "/api/assistant/chat",
            headers={
                "Origin": "https://unlisted.example.com",
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "content-type",
            },
        )
        assert non_local_origin.status_code == 400
        assert "access-control-allow-origin" not in non_local_origin.headers

    production_app = make_test_app(
        build_test_settings(
            app_env="production",
            cors_origins="https://clara.example.com",
            database_url="sqlite+pysqlite:///:memory:",
        )
    )
    with TestClient(production_app) as test_client:
        loopback_origin = test_client.get(
            "/api/health",
            headers={"Origin": "http://127.0.0.1:3035"},
        )
        assert "access-control-allow-origin" not in loopback_origin.headers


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
