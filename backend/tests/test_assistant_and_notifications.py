"""Tests for interview audio upload, Talk to Clara assistant, and persisted notifications."""

from collections.abc import Callable
from typing import Any, TypeVar
from urllib.parse import quote

from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import BaseModel
import pytest
from sqlalchemy.orm import Session

from app.api.v1.endpoints.assistant import get_active_ai_provider
from app.core.config import get_settings
from app.core.exceptions import AIProviderError, ConfigurationError
from app.schemas.assistant import AssistantCitation, AssistantLLMOutput
from app.seed.run import seed_foundation
from app.services.ai.base import AIProvider
from app.services.evaluation_integrity.analyzer import _AUDIO_UPLOAD_DIR
from app.services.evaluation_integrity.hero_seed import seed_hero_demo
from app.services.workforce_equity.workforce_seed import seed_workforce_equity
from tests.conftest import build_test_settings

ModelT = TypeVar("ModelT", bound=BaseModel)


class AssistantFakeProvider(AIProvider):
    provider_name = "groq"
    model_name = "openai/gpt-oss-120b"

    def __init__(self) -> None:
        self.prompts: list[str] = []

    def is_configured(self) -> bool:
        return True

    def generate_text(
        self,
        system_prompt: str,
        user_prompt: str,
        *,
        temperature: float = 0.0,
    ) -> str:
        return ""

    def generate_structured(
        self,
        system_prompt: str,
        user_prompt: str,
        response_model: type[ModelT],
        *,
        temperature: float = 0.0,
    ) -> ModelT:
        self.prompts.append(user_prompt)
        return AssistantLLMOutput(
            answer="The evaluation comparison flagged a potential inconsistency requiring human review.",
            citations=[
                AssistantCitation(
                    source_type="evaluation",
                    record_id="demo-record",
                    label="Evaluator Comment",
                    excerpt="Daniel came across as confident and decisive",
                )
            ],
        )  # type: ignore[return-value]


class StructuredOutputFallbackProvider(AssistantFakeProvider):
    def __init__(self, *, structured_output_unsupported: bool) -> None:
        super().__init__()
        self.structured_output_unsupported = structured_output_unsupported
        self.structured_calls = 0
        self.text_calls = 0

    def generate_text(
        self,
        system_prompt: str,
        user_prompt: str,
        *,
        temperature: float = 0.0,
        max_tokens: int | None = None,
    ) -> str:
        self.text_calls += 1
        return "Clara fallback answer."

    def generate_structured(
        self,
        system_prompt: str,
        user_prompt: str,
        response_model: type[ModelT],
        *,
        temperature: float = 0.0,
        max_tokens: int | None = None,
    ) -> ModelT:
        self.structured_calls += 1
        details: dict[str, Any] = {"status_code": 400}
        if self.structured_output_unsupported:
            details["structured_output_unsupported"] = True
        raise AIProviderError("Internal provider bad request.", details=details)


def test_interview_audio_upload_validation_and_stream(
    client: TestClient,
    db_session: Session,
) -> None:
    seed_foundation(db_session)
    hero = seed_hero_demo(db_session)
    db_session.commit()

    interview_id = str(hero["interview_ids"][0])

    # Reject invalid extension
    bad_ext = client.post(
        f"/api/interviews/{interview_id}/audio",
        files={"file": ("notes.txt", b"not audio", "text/plain")},
    )
    assert bad_ext.status_code == 400
    assert bad_ext.json()["error"]["code"] == "VALIDATION_ERROR"

    # Reject empty audio
    empty_audio = client.post(
        f"/api/interviews/{interview_id}/audio",
        files={"file": ("empty.mp3", b"", "audio/mpeg")},
    )
    assert empty_audio.status_code == 400

    # Accept valid .mp3 upload and stream it back
    uploaded_bytes = b"ID3\x03\x00\x00\x00\x00\x00\x00test-mp3-frame"
    ok_upload = client.post(
        f"/api/interviews/{interview_id}/audio",
        files={"file": ("daniel_q1.mp3", uploaded_bytes, "audio/mpeg")},
    )
    assert ok_upload.status_code == 200
    assert ok_upload.json()["audio_url"] == f"/api/interviews/{interview_id}/audio-file"

    stream_resp = client.get(f"/api/interviews/{interview_id}/audio-file")
    assert stream_resp.status_code == 200
    assert stream_resp.content == uploaded_bytes

    # Cleanup uploaded test artifact
    saved = _AUDIO_UPLOAD_DIR / f"{interview_id}.mp3"
    if saved.exists():
        saved.unlink()


