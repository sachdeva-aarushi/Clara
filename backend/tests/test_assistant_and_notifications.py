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
        assert body["ai_provider"] == "groq"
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
        assert "organization_workforce_summary" in fake.prompts[1]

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
