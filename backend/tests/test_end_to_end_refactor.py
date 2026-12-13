"""End-to-end acceptance tests for Clara's data-driven refactor."""

from __future__ import annotations

import io
import uuid
from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.candidate import Candidate
from app.models.evaluation import Evaluation
from app.models.interview import Interview
from app.models.organization import Organization
from app.models.role import Role
from app.schemas.assistant import AssistantLLMOutput
from app.schemas.decision_records import DecisionRationaleLLMOutput
from app.schemas.role_integrity import RoleAuditLLMOutput
from app.schemas.workforce_equity import WorkforceAnalyticsRequest
from tests.conftest import build_test_settings
from app.services.ai.base import AIProvider
from app.services.workforce_equity.csv_intake import (
    WorkforceImportCommitRequest,
    analyze_workforce_imports,
    commit_csv_import,
    preview_csv_import,
)
from app.services.workforce_equity.historical_intelligence import (
    compute_full_workforce_intelligence,
)


class _RefactorFakeAIProvider(AIProvider):
    provider_name = "fake"
    model_name = "fake-refactor-model"

    def is_configured(self) -> bool:
        return True

    def generate_structured(
        self,
        system_prompt: str,
        user_prompt: str,
        schema: type[Any],
        *,
        temperature: float = 0.0,
    ) -> Any:
        if schema.__name__ == "RoleAuditLLMOutput":
            return RoleAuditLLMOutput(
                updated_role_title="Senior Backend Engineer",
                updated_seniority="Senior",
                responsibilities=[
                    {
                        "text": "Design reliable Python backend services.",
                        "excerpt": "Design reliable Python backend services.",
                    }
                ],
                requirements=[
                    {
                        "text": "5+ years Python experience",
                        "classification": "essential",
                        "justification_note": "Required for production backend service delivery.",
                        "excerpt": "5+ years Python experience",
                    }
                ],
                skills=[
                    {
                        "name": "Python",
                        "category": "technical",
                        "classification": "essential",
                        "excerpt": "5+ years Python experience",
                    }
                ],
                ambiguous_wording=[
                    {
                        "phrase": "rockstar engineer",
                        "reason": "Subjective buzzword",
                        "suggested_clarification": "senior backend engineer",
                        "excerpt": "rockstar engineer",
                    }
                ],
                seniority_assessment={
                    "stated_seniority": "Senior",
                    "observed_signals": ["Design reliable Python backend services."],
                    "alignment": "aligned",
                    "summary": "Scope aligns with Senior Backend Engineer.",
                },
                findings=[
                    {
                        "category": "vague",
                        "severity": "medium",
                        "excerpt": "rockstar engineer",
                        "rationale": "Replace subjective buzzword with measurable expectations.",
                        "suggested_revision": "senior backend engineer",
                    }
                ],
                competencies=[
                    {
                        "key": "backend_systems",
                        "name": "Backend Systems Engineering",
                        "description": "Designs and maintains reliable Python services.",
                        "mapped_requirements": ["5+ years Python experience"],
                        "observable_signals": ["Designs resilient Python APIs"],
                    }
                ],
                rubric_summary="Structured rubric for Senior Backend Engineer.",
                rubric_criteria=[
                    {
                        "competency_key": "backend_systems",
                        "competency_name": "Backend Systems Engineering",
                        "question_prompt": "Describe a Python service you designed and operated.",
                        "linked_requirements": ["5+ years Python experience"],
                        "scoring_anchors": {
                            "level_1_below_bar": "Limited API design depth.",
                            "level_2_developing": "Developing production API ownership.",
                            "level_3_meets_bar": "Proficient end-to-end Python API delivery.",
                            "level_4_exceeds_bar": "Strong architecture and reliability leadership.",
                        },
                    }
                ],
                revised_description="We are hiring a senior backend engineer. Design reliable Python backend services. 5+ years Python experience.",
            )
        if schema.__name__ == "DecisionRationaleLLMOutput":
            return DecisionRationaleLLMOutput(
                executive_summary="Candidate demonstrated backend engineering evidence aligned to rubric criteria.",
                competency_assessments=[
                    {
                        "competency_key": "backend_systems",
                        "competency_name": "Backend Systems Engineering",
                        "rubric_score": None,
                        "evidence_summary": "Candidate described API service design.",
                        "source_type": "interview_transcript",
                        "source_excerpt": "I designed and operated Python API services for billing.",
                    }
                ],
                evidence_gaps_note="No blocking evidence gaps noted.",
                candidate_facing_summary="Thank you for interviewing with Northstar Technologies.",
            )
        if schema.__name__ == "AssistantLLMOutput":
            return AssistantLLMOutput(
                answer="Northstar deterministic metrics and policy guidance verified.",
                citations=[],
            )
        return self.generate_text(system_prompt, user_prompt, temperature=temperature)

    def generate_text(
        self,
        system_prompt: str,
        user_prompt: str,
        *,
        temperature: float = 0.0,
    ) -> str:
        return "Northstar deterministic metrics and policy guidance verified."