def test_assistant_chat_and_notifications(
    make_test_app: Callable[..., FastAPI],
    monkeypatch: pytest.MonkeyPatch,
    db_session: Session,
) -> None:
    seed_foundation(db_session)
    seed_hero_demo(db_session)
    seed_workforce_equity(db_session)
    db_session.commit()

    # 1. Missing Groq key returns explicit 503 CONFIGURATION_ERROR
    app_no_key = make_test_app()
    monkeypatch.setenv("GROQ_API_KEY", "")
    app_no_key.dependency_overrides[get_settings] = lambda: build_test_settings(
        groq_api_key=""
    )
    with TestClient(app_no_key) as no_key_client:
        err_resp = no_key_client.post(
            "/api/assistant/chat",
            json={
                "question": "Why was this interview flagged?",
                "page_context": "evaluation_integrity",
            },
        )
        assert err_resp.status_code == 503
        assert err_resp.json()["error"]["code"] == "CONFIGURATION_ERROR"
        assert "Clara" in err_resp.json()["error"]["message"]
        assert "GROQ" not in str(err_resp.json())

        malformed_resp = no_key_client.post(
            "/api/assistant/chat",
            json={"question": "x", "page_context": "invalid"},
        )
        assert malformed_resp.status_code == 422
        assert malformed_resp.json()["error"]["message"] == "Request validation failed."

        # Notifications work deterministically even without Groq key
        notif_resp = no_key_client.get("/api/notifications")
        assert notif_resp.status_code == 200
        notif_body = notif_resp.json()
        assert notif_body["total"] >= 2
        assert any(
            item["target_href"] in ("/evaluation-integrity", "/workforce-equity", "/role-integrity")
            for item in notif_body["items"]
        )

    # 2. With Fake AI Provider, Talk to Clara returns grounded answer + citations
    fake = AssistantFakeProvider()
    app_ok = make_test_app()
    app_ok.dependency_overrides[get_settings] = lambda: build_test_settings(
        groq_api_key="gsk_test_fixture_key"
    )
    app_ok.dependency_overrides[get_active_ai_provider] = lambda: fake
    with TestClient(app_ok) as ok_client:
        chat_resp = ok_client.post(
            "/api/assistant/chat",
            json={
                "question": "Which feedback statements were inconsistent?",
                "page_context": "evaluation_integrity",
            },
        )
        assert chat_resp.status_code == 200
        body = chat_resp.json()
        assert "ai_provider" not in body
        assert "ai_model" not in body
        assert len(body["citations"]) == 1
        assert "demographic_group" not in fake.prompts[0]

        wf_chat = ok_client.post(
            "/api/assistant/chat",
            json={
                "question": "What workforce disparity requires attention?",
                "page_context": "workforce_equity",
            },
        )
        assert wf_chat.status_code == 200
        assert "workforce_intelligence" in fake.prompts[1]

        # Off-topic math/chatter is blocked deterministically without calling LLM
        calls_before = len(fake.prompts)
        off_topic = ok_client.post(
            "/api/assistant/chat",
            json={
                "question": "whats 2+2 meow moew",
                "page_context": "evaluation_integrity",
            },
        )
        assert off_topic.status_code == 200
        assert "Out of inspection scope" in off_topic.json()["answer"]
        assert len(fake.prompts) == calls_before

        greeting = ok_client.post(
            "/api/assistant/chat",
            json={
                "question": "yo clara",
                "page_context": "evaluation_integrity",
            },
        )
        assert greeting.status_code == 200
        assert "Clara Inspection Desk active" in greeting.json()["answer"]
        assert len(fake.prompts) == calls_before


