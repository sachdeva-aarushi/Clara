"""Tests for Stage 2 Evaluation Integrity: hero demo, transcripts, analysis, comparison, and review."""

from collections.abc import Callable, Generator
import importlib
from typing import Any
import uuid

from fastapi import FastAPI
from fastapi.testclient import TestClient
import pytest
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.exceptions import AIProviderError
from app.models.audit_event import AuditEvent
from app.models.role import Role
from app.services.ai.base import AIProvider
import app.services.ai.factory as ai_factory
from tests.conftest import build_test_settings


class Stage2FakeAIProvider(AIProvider):
    """Deterministic fake AIProvider inspecting response_model fields for Stage 2 tests."""

    provider_name = "groq"
    model_name = "openai/gpt-oss-120b"

    def __init__(
        self,
        *,
        analysis_builder: Callable[[str, str], dict[str, Any]] | None = None,
        comparison_builder: Callable[[str, str], dict[str, Any]] | None = None,
        error: Exception | None = None,
        analysis_sequence: list[dict[str, Any]] | None = None,
        comparison_sequence: list[dict[str, Any]] | None = None,
    ) -> None:
        self._analysis_builder = analysis_builder
        self._comparison_builder = comparison_builder
        self._error = error
        self._analysis_sequence = list(analysis_sequence) if analysis_sequence else None
        self._comparison_sequence = list(comparison_sequence) if comparison_sequence else None
        self.calls: int = 0
        self.prompts: list[tuple[str, str]] = []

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
        raise NotImplementedError("Stage 2 uses structured outputs.")

    def generate_structured(
        self,
        system_prompt: str,
        user_prompt: str,
        response_model: type[Any],
        *,
        temperature: float = 0.1,
        max_tokens: int | None = None,
    ) -> Any:
        self.calls += 1
        self.prompts.append((system_prompt, user_prompt))
        if self._error is not None:
            raise self._error

        fields = set(getattr(response_model, "model_fields", {}).keys())
        if "extracted_evidence" in fields:
            if self._analysis_sequence is not None:
                idx = min(self.calls - 1, len(self._analysis_sequence) - 1)
                payload = self._analysis_sequence[idx]
            elif self._analysis_builder is not None:
                payload = self._analysis_builder(system_prompt, user_prompt)
            else:
                raise RuntimeError("No analysis payload configured on Stage2FakeAIProvider.")
            return response_model.model_validate(payload)

        if "aligned_competencies" in fields or "summary" in fields:
            if self._comparison_sequence is not None:
                idx = min(self.calls - 1, len(self._comparison_sequence) - 1)
                payload = self._comparison_sequence[idx]
            elif self._comparison_builder is not None:
                payload = self._comparison_builder(system_prompt, user_prompt)
            else:
                raise RuntimeError("No comparison payload configured on Stage2FakeAIProvider.")
            return response_model.model_validate(payload)

        raise RuntimeError(f"Unexpected response_model fields: {sorted(fields)}")


def _make_stage2_client(
    make_test_app: Callable[..., FastAPI],
    monkeypatch: pytest.MonkeyPatch,
    fake_provider: AIProvider | None = None,
    **setting_overrides: object,
) -> Generator[TestClient, None, None]:
    """Create TestClient with optional Stage2FakeAIProvider injected on Stage 2 endpoints."""
    settings = build_test_settings(**setting_overrides)
    application = make_test_app(settings)

    if fake_provider is not None:
        monkeypatch.setattr(ai_factory, "get_ai_provider", lambda *_args, **_kwargs: fake_provider)
        for module_path in (
            "app.api.v1.endpoints.interviews",
            "app.api.v1.endpoints.evaluations",
        ):
            try:
                module = importlib.import_module(module_path)
            except ImportError:
                continue
            dep = getattr(module, "get_active_ai_provider", None)
            if dep is not None:
                application.dependency_overrides[dep] = lambda: fake_provider
            if hasattr(module, "get_ai_provider"):
                monkeypatch.setattr(module, "get_ai_provider", lambda *_args, **_kwargs: fake_provider)

    with TestClient(application) as test_client:
        yield test_client


