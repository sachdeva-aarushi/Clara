"""Contextual 'Talk to Clara' service grounded strictly in persisted database records."""

from collections.abc import Callable
import json
import re
from typing import Any
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.config import Settings
from app.core.exceptions import AIProviderError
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
from app.services.knowledge_base.service import search_knowledge_base
from app.services.workforce_equity.analytics import compute_pay_gap_analytics
from app.services.workforce_equity.historical_intelligence import compute_full_workforce_intelligence
from app.services.workforce_equity.intelligence import compute_workforce_intelligence

ASSISTANT_SYSTEM_PROMPT = """You are Clara, Northstar Technologies' specialized Hiring Integrity & Gender Bias Inspector.

PERSONA & SIMPLE LANGUAGE:
- Write in clear, simple, everyday English so any HR reviewer can understand your answer immediately.
- Clearly identify any gender bias signals, double standards, unequal scrutiny, or asymmetric evaluation criteria, and explain in plain words why they matter and what HR should check next.
- Never open with casual chatbot filler ("Hello!", "Sure!", "Great question!").
- NEVER reveal internal API details, backend details, internal responses, JSON, schemas, payloads, database identifiers, model names, provider names, or internal thinking/reasoning.
- PLAIN TEXT ONLY: Never use markdown formatting of any kind (no **bold**, *italics*, # headings, backticks, code blocks, tables, or bullet symbols). Write only clean, simple plain text paragraphs.

INSPECTION FOCUS:
1. Job-description barriers: inflated tenure, unvalidated credentials, exclusionary or gendered trait wording.
2. Gender bias and double standards in evaluations: equivalent technical qualifications or answers praised as "strong", "confident", or "decisive" for one candidate while framed as "satisfactory", "aggressive", or "rigid" for another, or extra doubts about ownership and independence.
3. Resume vs. interview alignment: check stored candidate resumes alongside interview remarks to distinguish genuine skill/experience differences from unfair evaluation standards.
4. Decision-record completeness, missing evidence, and human sign-off accountability.
5. Aggregate gender pay gaps, leadership representation tapering, promotion disparities, and hiring-funnel drop-offs across Northstar Technologies.

STRICT GOVERNANCE & SCOPE GUARDRAILS:
1. REFUSE OFF-TOPIC REQUESTS: Answer ONLY questions about hiring integrity, gender bias, job descriptions, candidate resumes/interviews/evaluations, integrity findings, decision records, and aggregate workforce equity. Refuse math, trivia, coding, or casual chatter in one simple sentence.
2. EVIDENCE ONLY: State ONLY facts, quotes, and metrics present in Northstar Technologies' stored records provided below. Never invent findings, statistics, or quotes.
3. CLEAN HUMAN CITATIONS: Reference evidence using simple HR labels (such as "Evaluator Comment" or "Stored Resume") and exact quotes.
4. GOVERNANCE BOUNDARY: Clara never selects, rejects, ranks, or recommends hiring/rejecting any candidate, and never declares proven unlawful discrimination. Always frame findings as potential gender bias or unequal standards requiring human review.
5. DEMOGRAPHIC ISOLATION: Never infer gender from candidate names or resumes. Discuss demographic patterns only when voluntarily reported or at the aggregate workforce level."""

_GREETING_ONLY_RE = re.compile(
    r"^\s*(hi|hello|hey|yo|sup|greetings|good\s+(morning|afternoon|evening))(\s+clara)?[!.,\s]*$",
    re.IGNORECASE,
)

_DOMAIN_KEYWORDS = {
    "clara",
    "role",
    "jd",
    "job",
    "description",
    "rubric",
    "requirement",
    "competency",
    "competencies",
    "interview",
    "candidate",
    "transcript",
    "evaluator",
    "interviewer",
    "feedback",
    "comment",
    "confident",
    "aggressive",
    "double",
    "standard",
    "bias",
    "gender",
    "women",
    "men",
    "equity",
    "equality",
    "inequality",
    "disparity",
    "disparities",
    "pay",
    "gap",
    "compensation",
    "salary",
    "bonus",
    "leadership",
    "promotion",
    "retention",
    "funnel",
    "hiring",
    "decision",
    "record",
    "finding",
    "findings",
    "flag",
    "flagged",
    "inconsistent",
    "inconsistency",
    "inconsistencies",
    "audit",
    "evidence",
    "review",
    "sign-off",
    "signoff",
    "cohort",
    "suppressed",
    "representation",
    "northstar",
    "overview",
    "requisition",
    "integrity",
    "missing",
    "score",
    "scores",
    "barrier",
    "exclusionary",
    "vague",
    "inflated",
    "evaluation",
    "evaluations",
    "asymmetry",
    "asymmetries",
    "asymmetric",
    "unequal",
    "standards",
    "scrutiny",
    "assertiveness",
    "language",
    "difference",
    "differences",
    "legitimate",
    "resume",
    "resumes",
    "compare",
    "comparison",
    "remark",
    "remarks",
    "consistency",
    "fairness",
    "risk",
    "risks",
    "subtle",
    "sarah",
    "alex",
    "qualification",
    "qualifications",
    "experience",
    "skill",
    "skills",
    "pattern",
    "patterns",
}