def test_workforce_csv_exact_counts_and_unavailable_funnel(db_session: Session) -> None:
    """72 roster (69 active, 35 women = 50.7%), latest comp gap, promotions, unavailable funnel."""
    roster_rows = ["employee_id,gender,job_level,department,job_title,job_family,hire_date,tenure,location,manager_id,employment_status"]
    comp_rows = ["employee_id,effective_date,base_salary,bonus,stock_or_equity_compensation,salary_band,salary_grade,compa_ratio,currency"]
    prog_rows = ["employee_id,event_date,previous_job_level,current_job_level,previous_title,current_title,performance_rating,time_in_role,promotion_status,promotion_application_outcome"]

    # 35 active women, 34 active men, 3 former = 72 total, 69 active
    for i in range(1, 73):
        emp_id = f"EMP-{i:03d}"
        if i <= 35:
            gender, status = "Women", "Active"
            base = 100000
        elif i <= 69:
            gender, status = "Men", "Active"
            base = 125000
        else:
            gender, status = "Women", "Former"
            base = 100000
        roster_rows.append(
            f"{emp_id},{gender},L4,Engineering,Software Engineer,Software Engineering,2022-01-10,3.0,Remote,EMP-001,{status}"
        )
        # Two periods per employee so latest effective_date must be picked
        comp_rows.append(f"{emp_id},2025-01-01,{base - 10000},5000,10000,Band 4,L4,0.95,USD")
        comp_rows.append(f"{emp_id},2026-01-01,{base},5000,10000,Band 4,L4,1.00,USD")

    # 42 progression rows: 18 women (5 promoted), 24 men (10 promoted)
    for idx in range(1, 19):
        emp_id = f"EMP-{idx:03d}"
        promoted = "Promoted" if idx <= 5 else "Not Promoted"
        prog_rows.append(
            f"{emp_id},2025-06-01,L4,{'L5' if idx <= 5 else 'L4'},SWE,SWE,Exceeds Expectations,2.5,{promoted},Approved"
        )
    for idx in range(36, 60):
        emp_id = f"EMP-{idx:03d}"
        promoted = "Promoted" if idx <= 45 else "Not Promoted"
        prog_rows.append(
            f"{emp_id},2025-06-01,L4,{'L5' if idx <= 45 else 'L4'},SWE,SWE,Exceeds Expectations,2.5,{promoted},Approved"
        )

    for dtype, fname, lines in [
        ("roster", "roster.csv", roster_rows),
        ("compensation", "comp.csv", comp_rows),
        ("progression", "prog.csv", prog_rows),
    ]:
        preview = preview_csv_import(
            db_session,
            dataset_type=dtype,  # type: ignore[arg-type]
            filename=fname,
            content="\n".join(lines).encode("utf-8"),
        )
        assert preview.validation_summary.is_valid is True
        commit_csv_import(
            db_session,
            import_id=uuid.UUID(preview.id),
            payload=WorkforceImportCommitRequest(column_mapping=preview.column_mapping),
        )
    analyze_workforce_imports(db_session)

    res = compute_full_workforce_intelligence(
        db_session, WorkforceAnalyticsRequest(min_cohort_size=10), build_test_settings()
    )
    assert res.kpis.total_workforce == 69
    assert round(res.kpis.womens_representation_pct or 0.0, 1) == 50.7
    # Base gap: (125000 - 100000) / 125000 = 20.0%
    assert res.kpis.raw_gender_pay_gap_pct == 20.0
    # Promo diff: 5/18 (27.78%) - 10/24 (41.67%) = -13.89 pp
    assert res.kpis.promotion_rate_diff_pp == -13.89
    # No ATS hiring funnel imported
    assert res.hiring_funnel == []