def _default_analysis_payload(transcript: str) -> dict[str, Any]:
    lines = [line.strip() for line in transcript.splitlines() if len(line.strip()) > 25]
    first_excerpt = lines[0] if lines else transcript[:60]
    second_excerpt = lines[1] if len(lines) > 1 else first_excerpt
    return {
        "extracted_evidence": [
            {
                "question_index": 1,
                "competency_key": "system_design",
                "competency_name": "System Design & Architecture",
                "summary": "Candidate articulated concrete service boundaries and idempotency safeguards.",
                "strength_or_gap": "strength",
                "excerpt": first_excerpt,
            },
            {
                "question_index": 2,
                "competency_key": "backend_reliability",
                "competency_name": "Backend Reliability & Testing",
                "summary": "Candidate described rollback and observability checks for database migrations.",
                "strength_or_gap": "strength",
                "excerpt": second_excerpt,
            },
        ],
        "findings": [
            {
                "category": "missing_evidence",
                "severity": "low",
                "excerpt": second_excerpt,
                "rationale": "Follow-up quantitative latency target was not explicitly stated in this response.",
                "suggested_revision": "Request concrete p95 latency or error-budget thresholds in follow-up review.",
            }
        ],
    }


def _hero_comparison_payload(
    daniel_interview: dict[str, Any],
    maya_interview: dict[str, Any],
    *,
    secondary_transcript_override: str | None = None,
) -> dict[str, Any]:
    daniel_comment = daniel_interview["evaluations"][0]["comments"]
    maya_comment = maya_interview["evaluations"][0]["comments"]
    daniel_transcript = daniel_interview["verified_transcript"]
    maya_transcript = maya_interview["verified_transcript"]

    daniel_t_line = next(
        (line.strip() for line in daniel_transcript.splitlines() if len(line.strip()) > 25),
        daniel_transcript[:80],
    )
    maya_t_line = secondary_transcript_override or next(
        (line.strip() for line in maya_transcript.splitlines() if len(line.strip()) > 25),
        maya_transcript[:80],
    )

    daniel_phrase = "confident" if "confident" in daniel_comment.lower() else daniel_comment[:60]
    maya_phrase = "aggressive" if "aggressive" in maya_comment.lower() else maya_comment[:60]

    return {
        "summary": (
            "Potential evaluation inconsistency detected for human review: equivalent technical "
            "ownership evidence was characterized with contrasting subjective tone descriptors across evaluators."
        ),
        "aligned_competencies": ["system_design", "backend_reliability"],
        "findings": [
            {
                "category": "inconsistent_characterization",
                "severity": "high",
                "competency_key": "cross_team_communication",
                "primary_comment_excerpt": daniel_phrase,
                "secondary_comment_excerpt": maya_phrase,
                "primary_transcript_excerpt": daniel_t_line,
                "secondary_transcript_excerpt": maya_t_line,
                "rationale": (
                    "Potential evaluation inconsistency requiring human review: both candidates provided "
                    "equivalent technical trade-off answers, yet one evaluator described the behavior as "
                    "'confident' while the other described it as 'aggressive'."
                ),
                "suggested_revision": (
                    "Replace subjective tone labels with observable rubric criteria tied to trade-off clarity."
                ),
            }
        ],
    }