_OFF_TOPIC_ARITHMETIC_RE = re.compile(r"^\s*[\d\s+\-*/().=?a-z]{1,40}\d+\s*[+\-*/]\s*\d+", re.IGNORECASE)


def _to_plain_text(text: str) -> str:
    """Strip any internal reasoning tags or markdown syntax so output is simple plain text."""
    cleaned = re.sub(r"<think>.*?</think>", "", text, flags=re.DOTALL | re.IGNORECASE)
    cleaned = re.sub(r"```.*?```", "", cleaned, flags=re.DOTALL)
    cleaned = re.sub(r"^#{1,6}\s*", "", cleaned, flags=re.MULTILINE)
    cleaned = re.sub(r"^\s*[-*•]\s+", "", cleaned, flags=re.MULTILINE)
    cleaned = re.sub(r"\*\*(.*?)\*\*", r"\1", cleaned)
    cleaned = re.sub(r"__(.*?)__", r"\1", cleaned)
    cleaned = re.sub(r"\*(.*?)\*", r"\1", cleaned)
    cleaned = re.sub(r"`([^`]*)`", r"\1", cleaned)
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
    return cleaned.strip()


def _is_off_topic_query(question: str) -> bool:
    lowered = question.lower().strip()
    if _GREETING_ONLY_RE.match(lowered):
        return False
    tokens = set(re.findall(r"[a-z0-9_-]+", lowered))
    if tokens & _DOMAIN_KEYWORDS:
        return False
    if _OFF_TOPIC_ARITHMETIC_RE.search(lowered):
        return True
    return True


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
            "resume_filename": iv.resume_filename,
            "resume_excerpt": (iv.resume_text or "")[:1500] if iv.resume_text else None,
            "remarks": iv.remarks,
            "transcript_excerpt": (iv.verified_transcript or iv.reference_transcript or "")[:1200],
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

    # Aggregate workforce metrics (strictly aggregate & separated from individual evaluations)
    wf_req = WorkforceAnalyticsRequest(min_cohort_size=settings.min_cohort_size)
    pay_gap = compute_pay_gap_analytics(session, wf_req, settings)
    intel = compute_workforce_intelligence(session, wf_req, settings)
    full_intel = compute_full_workforce_intelligence(session, wf_req, settings)
    context["organization_workforce_summary"] = {
        "data_source": "Imported HR CSV Datasets (PostgreSQL)" if not full_intel.is_synthetic else "Seeded Demo Dataset",
        "total_roster_employees": full_intel.data_coverage.total_employees,
        "active_employees": full_intel.kpis.total_workforce,
        "womens_active_representation_pct": full_intel.kpis.womens_representation_pct,
        "leadership_representation_pct": full_intel.kpis.leadership_representation_pct,
        "raw_gender_pay_gap_pct": full_intel.kpis.raw_gender_pay_gap_pct,
        "stratified_like_for_like_gap_pct": full_intel.kpis.adjusted_pay_gap_pct,
        "promotion_rate_diff_pp": full_intel.kpis.promotion_rate_diff_pp,
        "promotion_outcomes_by_gender": [
            {
                "group": v.demographic_group,
                "promoted": v.promoted_count,
                "assessed_in_progression": v.headcount,
                "promotion_rate_pct": v.promotion_rate_pct,
                "suppressed": v.is_suppressed,
            }
            for v in full_intel.promotion_progression.velocity_by_gender
        ],
        "ats_hiring_funnel_status": (
            "Available"
            if len(full_intel.hiring_funnel) > 0
            else "Unavailable — no ATS hiring-funnel dataset has been imported."
        ),
        "historical_periods": [p.period for p in full_intel.historical_trends.series],
        "demographic_coverage_pct": full_intel.data_coverage.demographic_coverage_pct,
        "min_cohort_size": pay_gap.min_cohort_size,
        "findings": [f.model_dump() for f in intel.findings[:6]],
    }

    # Hybrid RAG retrieval over Northstar Technologies Knowledge Base
    kb_hits = search_knowledge_base(session, query=request.question, top_k=4)
    if kb_hits:
        context["northstar_knowledge_base_policies"] = [
            {
                "document": h["title"],
                "doc_type": h["doc_type"],
                "excerpt": h["content"][:500],
            }
            for h in kb_hits
        ]

    return context


