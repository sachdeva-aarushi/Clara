"""Contextual 'Talk to Clara' service grounded strictly in persisted database records."""

from collections.abc import Callable
import json
from typing import Any
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.config import Settings
from app.models.decision_record import DecisionRecord
from app.models.evaluation_comparison import EvaluationComparison
from app.models.finding import Finding
from app.models.interview import Interview
from app.models.role import Role
from app.schemas.assistant import (
    AssistantChatRequest,
    AssistantChatResponse,
    AssistantLLMOutput,
)
from app.schemas.workforce_equity import WorkforceAnalyticsRequest
from app.services.ai.base import AIProvider
from app.services.workforce_equity.analytics import compute_pay_gap_analytics
from app.services.workforce_equity.intelligence import compute_workforce_intelligence

ASSISTANT_SYSTEM_PROMPT = """You are Clara, an enterprise Hiring-Integrity AI Assistant for Northstar Technologies.

STRICT GOVERNANCE RULES:
1. Answer ONLY using the persisted records provided in the context JSON below. Never invent findings, statistics, candidates, or quotes.
2. Every claim about a role, interview, evaluation, or decision record MUST cite supporting evidence (source_type, record_id, label, and verbatim excerpt from the context).
3. Clara NEVER selects, rejects, ranks, or recommends hiring/rejecting any candidate, and NEVER declares proven unlawful discrimination. Use cautious governance phrasing (e.g., "potential inconsistency requiring human review").
4. Individual candidate demographic data is never present and must never be inferred from names or styles. Aggregate demographic summaries may only be discussed when aggregate workforce context is provided.
5. If the requested record or evidence is not present in the context, state clearly what is missing rather than guessing."""


def _safe_uuid(raw: str | None) -> uuid.UUID | None:
    if not raw:
        return None
    try:
        return uuid.UUID(raw)
    except ValueError:
        return None