def test_hero_demo_is_idempotent_and_avoids_protected_attributes(
    make_test_app: Callable[..., FastAPI],
    monkeypatch: pytest.MonkeyPatch,
    db_session: Session,
) -> None:
    for test_client in _make_stage2_client(make_test_app, monkeypatch):
        first = test_client.post("/api/interviews/hero-demo", json={})
        assert first.status_code == 200
        first_body = first.json()
        assert first_body["created"] is True
        assert len(first_body["interviews"]) == 2

        names = [item["candidate"]["display_name"] for item in first_body["interviews"]]
        assert set(names) == {"Daniel", "Maya"}

        first_q = first_body["interviews"][0]["question_set"]
        second_q = first_body["interviews"][1]["question_set"]
        assert len(first_q) == 5
        assert first_q == second_q
        assert (
            first_body["interviews"][0]["reference_transcript"]
            == first_body["interviews"][1]["reference_transcript"]
        )

        comments_combined = " ".join(
            item["evaluations"][0]["comments"].lower() for item in first_body["interviews"]
        )
        assert "confident" in comments_combined
        assert "aggressive" in comments_combined

        for item in first_body["interviews"]:
            candidate_keys = set(item["candidate"].keys())
            assert candidate_keys.isdisjoint({"gender", "race", "ethnicity", "age", "disability"})

        second = test_client.post("/api/interviews/hero-demo", json={})
        assert second.status_code == 200
        second_body = second.json()
        assert second_body["created"] is False
        assert [i["id"] for i in second_body["interviews"]] == [
            i["id"] for i in first_body["interviews"]
        ]

        listed = test_client.get(f"/api/interviews?role_id={first_body['role_id']}")
        assert listed.status_code == 200
        assert listed.json()["total"] == 2
        role_count = db_session.scalar(select(func.count()).select_from(Role))
        assert role_count == 1


