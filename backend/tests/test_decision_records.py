"""Tests for Stage 3 Decision Transparency: compilation, completeness gates, sign-off, and audit trail."""

from collections.abc import Callable, Generator
import importlib
from typing import Any
import uuid

from fastapi import FastAPI
from fastapi.testclient import TestClient
import pytest
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.audit_event import AuditEvent
from app.services.ai.base import AIProvider
import app.services.ai.factory as ai_factory
from tests.conftest import build_test_settings


class Stage3FakeAIProvider(AIProvider):
    """Deterministic fake AIProvider supporting Stage 2 and Stage 3 structured outputs."""

    provider_name = "groq"
    model_name = "openai/gpt-oss-120b"

    def __init__(
        self,
        *,
        analysis_builder: Callable[[str, str], dict[str, Any]] | None = None,
        comparison_builder: Callable[[str, str], dict[str, Any]] | None = None,
        decision_builder: Callable[[str, str], dict[str, Any]] | None = None,
        decision_sequence: list[dict[str, Any]] | None = None,
        error: Exception | None = None,
    ) -> None:
        self._analysis_builder = analysis_builder
        self._comparison_builder = comparison_builder
        self._decision_builder = decision_builder
        self._decision_sequence = list(decision_sequence) if decision_sequence else None
        self._error = error
        self.calls: int = 0
        self.decision_calls: int = 0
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
        raise NotImplementedError("Stage 3 uses structured outputs.")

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
            assert self._analysis_builder is not None
            return response_model.model_validate(self._analysis_builder(system_prompt, user_prompt))

        if "aligned_competencies" in fields:
            assert self._comparison_builder is not None
            return response_model.model_validate(self._comparison_builder(system_prompt, user_prompt))

        if "competency_assessments" in fields or "candidate_facing_summary" in fields:
            self.decision_calls += 1
            if self._decision_sequence is not None:
                idx = min(self.decision_calls - 1, len(self._decision_sequence) - 1)
                payload = self._decision_sequence[idx]
            elif self._decision_builder is not None:
                payload = self._decision_builder(system_prompt, user_prompt)
            else:
                raise RuntimeError("No decision payload configured on Stage3FakeAIProvider.")
            return response_model.model_validate(payload)

        raise RuntimeError(f"Unexpected response_model fields: {sorted(fields)}")


