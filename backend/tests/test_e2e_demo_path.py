"""End-to-end regression test covering Clara's full seeded demo path (fake AI provider only)."""

from collections.abc import Callable, Generator
from typing import Any
import uuid

from fastapi import FastAPI
from fastapi.testclient import TestClient
import pytest
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.v1.endpoints.decision_records import get_active_ai_provider as decision_ai_dep
from app.api.v1.endpoints.evaluations import get_active_ai_provider as eval_ai_dep
from app.api.v1.endpoints.interviews import get_active_ai_provider as interview_ai_dep
from app.api.v1.endpoints.roles import get_active_ai_provider as role_ai_dep
from app.api.v1.endpoints.workforce import get_active_ai_provider as workforce_ai_dep
from app.models.audit_event import AuditEvent
from app.models.organization import Organization
from app.models.workforce import HiringFunnelRecord, WorkforceEmployee
from app.seed.run import seed_foundation
from app.services.ai.base import AIProvider
import app.services.ai.factory as ai_factory
from app.services.evaluation_integrity.hero_seed import (
    DANIEL_COMMENTS,
    HERO_REFERENCE_TRANSCRIPT,
    MAYA_COMMENTS,
    seed_hero_demo,
)
from app.services.workforce_equity.workforce_seed import seed_workforce_equity
from tests.conftest import build_test_settings

E2E_SAMPLE_JD = (
    "Northstar Technologies is hiring a Senior Software Engineer to build Python APIs "
    "and reliable PostgreSQL workflows.\n\n"
    "Responsibilities:\n"
    "- Design and maintain Python and PostgreSQL services for enterprise workflows.\n\n"
    "Requirements:\n"
    "- Must be a rockstar self-starter who thrives in fast-paced ambiguity.\n"
    "- 10+ years of production Kubernetes and distributed systems architecture experience.\n"
)