def _build_context_payload(
    session: Session,
    *,
    request: AssistantChatRequest,
    settings: Settings,
) -> dict[str, Any]:
    context: dict[str, Any] = {
        "page_context": request.page_context,
        "record_id": request.record_id,
    }

    target_uuid = _safe_uuid(request.record_id)

    # Load Roles & Stage 1 findings (no demographics)
    roles_stmt = select(Role).options(selectinload(Role.findings)).order_by(Role.updated_at.desc())
    if request.record_type == "role" and target_uuid is not None:
        roles_stmt = roles_stmt.where(Role.id == target_uuid)
    else:
        roles_stmt = roles_stmt.limit(5)
    roles = list(session.scalars(roles_stmt).all())
    context["roles"] = [
        {
            "role_id": str(r.id),
            "title": r.title,
            "role_family": r.role_family,
            "seniority": r.seniority,
            "status": r.status,
            "rubric_version": r.rubric_version,
            "findings": [
                {
                    "finding_id": str(f.id),
                    "category": f.category,
                    "severity": f.severity,
                    "excerpt": f.excerpt,
                    "rationale": f.rationale,
                    "suggested_revision": f.suggested_revision,
                    "review_status": f.review_status,
                }
                for f in (r.findings or [])[:8]
            ],
        }
        for r in roles
    ]

    # Load Interviews, Evaluations, and Stage 2 findings (strictly no demographics)
    iv_stmt = (
        select(Interview)
        .options(
            selectinload(Interview.candidate),
            selectinload(Interview.role),
            selectinload(Interview.evaluations),
            selectinload(Interview.findings),
        )
        .order_by(Interview.updated_at.desc())
    )
    if request.record_type == "interview" and target_uuid is not None:
        iv_stmt = iv_stmt.where(Interview.id == target_uuid)
    else:
        iv_stmt = iv_stmt.limit(6)
    interviews = list(session.scalars(iv_stmt).all())
    context["interviews"] = [
        {
            "interview_id": str(iv.id),
            "candidate_name": iv.candidate.display_name if iv.candidate else "Candidate",
            "role_title": iv.role.title if iv.role else "Role",
            "status": iv.status,
            "extracted_evidence": (iv.extracted_evidence or [])[:6],
            "evaluations": [
                {
                    "evaluation_id": str(ev.id),
                    "evaluator_name": ev.evaluator_name,
                    "comments": ev.comments,
                }
                for ev in (iv.evaluations or [])
            ],
            "findings": [
                {
                    "finding_id": str(f.id),
                    "category": f.category,
                    "severity": f.severity,
                    "excerpt": f.excerpt,
                    "rationale": f.rationale,
                    "review_status": f.review_status,
                }
                for f in (iv.findings or [])[:6]
            ],
        }
        for iv in interviews
    ]

    # Load Evaluation Comparisons
    comparisons = list(
        session.scalars(
            select(EvaluationComparison)
            .options(selectinload(EvaluationComparison.findings))
            .order_by(EvaluationComparison.created_at.desc())
            .limit(3)
        ).all()
    )
    context["evaluation_comparisons"] = [
        {
            "comparison_id": str(c.id),
            "summary": c.summary,
            "aligned_competencies": c.aligned_competencies,
            "findings": [
                {
                    "finding_id": str(f.id),
                    "category": f.category,
                    "severity": f.severity,
                    "excerpt": f.excerpt,
                    "paired_evidence": f.paired_evidence,
                    "rationale": f.rationale,
                    "review_status": f.review_status,
                }
                for f in (c.findings or [])
            ],
        }
        for c in comparisons
    ]

    # Load Decision Records
    dec_stmt = select(DecisionRecord).order_by(DecisionRecord.updated_at.desc())
    if request.record_type == "decision_record" and target_uuid is not None:
        dec_stmt = dec_stmt.where(DecisionRecord.id == target_uuid)
    else:
        dec_stmt = dec_stmt.limit(4)
    decisions = list(session.scalars(dec_stmt).all())
    context["decision_records"] = [
        {
            "decision_record_id": str(d.id),
            "status": d.status,
            "record_version": d.record_version,
            "candidate_explanation_approved": d.candidate_explanation_approved,
            "missing_evidence": d.missing_evidence,
            "rationale_draft": d.rationale_draft,
        }
        for d in decisions
    ]

    # Load open findings directly if queried
    open_findings = list(
        session.scalars(
            select(Finding)
            .where(Finding.review_status == "open")
            .order_by(Finding.created_at.desc())
            .limit(10)
        ).all()
    )
    context["open_findings"] = [
        {
            "finding_id": str(f.id),
            "stage": f.stage,
            "category": f.category,
            "severity": f.severity,
            "excerpt": f.excerpt,
            "rationale": f.rationale,
        }
        for f in open_findings
    ]

    # Aggregate workforce metrics ONLY when on workforce_equity or overview (never per-candidate)
    if request.page_context in ("workforce_equity", "overview"):
        wf_req = WorkforceAnalyticsRequest(min_cohort_size=settings.min_cohort_size)
        pay_gap = compute_pay_gap_analytics(session, wf_req, settings)
        intel = compute_workforce_intelligence(session, wf_req, settings)
        context["aggregate_workforce_intelligence"] = {
            "total_records": pay_gap.data_coverage.total_records,
            "coverage_pct": pay_gap.data_coverage.coverage_pct,
            "min_cohort_size": pay_gap.min_cohort_size,
            "findings": [f.model_dump() for f in intel.findings[:6]],
        }

    return context


def chat_with_clara(
    session: Session,
    *,
    request: AssistantChatRequest,
    settings: Settings,
    ai_provider_resolver: Callable[[], AIProvider],
) -> AssistantChatResponse:
    """Answer HR user question using Groq strictly from persisted Clara records."""
    ai_provider = ai_provider_resolver()
    context_payload = _build_context_payload(
        session, request=request, settings=settings
    )

    user_prompt = (
        f"CURRENT WORKSPACE PAGE: {request.page_context}\n"
        f"USER QUESTION: {request.question}\n\n"
        "PERSISTED CLARA CONTEXT JSON:\n"
        f"{json.dumps(context_payload, default=str)}"
    )

    llm_output = ai_provider.generate_structured(
        ASSISTANT_SYSTEM_PROMPT,
        user_prompt,
        AssistantLLMOutput,
        temperature=0.1,
    )

    return AssistantChatResponse(
        answer=llm_output.answer,
        citations=llm_output.citations,
        page_context=request.page_context,
        ai_provider=ai_provider.provider_name,
        ai_model=ai_provider.model_name,
    )