def test_knowledge_base_seed_and_assistant_routing(
    db_session: Session, make_test_app: Any
) -> None:
    """Northstar KB seeds 6 policy documents and routes Talk to Clara queries."""
    from app.api.v1.endpoints.assistant import get_active_ai_provider as assistant_ai_dep

    app = make_test_app()
    fake = _RefactorFakeAIProvider()
    app.dependency_overrides[assistant_ai_dep] = lambda: fake

    with TestClient(app) as client:
        seed_res = client.post("/api/knowledge-base/seed")
        assert seed_res.status_code == 200
        assert seed_res.json()["documents_total"] >= 6

        search_res = client.post(
            "/api/knowledge-base/search",
            json={"query": "salary band compensation"},
        )
        assert search_res.status_code == 200
        assert len(search_res.json()["chunks"]) >= 1

        chat_res = client.post(
            "/api/assistant/chat",
            json={
                "question": "What is Northstar's compensation policy and current workforce headcount?",
                "page_context": "workforce_equity",
            },
        )
        assert chat_res.status_code == 200
        assert chat_res.json()["answer"]


def test_role_integrity_strict_isolation_and_in_place_revise(
    db_session: Session, make_test_app: Any
) -> None:
    """POST /api/roles/{id}/revise updates revised_description in place without altering original_description."""
    from app.api.v1.endpoints.roles import get_active_ai_provider as roles_ai_dep

    app = make_test_app()
    fake = _RefactorFakeAIProvider()
    app.dependency_overrides[roles_ai_dep] = lambda: fake

    with TestClient(app) as client:
        audit_res = client.post(
            "/api/roles/audit",
            data={
                "title": "Senior Backend Engineer",
                "role_family": "Engineering",
                "seniority": "Senior",
                "job_description": "We need a rockstar engineer. Design reliable Python backend services. 5+ years Python experience.",
            },
        )
        assert audit_res.status_code == 201
        role_id = audit_res.json()["id"]
        original_desc = audit_res.json()["original_description"]

        revise_res = client.post(
            f"/api/roles/{role_id}/revise",
            json={
                "instruction": "Clarify asynchronous API design expectations.",
                "revised_by": "HR Lead",
                "include_interview_questions": False,
            },
        )
        assert revise_res.status_code == 200
        body = revise_res.json()
        assert body["id"] == role_id
        assert body["original_description"] == original_desc
        assert "Additional Modification Request" not in body["original_description"]
        assert body["rubric_version"] >= 2