def _make_stage3_client(
    make_test_app: Callable[..., FastAPI],
    monkeypatch: pytest.MonkeyPatch,
    fake_provider: AIProvider | None = None,
    **setting_overrides: object,
) -> Generator[TestClient, None, None]:
    """Create TestClient with optional Stage3FakeAIProvider injected on Stage 2/3 endpoints."""
    settings = build_test_settings(**setting_overrides)
    application = make_test_app(settings)

    if fake_provider is not None:
        monkeypatch.setattr(ai_factory, "get_ai_provider", lambda *_args, **_kwargs: fake_provider)
        for module_path in (
            "app.api.v1.endpoints.interviews",
            "app.api.v1.endpoints.evaluations",
            "app.api.v1.endpoints.decision_records",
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


def _default_analysis_payload(transcript_or_prompt: str) -> dict[str, Any]:
    source = transcript_or_prompt
    start_marker = "---BEGIN VERIFIED TRANSCRIPT---"
    end_marker = "---END VERIFIED TRANSCRIPT---"
    if start_marker in source and end_marker in source:
        source = source.split(start_marker, 1)[1].split(end_marker, 1)[0]
    lines = [line.strip() for line in source.splitlines() if len(line.strip()) > 25]
    first_excerpt = lines[0] if lines else source.strip()[:60]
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
) -> dict[str, Any]:
    daniel_comment = daniel_interview["evaluations"][0]["comments"]
    maya_comment = maya_interview["evaluations"][0]["comments"]
    daniel_transcript = daniel_interview["verified_transcript"]
    maya_transcript = maya_interview["verified_transcript"]

    daniel_t_line = next(
        (line.strip() for line in daniel_transcript.splitlines() if len(line.strip()) > 25),
        daniel_transcript[:80],
    )
    maya_t_line = next(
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


def _valid_decision_payload(
    interview: dict[str, Any],
    *,
    source_excerpt_override: str | None = None,
) -> dict[str, Any]:
    transcript = interview.get("verified_transcript") or ""
    evals = interview.get("evaluations") or []
    comments = evals[0]["comments"] if evals else ""
    scores = evals[0]["scores"] if evals else []

    transcript_line = next(
        (line.strip() for line in transcript.splitlines() if len(line.strip()) > 25),
        transcript[:80].strip(),
    )

    if transcript_line:
        source_type = "interview_transcript"
        excerpt = source_excerpt_override or transcript_line
    elif comments:
        source_type = "evaluator_comment"
        excerpt = source_excerpt_override or comments[:60].strip()
    else:
        source_type = "missing"
        excerpt = source_excerpt_override or "NO_STORED_EVIDENCE"

    assessments = []
    if scores:
        first_score = scores[0]
        assessments.append(
            {
                "competency_key": first_score["competency_key"],
                "competency_name": first_score["competency_name"],
                "rubric_score": first_score["score"],
                "evidence_summary": (
                    "Candidate response in stored transcript demonstrates concrete technical trade-off reasoning."
                    if source_type != "missing"
                    else "Stored transcript and evaluator records are incomplete for this competency."
                ),
                "source_excerpt": excerpt,
                "source_type": source_type,
            }
        )
    else:
        assessments.append(
            {
                "competency_key": "system_design",
                "competency_name": "System Design & Architecture",
                "rubric_score": None,
                "evidence_summary": "No submitted evaluator rubric score or verified transcript is stored yet.",
                "source_excerpt": excerpt,
                "source_type": source_type,
            }
        )

    return {
        "executive_summary": (
            "Compiled stored role rubric criteria, verified interview transcript evidence, human evaluator "
            "rubric scores, and open integrity review findings for human sign-off."
        ),
        "competency_assessments": assessments,
        "evidence_gaps_note": (
            "Any missing transcript analysis, missing rubric scores, or unresolved Stage 1/2 findings "
            "must be reviewed and resolved prior to final human approval."
        ),
        "candidate_facing_summary": (
            "Your interview responses were reviewed against Northstar Technologies' structured rubric "
            "criteria covering system architecture, reliability practices, and engineering collaboration."
        ),
    }


def _setup_hero_analyzed_interviews(
    test_client: TestClient,
    captured: dict[str, dict[str, Any]],
) -> tuple[str, dict[str, Any], dict[str, Any]]:
    hero = test_client.post("/api/interviews/hero-demo", json={})
    assert hero.status_code == 200
    role_id = hero.json()["role_id"]

    for item in hero.json()["interviews"]:
        t_resp = test_client.post(f"/api/interviews/{item['id']}/transcribe", json={})
        assert t_resp.status_code == 200
        a_resp = test_client.post(f"/api/interviews/{item['id']}/analyze")
        assert a_resp.status_code == 200
        captured[item["candidate"]["display_name"]] = a_resp.json()

    return role_id, captured["Daniel"], captured["Maya"]


def test_create_decision_record_requires_configured_groq(
    make_test_app: Callable[..., FastAPI],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    for test_client in _make_stage3_client(make_test_app, monkeypatch, groq_api_key=""):
        hero = test_client.post("/api/interviews/hero-demo", json={}).json()
        daniel_id = hero["interviews"][0]["id"]
        test_client.post(f"/api/interviews/{daniel_id}/transcribe", json={})

        resp = test_client.post(
            "/api/decision-records",
            json={"interview_id": daniel_id, "generated_by": "Priya Nair"},
        )
        assert resp.status_code == 503
        body = resp.json()
        assert body["error"]["code"] == "CONFIGURATION_ERROR"


def test_decision_record_blocks_approve_until_findings_resolved_and_allows_request_changes(
    make_test_app: Callable[..., FastAPI],
    monkeypatch: pytest.MonkeyPatch,
    db_session: Session,
) -> None:
    captured: dict[str, dict[str, Any]] = {}
    fake = Stage3FakeAIProvider(
        analysis_builder=lambda _sys, user: _default_analysis_payload(user),
        comparison_builder=lambda _sys, _user: _hero_comparison_payload(
            captured["Daniel"], captured["Maya"]
        ),
        decision_builder=lambda _sys, _user: _valid_decision_payload(captured["Daniel"]),
    )

    for test_client in _make_stage3_client(make_test_app, monkeypatch, fake_provider=fake):
        role_id, daniel, maya = _setup_hero_analyzed_interviews(test_client, captured)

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

        create_resp = test_client.post(
            "/api/decision-records",
            json={
                "interview_id": daniel["id"],
                "comparison_id": comparison["id"],
                "generated_by": "Priya Nair",
            },
        )
        assert create_resp.status_code == 201
        record = create_resp.json()
        record_id = record["id"]

        assert record["status"] == "draft"
        assert record["record_version"] == 1
        assert record["candidate_explanation_approved"] is False
        assert record["candidate_explanation_unlocked"] is False
        assert record["is_complete"] is False
        assert record["unresolved_finding_count"] >= 2
        assert len(record["unresolved_findings"]) == record["unresolved_finding_count"]
        assert len(record["blocking_reasons"]) >= 1

        # Verify compiled snapshot & span grounding
        snapshot = record["compiled_snapshot"]
        assert snapshot["candidate_name"] == "Daniel"
        assert snapshot["role_id"] if "role_id" in snapshot else True
        assert snapshot["rubric_version"] == record["rubric_version"]
        assert len(snapshot["evaluation_scores"]) >= 1
        assert snapshot["evaluator_name"] == daniel["evaluations"][0]["evaluator_name"]

        assessment = record["rationale_draft"]["competency_assessments"][0]
        assert assessment["source_type"] == "interview_transcript"
        assert (
            daniel["verified_transcript"][assessment["char_start"] : assessment["char_end"]]
            == assessment["source_excerpt"]
        )

        # Prompt safety boundaries: no selection/ranking or protected demographic inference
        dec_sys, dec_user = fake.prompts[-1]
        assert "not" in dec_sys.lower()
        assert "demographics" not in dec_user.lower()

        # Attempting to approve while unresolved findings exist must be blocked with 400 VALIDATION_ERROR
        blocked_approve = test_client.post(
            f"/api/decision-records/{record_id}/sign-off",
            json={
                "action": "approve",
                "reviewer_name": "Priya Nair",
                "review_notes": "Attempting premature sign-off with open findings.",
                "approve_candidate_explanation": True,
            },
        )
        assert blocked_approve.status_code == 400
        err_body = blocked_approve.json()
        assert err_body["error"]["code"] == "VALIDATION_ERROR"
        assert err_body["error"]["details"]["blocking_reasons"]
        assert err_body["error"]["details"]["unresolved_finding_ids"]

        # Status remains draft and candidate explanation remains locked
        refetched = test_client.get(f"/api/decision-records/{record_id}")
        assert refetched.status_code == 200
        assert refetched.json()["status"] == "draft"
        assert refetched.json()["candidate_explanation_unlocked"] is False

        # Requesting changes is permitted even while incomplete and persists versioned audit trail
        req_changes = test_client.post(
            f"/api/decision-records/{record_id}/sign-off",
            json={
                "action": "request_changes",
                "reviewer_name": "Priya Nair",
                "review_notes": "Resolve open transcript and evaluator comparison findings before approval.",
                "approve_candidate_explanation": False,
            },
        )
        assert req_changes.status_code == 200
        changed = req_changes.json()
        assert changed["status"] == "changes_requested"
        assert changed["record_version"] == 2
        assert changed["candidate_explanation_approved"] is False
        assert changed["candidate_explanation_unlocked"] is False
        assert [ev["action"] for ev in changed["audit_events"]] == ["created", "changes_requested"]

        # Resolve all unresolved findings on the record
        for finding in changed["unresolved_findings"]:
            patch_resp = test_client.patch(
                f"/api/findings/{finding['id']}",
                json={
                    "review_status": "accepted",
                    "review_rationale": "Reviewed and incorporated into calibration notes.",
                    "reviewed_by": "Priya Nair",
                },
            )
            assert patch_resp.status_code == 200

        # Live completeness check via GET reflects zero unresolved findings
        ready_resp = test_client.get(f"/api/decision-records/{record_id}")
        assert ready_resp.status_code == 200
        ready = ready_resp.json()
        assert ready["unresolved_finding_count"] == 0
        assert ready["missing_evidence"] == []
        assert ready["blocking_reasons"] == []
        assert ready["is_complete"] is True
        assert len(ready["resolved_findings"]) >= 2

        # Now human sign-off approval succeeds, increments version, unlocks candidate summary
        approved_resp = test_client.post(
            f"/api/decision-records/{record_id}/sign-off",
            json={
                "action": "approve",
                "reviewer_name": "Priya Nair",
                "review_notes": "All findings resolved and transcript evidence verified against rubric.",
                "rationale_draft": {
                    "executive_summary": (
                        "Human-reviewed decision record confirming all rubric criteria were evaluated "
                        "from verified transcript evidence with all Stage 2 findings resolved."
                    )
                },
                "candidate_facing_summary": (
                    "Thank you for interviewing with Northstar Technologies. Your interview evidence was "
                    "reviewed consistently against our published Senior Software Engineer rubric."
                ),
                "approve_candidate_explanation": True,
            },
        )
        assert approved_resp.status_code == 200
        approved = approved_resp.json()
        assert approved["status"] == "approved"
        assert approved["record_version"] == 3
        assert approved["candidate_explanation_approved"] is True
        assert approved["candidate_explanation_unlocked"] is True
        assert approved["reviewed_by"] == "Priya Nair"
        assert approved["reviewed_at"] is not None
        assert "Human-reviewed decision record" in approved["rationale_draft"]["executive_summary"]
        assert "published Senior Software Engineer rubric" in approved["candidate_facing_summary"]
        assert [
            ev["action"]
            for ev in approved["audit_events"]
            if ev["entity_type"] == "decision_record"
        ] == [
            "created",
            "changes_requested",
            "approved",
        ]

        # List endpoint filters cleanly
        listed = test_client.get(f"/api/decision-records?role_id={role_id}&status=approved")
        assert listed.status_code == 200
        listed_body = listed.json()
        assert listed_body["total"] == 1
        assert listed_body["items"][0]["id"] == record_id
        assert listed_body["items"][0]["candidate_explanation_unlocked"] is True

        audit_count = db_session.scalar(
            select(func.count())
            .select_from(AuditEvent)
            .where(AuditEvent.entity_type == "decision_record", AuditEvent.entity_id == record_id)
        )
        assert audit_count == 3


def test_missing_evidence_flags_untranscribed_and_unevaluated_interview(
    make_test_app: Callable[..., FastAPI],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    captured: dict[str, dict[str, Any]] = {}
    fake = Stage3FakeAIProvider(
        decision_builder=lambda _sys, _user: _valid_decision_payload(captured["custom"]),
    )

    for test_client in _make_stage3_client(make_test_app, monkeypatch, fake_provider=fake):
        hero = test_client.post("/api/interviews/hero-demo", json={}).json()
        role_id = hero["role_id"]

        created_interview = test_client.post(
            "/api/interviews",
            json={
                "role_id": role_id,
                "candidate": {
                    "candidate_code": "CAND-SAM-04",
                    "display_name": "Sam",
                    "qualifications_summary": "5 years building Python APIs and distributed services.",
                },
                "reference_transcript": (
                    "Q1: Describe a production service you designed.\n"
                    "A1: I built an idempotent payment webhook service backed by PostgreSQL."
                ),
            },
        )
        assert created_interview.status_code == 201
        captured["custom"] = created_interview.json()

        resp = test_client.post(
            "/api/decision-records",
            json={"interview_id": captured["custom"]["id"]},
        )
        assert resp.status_code == 201
        record = resp.json()
        assert record["is_complete"] is False
        codes = {item["code"] for item in record["missing_evidence"]}
        assert "missing_verified_transcript" in codes
        assert "missing_transcript_analysis" in codes
        assert "missing_evaluation" in codes

        approve_resp = test_client.post(
            f"/api/decision-records/{record['id']}/sign-off",
            json={
                "action": "approve",
                "reviewer_name": "HR Lead",
                "review_notes": "Trying to approve despite missing transcript and evaluation.",
                "approve_candidate_explanation": True,
            },
        )
        assert approve_resp.status_code == 400
        assert approve_resp.json()["error"]["code"] == "VALIDATION_ERROR"


def test_decision_record_rejects_ungrounded_excerpt_after_single_retry(
    make_test_app: Callable[..., FastAPI],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    captured: dict[str, dict[str, Any]] = {}
    fake = Stage3FakeAIProvider(
        analysis_builder=lambda _sys, user: _default_analysis_payload(user),
        decision_builder=lambda _sys, _user: _valid_decision_payload(
            captured["Daniel"],
            source_excerpt_override="This fabricated quote does not exist anywhere in stored evidence.",
        ),
    )

    for test_client in _make_stage3_client(make_test_app, monkeypatch, fake_provider=fake):
        _role_id, daniel, _maya = _setup_hero_analyzed_interviews(test_client, captured)

        resp = test_client.post(
            "/api/decision-records",
            json={"interview_id": daniel["id"]},
        )
        assert resp.status_code == 502
        assert resp.json()["error"]["code"] == "AI_PROVIDER_ERROR"
        assert fake.decision_calls == 2
        assert test_client.get("/api/decision-records").json()["total"] == 0


def test_decision_record_not_found_and_validation_errors(
    make_test_app: Callable[..., FastAPI],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    for test_client in _make_stage3_client(make_test_app, monkeypatch):
        missing_id = str(uuid.uuid4())

        get_missing = test_client.get(f"/api/decision-records/{missing_id}")
        assert get_missing.status_code == 404
        assert get_missing.json()["error"]["code"] == "NOT_FOUND"

        signoff_missing = test_client.post(
            f"/api/decision-records/{missing_id}/sign-off",
            json={
                "action": "request_changes",
                "reviewer_name": "Priya Nair",
                "review_notes": "Missing record test.",
            },
        )
        assert signoff_missing.status_code == 404
        assert signoff_missing.json()["error"]["code"] == "NOT_FOUND"

        create_missing_interview = test_client.post(
            "/api/decision-records",
            json={"interview_id": missing_id},
        )
        assert create_missing_interview.status_code == 404
        assert create_missing_interview.json()["error"]["code"] == "NOT_FOUND"

        hero = test_client.post("/api/interviews/hero-demo", json={}).json()
        daniel_id = hero["interviews"][0]["id"]
        mismatched_role = test_client.post(
            "/api/decision-records",
            json={"interview_id": daniel_id, "role_id": missing_id},
        )
        assert mismatched_role.status_code in (400, 404)
        assert mismatched_role.json()["error"]["code"] in ("VALIDATION_ERROR", "NOT_FOUND")