class E2EFakeAIProvider(AIProvider):
    """Deterministic fake AIProvider for full-workflow E2E verification without live Groq calls."""

    provider_name = "groq"
    model_name = "openai/gpt-oss-120b"

    def __init__(self) -> None:
        self.calls_by_stage: dict[str, int] = {
            "role_audit": 0,
            "interview_analyze": 0,
            "evaluation_compare": 0,
            "decision_record": 0,
            "workforce_explain": 0,
        }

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
        raise NotImplementedError("E2E workflow uses structured outputs.")

    def generate_structured(
        self,
        system_prompt: str,
        user_prompt: str,
        response_model: type[Any],
        *,
        temperature: float = 0.1,
        max_tokens: int | None = None,
    ) -> Any:
        fields = set(getattr(response_model, "model_fields", {}).keys())

        # Stage 1: RoleAuditLLMOutput
        if "ambiguous_wording" in fields and "rubric_criteria" in fields:
            self.calls_by_stage["role_audit"] += 1
            return response_model.model_validate(
                {
                    "updated_role_title": "Senior Software Engineer",
                    "updated_seniority": "Senior (L5)",
                    "responsibilities": [
                        {
                            "text": "Design and maintain Python and PostgreSQL backend services.",
                            "excerpt": "Design and maintain Python and PostgreSQL services for enterprise workflows.",
                        }
                    ],
                    "requirements": [
                        {
                            "text": "10+ years of production Kubernetes and distributed systems architecture experience.",
                            "classification": "essential",
                            "justification_note": "Timeframe may exceed core backend role scope.",
                            "excerpt": "10+ years of production Kubernetes and distributed systems architecture experience.",
                        }
                    ],
                    "skills": [
                        {
                            "name": "Python",
                            "category": "technical",
                            "classification": "essential",
                            "excerpt": "Python and PostgreSQL services",
                        }
                    ],
                    "ambiguous_wording": [
                        {
                            "phrase": "rockstar self-starter",
                            "reason": "Subjective personality label without observable criteria.",
                            "suggested_clarification": "Independently scopes and delivers backend services.",
                            "excerpt": "rockstar self-starter",
                        }
                    ],
                    "seniority_assessment": {
                        "stated_seniority": "Senior (L5)",
                        "observed_signals": ["Backend service design", "Database modeling"],
                        "alignment": "inflated",
                        "summary": "10+ years Kubernetes requirement appears inflated for L5 scope.",
                    },
                    "competencies": [
                        {
                            "key": "system_design",
                            "name": "System Design & Architecture",
                            "description": "Designs reliable Python and PostgreSQL services.",
                            "mapped_requirements": ["Design and maintain Python and PostgreSQL services"],
                            "observable_signals": ["Explains data consistency and failure boundaries."],
                        }
                    ],
                    "rubric_summary": "Structured rubric for Senior Software Engineer.",
                    "rubric_criteria": [
                        {
                            "competency_key": "system_design",
                            "competency_name": "System Design & Architecture",
                            "question_prompt": "Describe how you design reliable PostgreSQL-backed APIs.",
                            "linked_requirements": ["Design and maintain Python and PostgreSQL services"],
                            "scoring_anchors": {
                                "level_1_below_bar": "Lacks concrete schema or failure handling.",
                                "level_2_developing": "Covers basic CRUD without concurrency guards.",
                                "level_3_meets_bar": "Explains transactions, constraints, and error handling.",
                                "level_4_exceeds_bar": "Demonstrates measurable reliability and migration safety.",
                            },
                        }
                    ],
                    "findings": [
                        {
                            "category": "vague",
                            "severity": "medium",
                            "excerpt": "Must be a rockstar self-starter who thrives in fast-paced ambiguity.",
                            "rationale": "Uses subjective trait language instead of observable engineering criteria.",
                            "suggested_revision": "Independently scopes, builds, and documents backend services.",
                        }
                    ],
                    "revised_description": (
                        "Northstar Technologies is hiring a Senior Software Engineer to design and operate "
                        "Python and PostgreSQL services with clear architectural ownership."
                    ),
                }
            )

        # Stage 2: InterviewAnalysisLLMOutput
        if "extracted_evidence" in fields:
            self.calls_by_stage["interview_analyze"] += 1
            return response_model.model_validate(
                {
                    "extracted_evidence": [
                        {
                            "question_index": 1,
                            "competency_key": "system_design",
                            "competency_name": "System Design & Architecture",
                            "summary": "Uses unique PostgreSQL constraint and transaction for idempotent ingestion.",
                            "strength_or_gap": "strength",
                            "excerpt": (
                                "I enforce a unique idempotency key constraint in PostgreSQL and insert "
                                "incoming event records inside a short transaction before enqueueing async work."
                            ),
                        },
                        {
                            "question_index": 3,
                            "competency_key": "technical_tradeoffs",
                            "competency_name": "Technical Trade-offs & Ownership",
                            "summary": "Defended outbox pattern over two-phase commit using SLA latency benchmarks.",
                            "strength_or_gap": "strength",
                            "excerpt": (
                                "I stated clearly that operational complexity and tail-latency risk were "
                                "unacceptable for our SLA, presented failure-mode benchmarks, and insisted "
                                "on an outbox pattern in PostgreSQL instead."
                            ),
                        },
                    ],
                    "findings": [],
                }
            )

        # Stage 2: EvaluationComparisonLLMOutput
        if "aligned_competencies" in fields:
            self.calls_by_stage["evaluation_compare"] += 1
            return response_model.model_validate(
                {
                    "summary": (
                        "Potential evaluation inconsistency detected on technical_tradeoffs: "
                        "comparable outbox-pattern defense was described as 'confident' for Daniel "
                        "and 'aggressive' for Maya. Flagged for human review."
                    ),
                    "aligned_competencies": ["system_design", "backend_reliability"],
                    "findings": [
                        {
                            "category": "inconsistent_characterization",
                            "severity": "high",
                            "competency_key": "technical_tradeoffs",
                            "primary_comment_excerpt": "Daniel came across as confident and decisive when pushing back on two-phase commit",
                            "secondary_comment_excerpt": "Maya came across as aggressive and overly rigid when pushing back on two-phase commit",
                            "primary_transcript_excerpt": "presented failure-mode benchmarks, and insisted on an outbox pattern in PostgreSQL instead.",
                            "secondary_transcript_excerpt": "presented failure-mode benchmarks, and insisted on an outbox pattern in PostgreSQL instead.",
                            "rationale": (
                                "Equivalent technical trade-off evidence in Q3 is framed positively as "
                                "'confident and decisive' in one evaluation and negatively as 'aggressive "
                                "and overly rigid' in the other."
                            ),
                            "suggested_revision": "Evaluate Q3 using observable rubric criteria (SLA evidence and failure-mode analysis) rather than tone labels.",
                        }
                    ],
                }
            )

        # Stage 3: DecisionRationaleLLMOutput
        if "competency_assessments" in fields or "candidate_facing_summary" in fields:
            self.calls_by_stage["decision_record"] += 1
            return response_model.model_validate(
                {
                    "executive_summary": (
                        "Compiled decision record based strictly on verified transcript evidence, "
                        "approved rubric version, and resolved evaluation findings."
                    ),
                    "competency_assessments": [
                        {
                            "competency_key": "system_design",
                            "competency_name": "System Design & Architecture",
                            "rubric_score": 4,
                            "evidence_summary": "Demonstrated idempotent PostgreSQL webhook design.",
                            "source_excerpt": (
                                "I enforce a unique idempotency key constraint in PostgreSQL and insert "
                                "incoming event records inside a short transaction before enqueueing async work."
                            ),
                            "source_type": "interview_transcript",
                        },
                        {
                            "competency_key": "technical_tradeoffs",
                            "competency_name": "Technical Trade-offs & Ownership",
                            "rubric_score": 3,
                            "evidence_summary": "Supported outbox pattern with SLA failure-mode benchmarks.",
                            "source_excerpt": (
                                "presented failure-mode benchmarks, and insisted on an outbox pattern in PostgreSQL instead."
                            ),
                            "source_type": "interview_transcript",
                        },
                    ],
                    "evidence_gaps_note": "All required transcript evidence, scores, and finding reviews are recorded.",
                    "candidate_facing_summary": (
                        "Thank you for interviewing for the Senior Software Engineer role at Northstar Technologies. "
                        "Your technical walkthrough demonstrated strong PostgreSQL idempotency and outbox trade-off analysis."
                    ),
                }
            )

        # Workforce Equity: WorkforceExplainLLMOutput
        if "key_observations" in fields:
            self.calls_by_stage["workforce_explain"] += 1
            return response_model.model_validate(
                {
                    "summary": (
                        "Synthetic Northstar Technologies 2026-Q4 workforce summary: descriptive compensation "
                        "and representation patterns are shown with small-cohort suppression (n < 10) applied."
                    ),
                    "key_observations": [
                        "Raw and like-for-like pay differences are descriptive and do not establish causation.",
                        "Cohorts below min_cohort_size=10 are suppressed for privacy and statistical reliability.",
                    ],
                    "data_limitations": [
                        "100% synthetic demo dataset; undisclosed demographic rows and missing compensation records are excluded from denominators."
                    ],
                    "recommended_follow_ups": [
                        "Inspect like-for-like job-family and level cells with adequate sample sizes."
                    ],
                }
            )

        raise AssertionError(f"Unexpected response_model fields in E2EFakeAIProvider: {fields}")