def test_unified_intake_scorecards_suggested_comparisons_and_no_fabricated_bias(
    db_session: Session, make_test_app: Any
) -> None:
    """Unified intake, bulk scorecard CSV, suggested comparisons, and explicit insufficient-evidence check."""
    from app.api.v1.endpoints.evaluations import get_active_ai_provider as eval_ai_dep

    app = make_test_app()
    fake = _RefactorFakeAIProvider()
    app.dependency_overrides[eval_ai_dep] = lambda: fake

    org = Organization(name="Northstar Technologies", slug="northstar-tech-test")
    db_session.add(org)
    db_session.flush()

    role = Role(
        organization_id=org.id,
        title="Senior Backend Engineer",
        role_family="Engineering",
        seniority="Senior",
        original_description="Design Python backend services.",
        revised_description="Design Python backend services.",
        status="approved",
        rubric_version=1,
        rubric={
            "summary": "Backend rubric",
            "criteria": [
                {
                    "competency_key": "backend_systems",
                    "competency_name": "Backend Systems Engineering",
                    "description": "Python API design and reliability.",
                    "evidence_expectations": "Production API examples.",
                    "scoring_anchors": {"1": "Limited", "2": "Developing", "3": "Proficient", "4": "Strong"},
                }
            ],
        },
        ai_provider="fake",
        ai_model="fake",
    )
    db_session.add(role)
    db_session.commit()

    with TestClient(app) as client:
        # 1. Unified intake with candidate 1 + feedback report text file
        intake_res = client.post(
            "/api/interviews/intake",
            data={
                "role_id": str(role.id),
                "candidate_code": "NS-101",
                "display_name": "Priya Nair",
                "interviewer_name": "Marcus Vance",
                "interview_round": "Technical Round",
            },
            files={
                "feedback_report": (
                    "priya_feedback.txt",
                    b"Interviewer: Marcus Vance\nComments: Clear Python API architecture explanation.",
                    "text/plain",
                )
            },
        )
        assert intake_res.status_code in (200, 201)
        iv1_id = intake_res.json()["interview"]["id"]

        # 2. Signed URL check (unattached audio returns attached=False, feedback_report returns attached=True)
        audio_url_res = client.get(f"/api/interviews/{iv1_id}/attachments/audio/signed-url")
        assert audio_url_res.status_code == 200
        assert audio_url_res.json()["attached"] is False

        report_url_res = client.get(f"/api/interviews/{iv1_id}/attachments/feedback_report/signed-url")
        assert report_url_res.status_code == 200
        assert report_url_res.json()["attached"] is True

        # 3. Bulk scorecard template & CSV import for candidate 2
        tpl_res = client.get(f"/api/interviews/intake/scorecard-template?role_id={role.id}&format=csv")
        assert tpl_res.status_code == 200
        assert "score__backend_systems" in tpl_res.text

        csv_body = (
            "candidate_code,display_name,interview_round,interviewer_name,score__backend_systems,note__backend_systems,remarks\n"
            "NS-102,Daniel Kim,Technical Round,Elena Rostova,NOT_ASSESSED,Pending follow-up,\n"
        )
        bulk_res = client.post(
            "/api/interviews/intake/bulk-scorecard",
            data={"role_id": str(role.id), "dry_run": "false"},
            files={"file": ("scorecard.csv", csv_body.encode("utf-8"), "text/csv")},
        )
        assert bulk_res.status_code == 200
        assert bulk_res.json()["created_count"] == 1
        iv2_id = bulk_res.json()["interviews"][0]["id"]

        # 4. Suggested comparisons returns the pair
        sug_res = client.get(f"/api/evaluations/suggested-comparisons?role_id={role.id}")
        assert sug_res.status_code == 200
        assert len(sug_res.json()["suggestions"]) >= 1

        # 5. Seed 6 Northstar synthetic candidates
        seed_res = client.post("/api/interviews/northstar-seed")
        assert seed_res.status_code == 200
        assert seed_res.json()["candidates_seeded"] == 6

        # 6. Full comparison with NO remarks and NO scores -> insufficient comparative evidence (no fabricated bias)
        c1 = Candidate(
            organization_id=org.id,
            role_id=role.id,
            candidate_code="EMPTY-1",
            display_name="Candidate Empty A",
            qualifications_summary="5 years Python",
            is_demo=False,
        )
        c2 = Candidate(
            organization_id=org.id,
            role_id=role.id,
            candidate_code="EMPTY-2",
            display_name="Candidate Empty B",
            qualifications_summary="5 years Python",
            is_demo=False,
        )
        db_session.add_all([c1, c2])
        db_session.flush()
        e_iv1 = Interview(
            organization_id=org.id,
            role_id=role.id,
            candidate_id=c1.id,
            interviewer_name="Interviewer A",
            interview_round="Round 1",
            status="scheduled",
            reference_transcript="",
        )
        e_iv2 = Interview(
            organization_id=org.id,
            role_id=role.id,
            candidate_id=c2.id,
            interviewer_name="Interviewer B",
            interview_round="Round 1",
            status="scheduled",
            reference_transcript="",
        )
        db_session.add_all([e_iv1, e_iv2])
        db_session.commit()

        cmp_res = client.post(
            "/api/evaluations/compare-candidates-full",
            json={
                "primary_interview_id": str(e_iv1.id),
                "secondary_interview_id": str(e_iv2.id),
            },
        )
        assert cmp_res.status_code == 200
        cmp_body = cmp_res.json()
        assert cmp_body["rubric_breakdown"] == []
        assert "Insufficient Comparative Evidence" in cmp_body["claras_take"]["headline"]