def test_assistant_fallback_only_for_unsupported_structured_output(
    make_test_app: Callable[..., FastAPI],
    db_session: Session,
) -> None:
    seed_foundation(db_session)
    seed_hero_demo(db_session)
    seed_workforce_equity(db_session)
    db_session.commit()

    for unsupported, expected_status in ((True, 200), (False, 502)):
        provider = StructuredOutputFallbackProvider(
            structured_output_unsupported=unsupported
        )
        application = make_test_app(
            build_test_settings(groq_api_key="gsk_test_fixture_key")
        )
        application.dependency_overrides[get_active_ai_provider] = lambda: provider

        with TestClient(application) as test_client:
            response = test_client.post(
                "/api/assistant/chat",
                json={
                    "question": "Which interview evidence needs review?",
                    "page_context": "evaluation_integrity",
                },
            )

        assert response.status_code == expected_status
        if unsupported:
            assert response.json()["answer"] == "Clara fallback answer."
            assert provider.text_calls == 1
        else:
            assert response.json()["error"]["message"] == (
                "Clara couldn't complete that request. Please try again."
            )
            assert provider.text_calls == 0


def test_five_scripted_workforce_questions_fall_back_without_provider(
    make_test_app: Callable[..., FastAPI],
    db_session: Session,
) -> None:
    seed_foundation(db_session)
    seed_workforce_equity(db_session)
    db_session.commit()

    provider = StructuredOutputFallbackProvider(
        structured_output_unsupported=False
    )
    application = make_test_app(
        build_test_settings(groq_api_key="gsk_test_fixture_key")
    )
    application.dependency_overrides[get_active_ai_provider] = lambda: provider
    questions = [
        "How is gender representation distributed across our engineering department, and are there any noticeable gaps between junior and senior positions?",
        "Are there any significant salary differences between male and female employees working at comparable levels and in similar roles? Highlight any patterns that need investigation.",
        "Over the last six months, have we observed any differences in hiring outcomes between male and female candidates? Are there stages in the recruitment process where these differences become more apparent?",
        "What percentage of leadership positions in our organization are held by women? How does this compare with overall workforce representation?",
        "Based on our hiring, compensation, and promotion data, what are the three biggest potential gender-equity concerns our organization should investigate?",
    ]

    with TestClient(application) as test_client:
        responses = [
            test_client.post(
                "/api/assistant/chat",
                json={
                    "question": question,
                    "page_context": "workforce_equity",
                },
            )
            for question in questions
        ]

    assert all(response.status_code == 200 for response in responses)
    answers = [response.json()["answer"] for response in responses]
    assert "Engineering" in answers[0]
    assert "like-for-like" in answers[1]
    assert "six-month window" in answers[2]
    assert "leadership positions" in answers[3]
    assert "deterministic checks" in answers[4]
    assert provider.structured_calls == 0
    assert provider.text_calls == 0

    unavailable_application = make_test_app(
        build_test_settings(groq_api_key="")
    )

    def missing_provider() -> AIProvider:
        raise ConfigurationError("AI provider is not configured.")

    unavailable_application.dependency_overrides[get_active_ai_provider] = (
        missing_provider
    )
    with TestClient(unavailable_application) as test_client:
        response = test_client.post(
            "/api/assistant/chat",
            json={
                "question": questions[0],
                "page_context": "workforce_equity",
            },
        )
    assert response.status_code == 200
    assert "Engineering" in response.json()["answer"]