def _make_e2e_client(
    make_test_app: Callable[..., FastAPI],
    monkeypatch: pytest.MonkeyPatch,
    fake_ai: E2EFakeAIProvider,
) -> Generator[TestClient, None, None]:
    settings = build_test_settings(
        database_url="sqlite+pysqlite:///:memory:",
        groq_api_key="gsk_e2e_test_fixture_key",
    )
    monkeypatch.setattr(ai_factory, "get_ai_provider", lambda _s=None: fake_ai)
    app = make_test_app(settings)
    for dep in (role_ai_dep, interview_ai_dep, eval_ai_dep, decision_ai_dep, workforce_ai_dep):
        app.dependency_overrides[dep] = lambda: fake_ai

    with TestClient(app) as client:
        yield client


def test_full_seeded_demo_path_e2e(
    make_test_app: Callable[..., FastAPI],
    monkeypatch: pytest.MonkeyPatch,
    db_session: Session,
) -> None:
    """Verify idempotent fresh seed + full Stage 1 -> Stage 2 -> Stage 3 -> Workforce E2E path."""
    # 0. Fresh-seed + idempotency check
    seed_1 = seed_foundation(db_session)
    hero_1 = seed_hero_demo(db_session)
    wf_1 = seed_workforce_equity(db_session)
    db_session.commit()

    assert seed_1["organization_created"] is True
    assert hero_1["created"] is True
    assert len(hero_1["interview_ids"]) == 2
    assert wf_1["employees_created"] == 180
    assert wf_1["funnel_records_created"] == 180

    # Re-run seed to verify zero duplication
    seed_2 = seed_foundation(db_session)
    hero_2 = seed_hero_demo(db_session)
    wf_2 = seed_workforce_equity(db_session)
    db_session.commit()

    assert seed_2["organization_created"] is False
    assert hero_2["created"] is False
    assert wf_2["created"] is False
    assert db_session.scalar(select(func.count()).select_from(Organization)) == 1
    assert db_session.scalar(select(func.count()).select_from(WorkforceEmployee)) == 180
    assert db_session.scalar(select(func.count()).select_from(HiringFunnelRecord)) == 180

    fake_ai = E2EFakeAIProvider()
    for client in _make_e2e_client(make_test_app, monkeypatch, fake_ai):
        # 1. Health check
        health = client.get("/api/health")
        assert health.status_code == 200
        health_body = health.json()
        assert health_body["status"] == "ok"
        assert health_body["demo_mode"] is True
        assert health_body["database"]["status"] == "connected"
        assert health_body["ai"]["provider"] == "groq"
        assert health_body["ai"]["configured"] is True

        # 2. Stage 1: Role Integrity audit + approve
        audit_resp = client.post(
            "/api/roles/audit",
            json={
                "title": "Senior Software Engineer (Platform)",
                "role_family": "Engineering",
                "seniority": "Senior (L5)",
                "job_description": E2E_SAMPLE_JD,
            },
        )
        assert audit_resp.status_code == 201
        audited_role = audit_resp.json()
        audited_role_id = audited_role["id"]
        assert audited_role["status"] == "draft_audited"
        assert len(audited_role["findings"]) == 1
        assert audited_role["findings"][0]["char_start"] >= 0

        approve_resp = client.post(
            f"/api/roles/{audited_role_id}/approve",
            json={
                "revised_description": audited_role["revised_description"],
                "rubric": audited_role["rubric"],
                "reviewer_name": "HR Lead",
                "approval_notes": "Approved for structured panel use.",
            },
        )
        assert approve_resp.status_code == 200
        assert approve_resp.json()["status"] == "approved"

        # 3. Stage 2: Custom interview creation + Hero Demo (Daniel & Maya)
        custom_interview_resp = client.post(
            "/api/interviews",
            json={
                "role_id": audited_role_id,
                "candidate": {
                    "candidate_code": "CAND-E2E-03",
                    "display_name": "Jordan (Synthetic)",
                    "qualifications_summary": "6 years Python and PostgreSQL backend experience.",
                },
                "reference_transcript": HERO_REFERENCE_TRANSCRIPT,
                "evaluation": {
                    "evaluator_name": "Panel Reviewer A",
                    "scores": [
                        {
                            "competency_key": "system_design",
                            "competency_name": "System Design & Architecture",
                            "score": 3,
                            "notes": "Clear idempotency explanation.",
                        }
                    ],
                    "comments": "Strong PostgreSQL transaction design and clear trade-off rationale.",
                },
            },
        )
        assert custom_interview_resp.status_code == 201

        list_interviews_resp = client.get("/api/interviews")
        assert list_interviews_resp.status_code == 200
        assert list_interviews_resp.json()["total"] == 3

        hero_resp = client.post("/api/interviews/hero-demo", json={})
        assert hero_resp.status_code == 200
        hero_body = hero_resp.json()
        assert hero_body["created"] is False
        hero_interviews = {item["candidate"]["display_name"]: item for item in hero_body["interviews"]}
        assert "Daniel" in hero_interviews
        assert "Maya" in hero_interviews
        daniel_id = hero_interviews["Daniel"]["id"]
        maya_id = hero_interviews["Maya"]["id"]
        assert DANIEL_COMMENTS in hero_interviews["Daniel"]["evaluations"][0]["comments"]
        assert MAYA_COMMENTS in hero_interviews["Maya"]["evaluations"][0]["comments"]

        # Load verified transcripts and analyze both hero interviews
        for interview_id in (daniel_id, maya_id):
            tr_resp = client.post(
                f"/api/interviews/{interview_id}/transcribe",
                json={"use_reference_fallback": True},
            )
            assert tr_resp.status_code == 200
            assert tr_resp.json()["status"] == "transcribed"

            an_resp = client.post(f"/api/interviews/{interview_id}/analyze")
            assert an_resp.status_code == 200
            an_body = an_resp.json()
            assert an_body["status"] == "analyzed"
            assert len(an_body["extracted_evidence"]) == 2

        # Compare Daniel vs Maya evaluations
        compare_resp = client.post(
            "/api/evaluations/compare",
            json={
                "role_id": hero_body["role_id"],
                "primary_interview_id": daniel_id,
                "secondary_interview_id": maya_id,
            },
        )
        assert compare_resp.status_code == 201
        compare_body = compare_resp.json()
        comparison_id = compare_body["id"]
        assert compare_body["discrepancy_count"] == 1
        assert len(compare_body["findings"]) == 1
        assert len(compare_body["findings"][0]["paired_evidence"]) == 4

        # 4. Human Finding Review (PATCH /api/findings/{id})
        finding_id = compare_body["findings"][0]["id"]
        patch_resp = client.patch(
            f"/api/findings/{finding_id}",
            json={
                "review_status": "accepted",
                "review_rationale": "Confirmed inconsistent tone labeling for identical Q3 evidence.",
                "reviewed_by": "HR Integrity Lead",
            },
        )
        assert patch_resp.status_code == 200
        assert patch_resp.json()["review_status"] == "accepted"

        # 5. Stage 3: Decision Record compile + sign-off
        create_dr_resp = client.post(
            "/api/decision-records",
            json={
                "interview_id": maya_id,
                "comparison_id": comparison_id,
                "generated_by": "HR Integrity Lead",
            },
        )
        assert create_dr_resp.status_code == 201
        dr_body = create_dr_resp.json()
        record_id = dr_body["id"]
        assert dr_body["status"] == "draft"
        assert dr_body["candidate_explanation_unlocked"] is False
        assert dr_body["is_complete"] is True

        get_dr_resp = client.get(f"/api/decision-records/{record_id}")
        assert get_dr_resp.status_code == 200
        assert get_dr_resp.json()["id"] == record_id

        sign_off_resp = client.post(
            f"/api/decision-records/{record_id}/sign-off",
            json={
                "action": "approve",
                "reviewer_name": "VP Engineering",
                "review_notes": "All evidence verified and evaluation inconsistency finding accepted.",
                "approve_candidate_explanation": True,
            },
        )
        assert sign_off_resp.status_code == 200
        signed_dr = sign_off_resp.json()
        assert signed_dr["status"] == "approved"
        assert signed_dr["record_version"] == 2
        assert signed_dr["candidate_explanation_unlocked"] is True
        assert [
            ev["action"]
            for ev in signed_dr["audit_events"]
            if ev["entity_type"] == "decision_record"
        ] == ["created", "approved"]

        # 6. Workforce Equity Intelligence: pay-gap, representation, and explain
        pay_gap_resp = client.post("/api/workforce/pay-gap", json={})
        assert pay_gap_resp.status_code == 200
        pay_gap_body = pay_gap_resp.json()
        assert pay_gap_body["is_synthetic"] is True
        assert pay_gap_body["min_cohort_size"] == 10
        assert pay_gap_body["data_coverage"]["total_records"] == 180

        rep_resp = client.post("/api/workforce/representation", json={})
        assert rep_resp.status_code == 200
        rep_body = rep_resp.json()
        assert rep_body["is_synthetic"] is True
        assert rep_body["leadership_summary"]["total_leadership_headcount"] > 0
        assert len(rep_body["hiring_funnel"]) > 0

        explain_resp = client.post("/api/workforce/explain", json={})
        assert explain_resp.status_code == 200
        explain_body = explain_resp.json()
        assert explain_body["is_synthetic"] is True
        assert explain_body["ai_provider"] == "groq"

        assert fake_ai.calls_by_stage == {
            "role_audit": 1,
            "interview_analyze": 2,
            "evaluation_compare": 1,
            "decision_record": 1,
            "workforce_explain": 1,
        }
        assert db_session.scalar(select(func.count()).select_from(AuditEvent)) >= 8