def test_decision_record_four_states_and_gated_candidate_explanation(
    db_session: Session, make_test_app: Any
) -> None:
    """Decision record transitions through workflow states and locks candidate explanation until human approval."""
    from app.api.v1.endpoints.decision_records import get_active_ai_provider as dr_ai_dep

    app = make_test_app()
    fake = _RefactorFakeAIProvider()
    app.dependency_overrides[dr_ai_dep] = lambda: fake

    org = Organization(name="Northstar Technologies", slug="northstar-dr-test")
    db_session.add(org)
    db_session.flush()

    role = Role(
        organization_id=org.id,
        title="Senior Backend Engineer",
        role_family="Engineering",
        seniority="Senior",
        original_description="Design Python backend services.",
        revised_description="Design Python backend services.",
        status="approved",
        rubric_version=1,
        rubric={
            "summary": "Backend rubric",
            "criteria": [
                {
                    "competency_key": "backend_systems",
                    "competency_name": "Backend Systems Engineering",
                    "question_prompt": "Describe a Python API service you designed.",
                    "linked_requirements": ["5+ years Python experience"],
                    "scoring_anchors": {
                        "level_1_below_bar": "Limited API design.",
                        "level_2_developing": "Developing API delivery.",
                        "level_3_meets_bar": "Proficient API design.",
                        "level_4_exceeds_bar": "Strong architecture leadership.",
                    },
                }
            ],
        },
        ai_provider="fake",
        ai_model="fake",
    )
    db_session.add(role)
    db_session.flush()
    cand = Candidate(
        organization_id=org.id,
        role_id=role.id,
        candidate_code="DR-101",
        display_name="Avery Patel",
        qualifications_summary="6 years Python",
        is_demo=False,
    )
    db_session.add(cand)
    db_session.flush()

    iv = Interview(
        organization_id=org.id,
        role_id=role.id,
        candidate_id=cand.id,
        interviewer_name="Marcus Vance",
        interview_round="Round 1",
        status="analyzed",
        reference_transcript="I designed and operated Python API services for billing.",
        verified_transcript="I designed and operated Python API services for billing.",
        extracted_evidence=[
            {
                "competency_key": "backend_systems",
                "competency_name": "Backend Systems Engineering",
                "question_index": 1,
                "summary": "Candidate described designing and operating Python API services for billing.",
                "excerpt": "I designed and operated Python API services for billing.",
                "strength_or_gap": "strength",
                "char_start": 0,
                "char_end": 56,
            }
        ],
    )
    db_session.add(iv)
    db_session.flush()

    ev = Evaluation(
        organization_id=org.id,
        role_id=role.id,
        interview_id=iv.id,
        evaluator_name="Marcus Vance",
        rubric_version=1,
        scores=[{"competency_key": "backend_systems", "competency_name": "Backend Systems Engineering", "score": 3}],
        comments="Strong API design explanation.",
    )
    db_session.add(ev)
    db_session.commit()

    with TestClient(app) as client:
        create_res = client.post(
            "/api/decision-records",
            json={"interview_id": str(iv.id), "generated_by": "HR Reviewer"},
        )
        assert create_res.status_code == 201
        rec = create_res.json()
        rec_id = rec["id"]
        assert rec["workflow_state"] == "ready_for_review"
        assert rec["candidate_explanation_unlocked"] is False

        # Gated explanation must be locked before approval
        locked_res = client.get(f"/api/decision-records/{rec_id}/candidate-explanation")
        assert locked_res.status_code == 200
        assert locked_res.json()["unlocked"] is False
        assert locked_res.json()["summary"] is None

        # Save draft -> under_human_review
        draft_res = client.post(
            f"/api/decision-records/{rec_id}/review-draft",
            json={
                "reviewer_name": "HR Lead",
                "review_notes": "Reviewing backend evidence.",
                "final_decision": "Advance to final panel",
            },
        )
        assert draft_res.status_code == 200
        assert draft_res.json()["workflow_state"] == "under_human_review"
        assert draft_res.json()["final_decision"] == "Advance to final panel"

        # Approve + unlock candidate explanation -> decision_recorded
        signoff_res = client.post(
            f"/api/decision-records/{rec_id}/sign-off",
            json={
                "action": "approve",
                "reviewer_name": "HR Lead",
                "review_notes": "All evidence verified.",
                "approve_candidate_explanation": True,
            },
        )
        assert signoff_res.status_code == 200
        assert signoff_res.json()["workflow_state"] == "decision_recorded"
        assert signoff_res.json()["candidate_explanation_unlocked"] is True

        unlocked_res = client.get(f"/api/decision-records/{rec_id}/candidate-explanation")
        assert unlocked_res.status_code == 200
        assert unlocked_res.json()["unlocked"] is True
        assert unlocked_res.json()["summary"] is not None