def chat_with_clara(
    session: Session,
    *,
    request: AssistantChatRequest,
    settings: Settings,
    ai_provider_resolver: Callable[[], AIProvider],
) -> AssistantChatResponse:
    """Answer HR user question using Groq strictly from persisted Clara records."""
    # Ensure AI provider is configured before serving any assistant turn
    ai_provider = ai_provider_resolver()

    if _GREETING_ONLY_RE.match(request.question):
        return AssistantChatResponse(
            answer=(
                "Clara Inspection Desk active. Specify a job description, candidate evaluation, "
                "flagged inconsistency, decision record, or workforce disparity metric to audit "
                "the persisted evidence."
            ),
            citations=[],
            page_context=request.page_context,
            ai_provider=ai_provider.provider_name,
            ai_model=ai_provider.model_name,
        )

    if _is_off_topic_query(request.question):
        return AssistantChatResponse(
            answer=(
                "Out of inspection scope. I am Clara, a Hiring Integrity & Gender Equity Inspector "
                "for Northstar Technologies, and I only analyze persisted job descriptions, "
                "interview evaluations, integrity findings, decision records, and aggregate "
                "workforce equity metrics. Ask about a specific record, finding, or disparity."
            ),
            citations=[],
            page_context=request.page_context,
            ai_provider=ai_provider.provider_name,
            ai_model=ai_provider.model_name,
        )

    full_context = _build_context_payload(
        session, request=request, settings=settings
    )
    q_low = request.question.lower()
    is_workforce_or_policy = request.page_context == "workforce_equity" or any(
        kw in q_low
        for kw in (
            "workforce",
            "headcount",
            "employee",
            "pay gap",
            "salary",
            "compensation",
            "bonus",
            "equity",
            "promotion",
            "progression",
            "leadership",
            "representation",
            "funnel",
            "policy",
            "band",
            "grade",
            "hierarchy",
            "northstar",
            "guideline",
        )
    )
    if is_workforce_or_policy:
        context_payload = {
            "page_context": full_context.get("page_context"),
            "organization_workforce_summary": full_context.get("organization_workforce_summary"),
            "northstar_knowledge_base_policies": full_context.get("northstar_knowledge_base_policies", []),
        }
    else:
        context_payload = full_context

    user_prompt = (
        f"CURRENT SECTION: {request.page_context.replace('_', ' ')}\n"
        f"QUESTION FROM HR TEAM: {request.question}\n\n"
        "NORTHSTAR TECHNOLOGIES PERSISTED INFORMATION:\n"
        f"{json.dumps(context_payload, default=str)}"
    )

    try:
        llm_output = ai_provider.generate_structured(
            ASSISTANT_SYSTEM_PROMPT,
            user_prompt[:6000],
            AssistantLLMOutput,
            temperature=0.1,
        )
    except AIProviderError as exc:
        details = exc.details if isinstance(exc.details, dict) else {}
        if details.get("status_code") != 400:
            raise
        # Fallback to plain-text completion if strict json_schema returns 400
        text_answer = ai_provider.generate_text(
            ASSISTANT_SYSTEM_PROMPT,
            user_prompt,
            temperature=0.1,
        )
        return AssistantChatResponse(
            answer=_to_plain_text(text_answer),
            citations=[],
            page_context=request.page_context,
            ai_provider=ai_provider.provider_name,
            ai_model=ai_provider.model_name,
        )

    clean_citations = [
        cit
        for cit in llm_output.citations
        if cit.source_type.lower() not in ("page_context", "workspace_content", "json")
        and "json" not in cit.excerpt.lower()
    ]

    return AssistantChatResponse(
        answer=_to_plain_text(llm_output.answer),
        citations=clean_citations,
        page_context=request.page_context,
        ai_provider=ai_provider.provider_name,
        ai_model=ai_provider.model_name,
    )