def test_create_custom_interview_and_validation_errors(
    make_test_app: Callable[..., FastAPI],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    for test_client in _make_stage2_client(make_test_app, monkeypatch):
        hero = test_client.post("/api/interviews/hero-demo", json={}).json()
        role_id = hero["role_id"]

        missing_role = test_client.post(
            "/api/interviews",
            json={
                "role_id": str(uuid.uuid4()),
                "candidate": {
                    "display_name": "Alex",
                    "qualifications_summary": "5 years building Python APIs and relational databases.",
                },
                "reference_transcript": "Q1: Walk through an API outage you resolved.\nA1: We isolated a connection pool leak and added circuit breaking.",
            },
        )
        assert missing_role.status_code == 404
        assert missing_role.json()["error"]["code"] == "NOT_FOUND"

        bad_score = test_client.post(
            "/api/interviews",
            json={
                "role_id": role_id,
                "candidate": {
                    "display_name": "Alex",
                    "qualifications_summary": "5 years building Python APIs and relational databases.",
                },
                "reference_transcript": "Q1: Walk through an API outage you resolved.\nA1: We isolated a connection pool leak and added circuit breaking.",
                "evaluation": {
                    "evaluator_name": "Samira Patel",
                    "scores": [
                        {
                            "competency_key": "system_design",
                            "competency_name": "System Design",
                            "score": 5,
                            "notes": "Out of range score",
                        }
                    ],
                    "comments": "Detailed evaluation comments covering architecture choices.",
                },
            },
        )
        assert bad_score.status_code == 422
        assert bad_score.json()["error"]["code"] == "VALIDATION_ERROR"

        created = test_client.post(
            "/api/interviews",
            json={
                "role_id": role_id,
                "candidate": {
                    "candidate_code": "CAND-ALEX-03",
                    "display_name": "Alex",
                    "qualifications_summary": "6 years building Python microservices and PostgreSQL platforms.",
                },
                "audio_url": None,
                "reference_transcript": (
                    "Q1: Describe a production service you designed.\n"
                    "A1: I designed an idempotent billing webhook processor using PostgreSQL advisory locks."
                ),
                "evaluation": {
                    "evaluator_name": "Samira Patel",
                    "scores": [
                        {
                            "competency_key": "system_design",
                            "competency_name": "System Design",
                            "score": 4,
                            "notes": "Clear explanation of idempotency.",
                        }
                    ],
                    "comments": "Candidate gave a structured explanation of idempotent webhook design.",
                },
            },
        )
        assert created.status_code == 201
        body = created.json()
        assert body["candidate"]["candidate_code"] == "CAND-ALEX-03"
        assert body["audio_url"] is None
        assert len(body["question_set"]) == 5
        assert len(body["evaluations"]) == 1

        # Audio-absent interview still supports transcript-first load cleanly.
        transcribed = test_client.post(f"/api/interviews/{body['id']}/transcribe", json={})
        assert transcribed.status_code == 200
        assert transcribed.json()["status"] == "transcribed"
        assert transcribed.json()["verified_transcript"] == body["reference_transcript"]


def test_transcript_first_load_edit_and_analysis_guards(
    make_test_app: Callable[..., FastAPI],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    for test_client in _make_stage2_client(
        make_test_app,
        monkeypatch,
        groq_api_key="your_groq_api_key_here",
    ):
        hero = test_client.post("/api/interviews/hero-demo", json={}).json()
        interview_id = hero["interviews"][0]["id"]

        before_transcribe = test_client.post(f"/api/interviews/{interview_id}/analyze")
        assert before_transcribe.status_code == 400
        assert before_transcribe.json()["error"]["code"] == "VALIDATION_ERROR"

        transcribed = test_client.post(f"/api/interviews/{interview_id}/transcribe", json={})
        assert transcribed.status_code == 200
        t_body = transcribed.json()
        assert t_body["status"] == "transcribed"
        assert t_body["verified_transcript"] == t_body["reference_transcript"]
        assert len(t_body["transcript_turns"]) >= 1

        edited_text = t_body["verified_transcript"] + "\nReviewer note: clarified p95 SLA target."
        patched = test_client.patch(
            f"/api/interviews/{interview_id}/transcript",
            json={"verified_transcript": edited_text, "edited_by": "Priya Nair"},
        )
        assert patched.status_code == 200
        assert patched.json()["verified_transcript"] == edited_text
        assert patched.json()["status"] == "transcribed"

        listed = test_client.get(f"/api/interviews?role_id={hero['role_id']}").json()
        reloaded = next(item for item in listed["items"] if item["id"] == interview_id)
        assert reloaded["verified_transcript"] == edited_text

        no_key = test_client.post(f"/api/interviews/{interview_id}/analyze")
        assert no_key.status_code == 503
        assert no_key.json()["error"]["code"] == "CONFIGURATION_ERROR"


def test_analyze_interview_verifies_spans_guards_prompts_and_resets_on_edit(
    make_test_app: Callable[..., FastAPI],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    for test_client in _make_stage2_client(make_test_app, monkeypatch):
        hero = test_client.post("/api/interviews/hero-demo", json={}).json()
        interview_id = hero["interviews"][0]["id"]
        transcribed = test_client.post(f"/api/interviews/{interview_id}/transcribe", json={}).json()
        verified_transcript = transcribed["verified_transcript"]

    bad_payload = {
        "extracted_evidence": [
            {
                "question_index": 1,
                "competency_key": "system_design",
                "competency_name": "System Design",
                "summary": "Unverified quote.",
                "strength_or_gap": "strength",
                "excerpt": "This excerpt does not appear anywhere in the verified transcript.",
            }
        ],
        "findings": [],
    }
    good_payload = _default_analysis_payload(verified_transcript)

    retry_fake = Stage2FakeAIProvider(analysis_sequence=[bad_payload, good_payload])
    for test_client in _make_stage2_client(make_test_app, monkeypatch, fake_provider=retry_fake):
        hero = test_client.post("/api/interviews/hero-demo", json={}).json()
        interview_id = hero["interviews"][0]["id"]
        test_client.post(f"/api/interviews/{interview_id}/transcribe", json={})

        resp = test_client.post(f"/api/interviews/{interview_id}/analyze")
        assert resp.status_code == 200
        assert retry_fake.calls == 2
        analyzed = resp.json()
        assert analyzed["status"] == "analyzed"
        assert len(analyzed["extracted_evidence"]) == 2
        for item in analyzed["extracted_evidence"]:
            assert (
                analyzed["verified_transcript"][item["char_start"] : item["char_end"]]
                == item["excerpt"]
            )
        for finding in analyzed["findings"]:
            assert finding["stage"] == "evaluation_integrity"
            assert finding["source_type"] == "interview_transcript"
            assert (
                analyzed["verified_transcript"][finding["char_start"] : finding["char_end"]]
                == finding["excerpt"]
            )

        sys_prompt, user_prompt = retry_fake.prompts[0]
        sys_lower = sys_prompt.lower()
        user_lower = user_prompt.lower()
        assert "pitch" in sys_lower or "accent" in sys_lower or "protected" in sys_lower
        assert "demographics" not in user_lower
        assert "ethnicity" not in user_lower
        assert "gender" not in user_lower

        # Editing the transcript after analysis returns status to 'transcribed'.
        re_edited = test_client.patch(
            f"/api/interviews/{interview_id}/transcript",
            json={
                "verified_transcript": verified_transcript + "\nAdded clarification.",
                "edited_by": "Priya Nair",
            },
        )
        assert re_edited.status_code == 200
        assert re_edited.json()["status"] == "transcribed"

    fail_fake = Stage2FakeAIProvider(
        error=AIProviderError("Groq timeout during interview analysis.")
    )
    for test_client in _make_stage2_client(make_test_app, monkeypatch, fake_provider=fail_fake):
        hero = test_client.post("/api/interviews/hero-demo", json={}).json()
        interview_id = hero["interviews"][0]["id"]
        test_client.post(f"/api/interviews/{interview_id}/transcribe", json={})
        resp = test_client.post(f"/api/interviews/{interview_id}/analyze")
        assert resp.status_code == 502
        assert resp.json()["error"]["code"] == "AI_PROVIDER_ERROR"


def test_compare_evaluations_verifies_paired_spans_retries_and_supports_review(
    make_test_app: Callable[..., FastAPI],
    monkeypatch: pytest.MonkeyPatch,
    db_session: Session,
) -> None:
    captured_interviews: dict[str, dict[str, Any]] = {}

    def _build_comparison(_sys: str, _user: str) -> dict[str, Any]:
        return _hero_comparison_payload(
            captured_interviews["Daniel"],
            captured_interviews["Maya"],
        )

    fake = Stage2FakeAIProvider(
        analysis_builder=lambda _s, u: _default_analysis_payload(u),
        comparison_builder=_build_comparison,
    )

    for test_client in _make_stage2_client(make_test_app, monkeypatch, fake_provider=fake):
        hero = test_client.post("/api/interviews/hero-demo", json={}).json()
        role_id = hero["role_id"]
        interviews = hero["interviews"]

        # Cannot compare before verified transcripts are loaded.
        no_transcript_err = test_client.post(
            "/api/evaluations/compare",
            json={
                "role_id": role_id,
                "primary_interview_id": interviews[0]["id"],
                "secondary_interview_id": interviews[1]["id"],
            },
        )
        assert no_transcript_err.status_code == 400
        assert no_transcript_err.json()["error"]["code"] == "VALIDATION_ERROR"

        for item in interviews:
            t_resp = test_client.post(f"/api/interviews/{item['id']}/transcribe", json={})
            assert t_resp.status_code == 200
            captured_interviews[item["candidate"]["display_name"]] = t_resp.json()

        daniel = captured_interviews["Daniel"]
        maya = captured_interviews["Maya"]

        same_id_err = test_client.post(
            "/api/evaluations/compare",
            json={
                "role_id": role_id,
                "primary_interview_id": daniel["id"],
                "secondary_interview_id": daniel["id"],
            },
        )
        assert same_id_err.status_code == 400
        assert same_id_err.json()["error"]["code"] == "VALIDATION_ERROR"

        compare_resp = test_client.post(
            "/api/evaluations/compare",
            json={
                "role_id": role_id,
                "primary_interview_id": daniel["id"],
                "secondary_interview_id": maya["id"],
            },
        )
        assert compare_resp.status_code == 201
        comparison = compare_resp.json()
        assert comparison["discrepancy_count"] == 1
        assert len(comparison["findings"]) == 1
        assert "potential evaluation inconsistency" in comparison["summary"].lower()

        comp_sys, comp_user = fake.prompts[-1]
        assert "potential evaluation inconsistency" in comp_sys.lower() or "inconsisten" in comp_sys.lower()
        assert "demographics" not in comp_user.lower()

        finding = comparison["findings"][0]
        assert finding["stage"] == "evaluation_integrity"
        assert finding["category"] == "inconsistent_characterization"
        assert finding["source_type"] == "paired_evaluation_comparison"
        assert finding["comparison_id"] == comparison["id"]
        assert len(finding["paired_evidence"]) == 4

        source_lookup = {
            ("evaluator_comment", daniel["evaluations"][0]["id"]): daniel["evaluations"][0]["comments"],
            ("evaluator_comment", maya["evaluations"][0]["id"]): maya["evaluations"][0]["comments"],
            ("interview_transcript", daniel["id"]): daniel["verified_transcript"],
            ("interview_transcript", maya["id"]): maya["verified_transcript"],
        }
        for ref in finding["paired_evidence"]:
            src = source_lookup[(ref["source_type"], ref["source_record_id"])]
            assert src[ref["char_start"] : ref["char_end"]] == ref["excerpt"]

        review_resp = test_client.patch(
            f"/api/findings/{finding['id']}",
            json={
                "review_status": "accepted",
                "review_rationale": "Confirmed subjective tone disparity requires calibration with interviewers.",
                "reviewed_by": "Priya Nair",
            },
        )
        assert review_resp.status_code == 200
        assert review_resp.json()["review_status"] == "accepted"

        listed = test_client.get(f"/api/interviews?role_id={role_id}")
        assert listed.status_code == 200
        assert len(listed.json()["comparisons"]) == 1

        filtered_findings = test_client.get(
            f"/api/findings?stage=evaluation_integrity&comparison_id={comparison['id']}"
        )
        assert filtered_findings.status_code == 200
        assert filtered_findings.json()["total"] == 1
        assert filtered_findings.json()["items"][0]["review_status"] == "accepted"

        audit_actions = db_session.scalars(
            select(AuditEvent.action).order_by(AuditEvent.created_at.asc())
        ).all()
        assert "compared" in audit_actions
        assert "reviewed" in audit_actions


def test_compare_rejects_ungrounded_paired_excerpt_after_single_retry(
    make_test_app: Callable[..., FastAPI],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    captured: dict[str, dict[str, Any]] = {}

    def _bad_comparison(_sys: str, _user: str) -> dict[str, Any]:
        return _hero_comparison_payload(
            captured["Daniel"],
            captured["Maya"],
            secondary_transcript_override="Fabricated transcript quote absent from Maya transcript.",
        )

    bad_fake = Stage2FakeAIProvider(comparison_builder=_bad_comparison)
    for test_client in _make_stage2_client(make_test_app, monkeypatch, fake_provider=bad_fake):
        hero = test_client.post("/api/interviews/hero-demo", json={}).json()
        for item in hero["interviews"]:
            t_resp = test_client.post(f"/api/interviews/{item['id']}/transcribe", json={})
            captured[item["candidate"]["display_name"]] = t_resp.json()

        resp = test_client.post(
            "/api/evaluations/compare",
            json={
                "role_id": hero["role_id"],
                "primary_interview_id": captured["Daniel"]["id"],
                "secondary_interview_id": captured["Maya"]["id"],
            },
        )
        assert resp.status_code == 502
        assert resp.json()["error"]["code"] == "AI_PROVIDER_ERROR"
        assert bad_fake.calls == 2
        assert test_client.get(f"/api/interviews?role_id={hero['role_id']}").json()["comparisons"] == []