def test_assistant_question_routing_mixed_unavailable_and_provider_failure(
    db_session: Session, make_test_app: Any
) -> None:
    """Verify analytics-only, RAG-only, mixed, unavailable ATS funnel, open wording, and AI failure."""
    from app.api.v1.endpoints.assistant import get_active_ai_provider as assistant_ai_dep
    from app.core.exceptions import AIProviderError
    from app.schemas.assistant import AssistantChatRequest
    from app.services.assistant import _build_routed_context_payload

    settings = build_test_settings()

    # 1. Analytics-only route (headcount & representation)
    routes_hc, ctx_hc = _build_routed_context_payload(
        db_session,
        request=AssistantChatRequest(
            question="How many active employees and women are in our workforce?",
            page_context="overview",
        ),
        settings=settings,
    )
    assert routes_hc.headcount_representation is True
    assert routes_hc.rag_policies is False
    assert "headcount_and_representation" in ctx_hc["workforce_intelligence"]
    assert "northstar_knowledge_base_rag" not in ctx_hc

    # 2. RAG-only route (Northstar policy)
    routes_rag, ctx_rag = _build_routed_context_payload(
        db_session,
        request=AssistantChatRequest(
            question="Explain Northstar's compensation salary-band policy and compa-ratio guidelines.",
            page_context="overview",
        ),
        settings=settings,
    )
    assert routes_rag.rag_policies is True
    assert len(ctx_rag["northstar_knowledge_base_rag"]) >= 1
    assert any(
        "Compensation" in item["document"]
        for item in ctx_rag["northstar_knowledge_base_rag"]
    )

    # 3. Mixed route (Analytics + RAG)
    routes_mix, ctx_mix = _build_routed_context_payload(
        db_session,
        request=AssistantChatRequest(
            question="How does Northstar's promotion policy compare to our actual promotion outcomes by gender?",
            page_context="workforce_equity",
        ),
        settings=settings,
    )
    assert routes_mix.promotions_leadership is True
    assert routes_mix.rag_policies is True
    assert "promotions_and_leadership" in ctx_mix["workforce_intelligence"]
    assert "northstar_knowledge_base_rag" in ctx_mix

    # 4. Unavailable ATS hiring-funnel data explicitly marked Unavailable
    routes_fn, ctx_fn = _build_routed_context_payload(
        db_session,
        request=AssistantChatRequest(
            question="What is our ATS hiring funnel conversion rate?",
            page_context="workforce_equity",
        ),
        settings=settings,
    )
    assert routes_fn.hiring_funnel is True
    assert ctx_fn["workforce_intelligence"]["ats_hiring_funnel"]["status"] == "Unavailable"

    # 5. Natural-language question without rigid keywords is NOT blocked as out of scope
    captured_prompts: list[str] = []

    class _CaptureAI(_RefactorFakeAIProvider):
        def generate_structured(self, system_prompt, user_prompt, schema, *, temperature=0.0):
            captured_prompts.append(user_prompt)
            return super().generate_structured(
                system_prompt, user_prompt, schema, temperature=temperature
            )

    app = make_test_app()
    app.dependency_overrides[assistant_ai_dep] = lambda: _CaptureAI()
    with TestClient(app) as client:
        ok_res = client.post(
            "/api/assistant/chat",
            json={"question": "Are there differences across teams or people?", "page_context": "overview"},
        )
        assert ok_res.status_code == 200
        assert "Out of inspection scope" not in ok_res.json()["answer"]
        assert len(captured_prompts) == 1

    # 6. AIProvider failure surfaces structured error, never fabricated metrics
    class _FailingAI(_RefactorFakeAIProvider):
        def generate_structured(self, system_prompt, user_prompt, schema, *, temperature=0.0):
            raise AIProviderError("Groq upstream unavailable", details={"status_code": 503})

    app.dependency_overrides[assistant_ai_dep] = lambda: _FailingAI()
    with TestClient(app) as client:
        fail_res = client.post(
            "/api/assistant/chat",
            json={"question": "What is our headcount?", "page_context": "workforce_equity"},
        )
        assert fail_res.status_code == 502
        assert fail_res.json()["error"]["code"] == "AI_PROVIDER_ERROR"
