"""End-to-end tests for dynamic Interview Library CRUD, Groq Whisper STT, and lifecycle."""

from collections.abc import Callable
from typing import Any, TypeVar

from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import BaseModel
import pytest
from sqlalchemy.orm import Session

from app.api.v1.endpoints.interviews import get_active_ai_provider
from app.core.config import get_settings
from app.schemas.evaluation_integrity import (
    InterviewAnalysisLLMOutput,
    LLMInterviewEvidenceItem,
    LLMInterviewFinding,
)
from app.seed.run import seed_foundation
from app.services.ai.base import AIProvider
from app.services.evaluation_integrity.analyzer import _AUDIO_UPLOAD_DIR
from app.services.evaluation_integrity.hero_seed import seed_hero_demo
from tests.conftest import build_test_settings

ModelT = TypeVar("ModelT", bound=BaseModel)


class DynamicInterviewFakeProvider(AIProvider):
    provider_name = "groq"
    model_name = "openai/gpt-oss-120b"

    def is_configured(self) -> bool:
        return True

    def generate_text(
        self,
        system_prompt: str,
        user_prompt: str,
        *,
        temperature: float = 0.2,
        max_tokens: int | None = None,
    ) -> str:
        return ""

    def transcribe_audio(
        self,
        *,
        file_bytes: bytes,
        filename: str,
        model: str | None = None,
    ) -> dict[str, Any]:
        return {
            "text": "I enforce unique idempotency keys in PostgreSQL and monitor query plans.",
            "segments": [
                {
                    "start": 0.0,
                    "end": 12.0,
                    "text": "I enforce unique idempotency keys in PostgreSQL and monitor query plans.",
                }
            ],
            "model": model or "whisper-large-v3-turbo",
        }

    def generate_structured(
        self,
        system_prompt: str,
        user_prompt: str,
        response_model: type[ModelT],
        *,
        temperature: float = 0.1,
        max_tokens: int | None = None,
    ) -> ModelT:
        return InterviewAnalysisLLMOutput(
            extracted_evidence=[
                LLMInterviewEvidenceItem(
                    question_index=1,
                    competency_key="system_design",
                    competency_name="System Design & Architecture",
                    summary="Candidate explained PostgreSQL unique idempotency keys.",
                    strength_or_gap="strength",
                    excerpt="I enforce unique idempotency keys in PostgreSQL and monitor query plans.",
                )
            ],
            findings=[
                LLMInterviewFinding(
                    category="missing_evidence",
                    severity="low",
                    excerpt="[00:00 - 00:12] Speaker: I enforce unique idempotency keys in PostgreSQL and monitor query plans.",
                    rationale="Additional rubric questions were not covered in the short clip.",
                    suggested_revision="Request follow-up evidence for remaining rubric competencies.",
                )
            ],
        )  # type: ignore[return-value]


def test_dynamic_interview_lifecycle_audio_whisper_analysis_archive_delete(
    make_test_app: Callable[..., FastAPI],
    db_session: Session,
) -> None:
    seed_foundation(db_session)
    hero = seed_hero_demo(db_session)
    db_session.commit()
    role_id = str(hero["role"].id)

    app = make_test_app()
    fake = DynamicInterviewFakeProvider()
    app.dependency_overrides[get_settings] = lambda: build_test_settings(
        groq_api_key="gsk_test_fixture_key"
    )
    app.dependency_overrides[get_active_ai_provider] = lambda: fake

    with TestClient(app) as client:
        # 1. Create custom candidate & interview (not Daniel/Maya) without pre-existing transcript
        create_resp = client.post(
            "/api/interviews",
            json={
                "role_id": role_id,
                "candidate": {
                    "display_name": "Elena Rostova",
                    "candidate_code": "CAND-ELENA-03",
                    "qualifications_summary": "7 years distributed systems & PostgreSQL engineering.",
                },
                "interviewer_name": "Marcus Vance",
                "interviewer_designation": "Staff Engineer",
                "department": "Engineering",
                "interview_round": "Technical Panel",
                "remarks": "Scheduled via HR workspace.",
            },
        )
        assert create_resp.status_code == 201
        created = create_resp.json()
        interview_id = created["id"]
        assert created["candidate"]["display_name"] == "Elena Rostova"
        assert created["interviewer_name"] == "Marcus Vance"
        assert created["processing_stage"] == "scheduled"
        assert created["status"] == "scheduled"

        # 2. Edit metadata
        patch_resp = client.patch(
            f"/api/interviews/{interview_id}",
            json={
                "interview_round": "Final Technical Round",
                "remarks": "Updated round metadata.",
            },
        )
        assert patch_resp.status_code == 200
        assert patch_resp.json()["interview_round"] == "Final Technical Round"

        # 3. Upload MP3 audio
        upload_resp = client.post(
            f"/api/interviews/{interview_id}/audio",
            files={"file": ("elena_panel.mp3", b"ID3\x03\x00test-audio", "audio/mpeg")},
        )
        assert upload_resp.status_code == 200
        assert upload_resp.json()["processing_stage"] == "uploaded"

        # 4. Transcribe via Groq Whisper API
        stt_resp = client.post(f"/api/interviews/{interview_id}/transcribe-audio")
        assert stt_resp.status_code == 200
        stt_data = stt_resp.json()
        assert stt_data["status"] == "transcribed"
        assert stt_data["processing_stage"] == "transcript_review"
        assert "[00:00 - 00:12]" in stt_data["verified_transcript"]

        # 5. Analyze transcript
        analyze_resp = client.post(f"/api/interviews/{interview_id}/analyze")
        assert analyze_resp.status_code == 200
        analyzed = analyze_resp.json()
        assert analyzed["status"] == "analyzed"
        assert analyzed["processing_stage"] == "analysis_complete"
        assert len(analyzed["extracted_evidence"]) == 1
        assert len(analyzed["findings"]) == 1

        # 6. Archive & verify hidden from default list, visible with include_archived=true
        arch_resp = client.post(
            f"/api/interviews/{interview_id}/archive",
            json={"archived": True},
        )
        assert arch_resp.status_code == 200
        assert arch_resp.json()["is_archived"] is True

        active_list = client.get("/api/interviews").json()
        assert all(item["id"] != interview_id for item in active_list["items"])

        all_list = client.get("/api/interviews?include_archived=true").json()
        assert any(item["id"] == interview_id for item in all_list["items"])

        # 7. Delete permitted (no approved decision record)
        del_resp = client.delete(f"/api/interviews/{interview_id}")
        assert del_resp.status_code == 200
        assert del_resp.json()["deleted_id"] == interview_id

    saved_file = _AUDIO_UPLOAD_DIR / f"{interview_id}.mp3"
    if saved_file.exists():
        saved_file.unlink()
