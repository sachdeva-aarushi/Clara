"""Contextual 'Talk to Clara' intelligence & question-routing service grounded in persisted records."""

from collections.abc import Callable
from dataclasses import dataclass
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
from app.services.workforce_equity.analytics import (
    compute_pay_gap_analytics,
    compute_representation_analytics,
)
from app.services.workforce_equity.historical_intelligence import compute_full_workforce_intelligence
from app.services.workforce_equity.intelligence import compute_workforce_intelligence

ASSISTANT_SYSTEM_PROMPT = """You are Clara, Northstar Technologies' Hiring Integrity, Workforce Equity, and Company Policy Inspector.

PERSONA & COMMUNICATION STYLE:
- Write in clear, conversational, everyday English so any HR or leadership reviewer can understand your answer immediately.
- Explain calculations clearly, citing reporting periods, denominators, sample sizes, calculation definitions, and data limitations when discussing metrics.
- Cite Northstar Technologies policies by their document title and policy section reference when answering policy or organizational structure questions.
- Identify any gender bias signals, double standards, unequal scrutiny, or asymmetric evaluation criteria in plain words and explain what HR should review next.
- Never open with casual chatbot filler ("Hello!", "Sure!", "Great question!").
- NEVER reveal internal API details, backend details, internal responses, JSON, schemas, payloads, database identifiers, model names, provider names, or internal thinking/reasoning.
- PLAIN TEXT ONLY: Never use markdown formatting of any kind (no **bold**, *italics*, # headings, backticks, code blocks, tables, or bullet symbols). Write only clean, simple plain text paragraphs.

STRICT GOVERNANCE & SCOPE GUARDRAILS:
1. EVIDENCE ONLY: State ONLY facts, quotes, policy rules, and metrics present in the retrieved Northstar Technologies data below. Never invent findings, statistics, funnel numbers, or quotes.
2. UNAVAILABLE DATA HONESTY: If a metric (such as ATS hiring-funnel conversion rates when no ATS dataset is imported, or retention without exit dates) is marked unavailable in the retrieved context, state explicitly that it is unavailable and why.
3. DISTINGUISH RAW VS LIKE-FOR-LIKE: Never present raw mean/median pay gaps as statistically adjusted pay gaps. Explain that raw gaps reflect level and job-family mix, while stratified like-for-like comparisons group comparable employees by job family, level, and grade where cohort size permits.
4. GOVERNANCE BOUNDARY: Clara never selects, rejects, ranks, or recommends hiring/rejecting any candidate, and never declares proven unlawful discrimination from descriptive disparities. Always frame findings as descriptive patterns or potential inconsistencies requiring human review.
5. DEMOGRAPHIC ISOLATION: Never infer gender from candidate names or resumes. Discuss demographic patterns only when voluntarily reported or at the aggregate workforce level."""

_GREETING_ONLY_RE = re.compile(
    r"^\s*(hi|hello|hey|yo|sup|greetings|good\s+(morning|afternoon|evening))(\s+clara)?[!.,\s]*$",
    re.IGNORECASE,
)

_OFF_TOPIC_ARITHMETIC_RE = re.compile(
    r"(?:^|\s)\d+\s*[+\-*/]\s*\d+(?:\s|$|[?!=])",
    re.IGNORECASE,
)
_OFF_TOPIC_PATTERNS_RE = re.compile(
    r"\b(capital of|weather in|recipe for|write (a |me )?(python|javascript|java|c\+\+) code|solve this math|tell me a joke)\b",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class QuestionRoutes:
    headcount_representation: bool
    compensation: bool
    promotions_leadership: bool
    hiring_funnel: bool
    rag_policies: bool
    evaluation_records: bool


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
    if _OFF_TOPIC_ARITHMETIC_RE.search(lowered) or _OFF_TOPIC_PATTERNS_RE.search(lowered):
        return True
    return False


def _safe_uuid(raw: str | None) -> uuid.UUID | None:
    if not raw:
        return None
    try:
        return uuid.UUID(raw)
    except ValueError:
        return None


def _has_word(q: str, *words: str) -> bool:
    return any(re.search(rf"\b{re.escape(w)}\b", q) for w in words)


def _classify_question_routes(question: str, page_context: str, record_id: str | None) -> QuestionRoutes:
    q = question.lower()
    headcount_rep = _has_word(
        q,
        "headcount",
        "employee",
        "employees",
        "roster",
        "workforce",
        "representation",
        "women",
        "men",
        "gender",
        "department",
        "departments",
        "job family",
        "job-family",
        "level",
        "levels",
        "coverage",
        "how many",
        "people",
        "staff",
        "disparity",
        "disparities",
        "equity",
    )
    comp = _has_word(
        q,
        "pay",
        "salary",
        "salaries",
        "compensation",
        "bonus",
        "bonuses",
        "equity",
        "stock",
        "compa",
        "compa-ratio",
        "gap",
        "gaps",
        "median",
        "mean",
        "like-for-like",
        "like for like",
        "adjusted",
        "band",
        "bands",
        "grade",
        "grades",
        "disparity",
        "disparities",
    )
    promo_lead = _has_word(
        q,
        "promotion",
        "promotions",
        "promoted",
        "progression",
        "velocity",
        "broken rung",
        "leadership",
        "manager",
        "managers",
        "director",
        "directors",
        "vp",
        "vps",
        "executive",
        "executives",
        "c-suite",
        "pipeline",
        "retention",
        "attrition",
        "tenure",
        "time in role",
        "disparity",
        "disparities",
    )
    funnel = _has_word(
        q,
        "hiring",
        "hire",
        "hired",
        "recruitment",
        "recruiting",
        "funnel",
        "application",
        "applications",
        "screening",
        "offer",
        "offers",
        "conversion",
        "drop-off",
        "drop off",
        "ats",
        "hiring rate",
    )
    rag = _has_word(
        q,
        "policy",
        "policies",
        "guideline",
        "guidelines",
        "rule",
        "rules",
        "principle",
        "principles",
        "northstar",
        "company",
        "structure",
        "hierarchy",
        "definition",
        "definitions",
        "band",
        "bands",
        "grade",
        "grades",
        "scorecard",
        "rubric",
        "how does",
        "what is",
        "explain",
        "fairness",
        "governance",
    )
    eval_rec = bool(record_id) or page_context in (
        "role_integrity",
        "evaluation_integrity",
        "decision_records",
    ) or _has_word(
        q,
        "jd",
        "job description",
        "interview",
        "interviews",
        "candidate",
        "candidates",
        "transcript",
        "transcripts",
        "resume",
        "resumes",
        "remark",
        "remarks",
        "evaluator",
        "interviewer",
        "feedback",
        "decision record",
        "sign-off",
        "signoff",
        "asymmetry",
        "asymmetries",
        "assertiveness",
        "scrutiny",
        "confident",
        "aggressive",
    )

    if page_context == "workforce_equity" and not (
        headcount_rep or comp or promo_lead or funnel or rag
    ):
        headcount_rep = comp = promo_lead = rag = True

    if not (headcount_rep or comp or promo_lead or funnel or rag or eval_rec):
        headcount_rep = comp = promo_lead = rag = True

    return QuestionRoutes(
        headcount_representation=headcount_rep,
        compensation=comp,
        promotions_leadership=promo_lead,
        hiring_funnel=funnel,
        rag_policies=rag,
        evaluation_records=eval_rec,
    )


def _load_evaluation_context(
    session: Session,
    *,
    request: AssistantChatRequest,
) -> dict[str, Any]:
    eval_ctx: dict[str, Any] = {}
    target_uuid = _safe_uuid(request.record_id)

    if request.page_context == "role_integrity" or request.record_type == "role":
        roles_stmt = select(Role).options(selectinload(Role.findings)).order_by(Role.updated_at.desc())
        roles_stmt = roles_stmt.where(Role.id == target_uuid) if target_uuid else roles_stmt.limit(4)
        roles = list(session.scalars(roles_stmt).all())
        eval_ctx["roles"] = [
            {
                "title": r.title,
                "role_family": r.role_family,
                "seniority": r.seniority,
                "status": r.status,
                "rubric_version": r.rubric_version,
                "findings": [
                    {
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

    if request.page_context == "evaluation_integrity" or request.record_type == "interview":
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
        iv_stmt = iv_stmt.where(Interview.id == target_uuid) if target_uuid else iv_stmt.limit(4)
        interviews = list(session.scalars(iv_stmt).all())
        eval_ctx["interviews"] = [
            {
                "candidate_name": iv.candidate.display_name if iv.candidate else "Candidate",
                "role_title": iv.role.title if iv.role else "Role",
                "interview_round": iv.interview_round,
                "interviewer_name": iv.interviewer_name,
                "status": iv.status,
                "resume_filename": iv.resume_filename,
                "resume_excerpt": (iv.resume_text or "")[:1200] if iv.resume_text else None,
                "remarks": iv.remarks,
                "transcript_excerpt": (iv.verified_transcript or iv.reference_transcript or "")[:1200],
                "evaluations": [
                    {
                        "evaluator_name": ev.evaluator_name,
                        "comments": ev.comments,
                        "scores": ev.scores,
                    }
                    for ev in (iv.evaluations or [])
                ],
                "findings": [
                    {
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

        comparisons = list(
            session.scalars(
                select(EvaluationComparison)
                .options(selectinload(EvaluationComparison.findings))
                .order_by(EvaluationComparison.created_at.desc())
                .limit(2)
            ).all()
        )
        if comparisons:
            eval_ctx["evaluation_comparisons"] = [
                {
                    "summary": c.summary,
                    "aligned_competencies": c.aligned_competencies,
                    "findings": [
                        {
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

    if request.page_context == "decision_records" or request.record_type == "decision_record":
        dec_stmt = select(DecisionRecord).order_by(DecisionRecord.updated_at.desc())
        dec_stmt = dec_stmt.where(DecisionRecord.id == target_uuid) if target_uuid else dec_stmt.limit(4)
        decisions = list(session.scalars(dec_stmt).all())
        eval_ctx["decision_records"] = [
            {
                "status": d.status,
                "final_decision": d.final_decision,
                "record_version": d.record_version,
                "candidate_explanation_approved": d.candidate_explanation_approved,
                "missing_evidence": d.missing_evidence,
                "rationale_draft": d.rationale_draft,
            }
            for d in decisions
        ]

    if not eval_ctx:
        open_findings = list(
            session.scalars(
                select(Finding)
                .where(Finding.review_status == "open")
                .order_by(Finding.created_at.desc())
                .limit(6)
            ).all()
        )
        if open_findings:
            eval_ctx["open_findings"] = [
                {
                    "stage": f.stage,
                    "category": f.category,
                    "severity": f.severity,
                    "excerpt": f.excerpt,
                    "rationale": f.rationale,
                }
                for f in open_findings
            ]

    return eval_ctx


def _build_routed_context_payload(
    session: Session,
    *,
    request: AssistantChatRequest,
    settings: Settings,
) -> tuple[QuestionRoutes, dict[str, Any]]:
    routes = _classify_question_routes(
        request.question, request.page_context, request.record_id
    )
    context: dict[str, Any] = {
        "page_context": request.page_context,
        "routed_sources": {
            "structured_workforce_analytics": (
                routes.headcount_representation
                or routes.compensation
                or routes.promotions_leadership
                or routes.hiring_funnel
            ),
            "northstar_knowledge_base_rag": routes.rag_policies,
            "evaluation_and_role_records": routes.evaluation_records,
        },
    }

    needs_analytics = (
        routes.headcount_representation
        or routes.compensation
        or routes.promotions_leadership
        or routes.hiring_funnel
    )
    if needs_analytics:
        wf_req = WorkforceAnalyticsRequest(min_cohort_size=settings.min_cohort_size)
        full_intel = compute_full_workforce_intelligence(session, wf_req, settings)
        wf_ctx: dict[str, Any] = {
            "data_source": (
                "Uploaded Enterprise HR CSV Datasets (PostgreSQL)"
                if not full_intel.is_synthetic
                else "Synthetic Demonstration Workforce Dataset"
            ),
            "is_synthetic_dataset": full_intel.is_synthetic,
            "last_successful_import": (
                full_intel.last_successful_import.model_dump()
                if full_intel.last_successful_import
                else None
            ),
            "min_cohort_size_suppression": full_intel.min_cohort_size,
            "reporting_periods": [p.period for p in full_intel.historical_trends.series]
            or full_intel.available_filters.periods,
            "data_coverage": full_intel.data_coverage.model_dump(),
        }

        if routes.headcount_representation:
            rep = compute_representation_analytics(session, wf_req, settings)
            intel = compute_workforce_intelligence(session, wf_req, settings)
            wf_ctx["headcount_and_representation"] = {
                "total_roster_employees_distinct": full_intel.data_coverage.total_employees,
                "active_employees_distinct": full_intel.kpis.total_workforce,
                "womens_active_representation_pct": full_intel.kpis.womens_representation_pct,
                "by_department": [r.model_dump() for r in intel.department_representation],
                "by_job_family": [r.model_dump() for r in intel.job_family_representation],
                "by_level": [r.model_dump() for r in rep.representation_by_level],
            }
            engineering_department = next(
                (
                    department
                    for department in full_intel.available_filters.departments
                    if department.casefold() == "engineering"
                ),
                None,
            )
            if engineering_department:
                engineering_request = wf_req.model_copy(
                    update={"department": engineering_department}
                )
                engineering_rep = compute_representation_analytics(
                    session, engineering_request, settings
                )
                wf_ctx["engineering_representation_by_level"] = [
                    row.model_dump()
                    for row in engineering_rep.representation_by_level
                ]

        if routes.compensation:
            pay_gap = compute_pay_gap_analytics(session, wf_req, settings)
            wf_ctx["compensation_analytics"] = {
                "calculation_definition": full_intel.compensation_intelligence.methodology_note,
                "raw_mean_base_pay_gap_pct": full_intel.kpis.raw_gender_pay_gap_pct,
                "stratified_like_for_like_gap_pct": full_intel.kpis.adjusted_pay_gap_pct,
                "statistically_adjusted_regression_gap": "Not claimed — stratified like-for-like cohort comparisons only.",
                "overall_by_gender_mean_and_median": [
                    g.model_dump() for g in pay_gap.raw_groups
                ],
                "base_bonus_equity_by_gender": [
                    v.model_dump()
                    for v in full_intel.compensation_intelligence.variable_compensation
                ],
                "like_for_like_cells_by_dept_level_grade": [
                    c.model_dump()
                    for c in full_intel.compensation_intelligence.like_for_like_cells[:15]
                ],
                "compensation_anomalies": [
                    a.model_dump()
                    for a in full_intel.compensation_intelligence.anomalies[:8]
                ],
            }

        if routes.promotions_leadership:
            wf_ctx["promotions_and_leadership"] = {
                "leadership_representation_pct": full_intel.kpis.leadership_representation_pct,
                "leadership_pipeline_by_level": [
                    s.model_dump()
                    for s in full_intel.leadership_representation.pipeline_stages
                ],
                "promotion_rate_diff_pp": full_intel.kpis.promotion_rate_diff_pp,
                "promotion_outcomes_by_gender": [
                    v.model_dump()
                    for v in full_intel.promotion_progression.velocity_by_gender
                ],
                "broken_rung_ic_to_management": (
                    full_intel.promotion_progression.broken_rung.model_dump()
                    if full_intel.promotion_progression.broken_rung
                    else None
                ),
                "performance_to_promotion": [
                    r.model_dump()
                    for r in full_intel.promotion_progression.performance_to_promotion
                ],
                "retention_and_attrition_note": full_intel.promotion_progression.attrition_before_promotion_note,
                "historical_trends": [
                    p.model_dump() for p in full_intel.historical_trends.series
                ],
                "historical_limitation_note": full_intel.historical_trends.limitation_notice,
            }

        if routes.hiring_funnel:
            if len(full_intel.hiring_funnel) > 0:
                wf_ctx["ats_hiring_funnel"] = {
                    "status": "Available",
                    "groups": [g.model_dump() for g in full_intel.hiring_funnel],
                }
            else:
                wf_ctx["ats_hiring_funnel"] = {
                    "status": "Unavailable",
                    "reason": "No ATS hiring-funnel dataset has been imported. Do not invent or estimate funnel metrics.",
                }

        if full_intel.findings:
            wf_ctx["deterministic_workforce_findings"] = [
                f.model_dump() for f in full_intel.findings[:6]
            ]

        context["workforce_intelligence"] = wf_ctx

    if routes.rag_policies:
        kb_hits = search_knowledge_base(session, query=request.question, top_k=4)
        context["northstar_knowledge_base_rag"] = [
            {
                "document": h["title"],
                "category": h.get("category", h["doc_type"]),
                "source_reference": h.get("source_reference", h["title"]),
                "is_synthetic": h["is_synthetic"],
                "excerpt": h["content"],
            }
            for h in kb_hits
        ]

    if routes.evaluation_records:
        eval_ctx = _load_evaluation_context(session, request=request)
        if eval_ctx:
            context["evaluation_and_role_records"] = eval_ctx

    return routes, context


def _format_percentage(value: Any) -> str:
    if isinstance(value, (int, float)):
        return f"{value:.1f}%"
    return "not available"


def _format_representation_groups(
    groups: Any,
    *,
    percentage_field: str,
) -> str:
    if not isinstance(groups, list) or not groups:
        return "No reported demographic breakdown is available."

    formatted: list[str] = []
    for group in groups:
        if not isinstance(group, dict):
            continue
        name = str(group.get("demographic_group") or "Unspecified group")
        if group.get("is_suppressed"):
            formatted.append(f"{name}: suppressed to protect small cohorts")
            continue
        headcount = group.get("headcount")
        count_note = f", n={headcount}" if isinstance(headcount, int) else ""
        formatted.append(
            f"{name}: {_format_percentage(group.get(percentage_field))}{count_note}"
        )
    return "; ".join(formatted) or "No reported demographic breakdown is available."


def _scripted_workforce_answer(
    question: str,
    context: dict[str, Any],
) -> str | None:
    normalized = re.sub(r"\s+", " ", question.casefold())
    workforce = context.get("workforce_intelligence")
    if not isinstance(workforce, dict):
        return None

    source_note = (
        "This is synthetic demonstration data, not real employee information."
        if workforce.get("is_synthetic_dataset")
        else "This uses the currently active uploaded workforce records."
    )

    if "gender representation" in normalized and "engineering" in normalized:
        headcount = workforce.get("headcount_and_representation", {})
        department_rows = headcount.get("by_department", []) if isinstance(headcount, dict) else []
        engineering = next(
            (
                row
                for row in department_rows
                if isinstance(row, dict)
                and str(row.get("dimension_value", "")).casefold() == "engineering"
            ),
            None,
        )
        department_result = (
            _format_representation_groups(
                engineering.get("groups", []), percentage_field="share_pct"
            )
            if engineering
            else "No Engineering department records are available."
        )

        levels = workforce.get("engineering_representation_by_level", [])
        level_results = []
        if isinstance(levels, list):
            for row in levels:
                if isinstance(row, dict):
                    level_results.append(
                        f"{row.get('level', 'Unspecified level')}: "
                        f"{_format_representation_groups(row.get('groups', []), percentage_field='share_of_level_pct')}"
                    )
        level_result = (
            "; ".join(level_results)
            if level_results
            else "Engineering level data is unavailable or suppressed."
        )
        return (
            f"Engineering representation by reported gender is {department_result}. "
            f"Within Engineering, representation by level is {level_result}. "
            f"{source_note} Suppressed groups are omitted to protect small cohorts."
        )

    if "salary differences" in normalized or "pay equity" in normalized:
        compensation = workforce.get("compensation_analytics", {})
        if not isinstance(compensation, dict):
            return None
        raw_gap = _format_percentage(
            compensation.get("raw_mean_base_pay_gap_pct")
        )
        adjusted_gap = _format_percentage(
            compensation.get("stratified_like_for_like_gap_pct")
        )
        cell_results: list[tuple[float, str]] = []
        cells = compensation.get("like_for_like_cells_by_dept_level_grade", [])
        if isinstance(cells, list):
            for cell in cells:
                if not isinstance(cell, dict):
                    continue
                for group in cell.get("groups", []):
                    if (
                        not isinstance(group, dict)
                        or group.get("is_reference")
                        or group.get("is_suppressed")
                        or not isinstance(group.get("median_total_gap_pct"), (int, float))
                    ):
                        continue
                    gap = float(group["median_total_gap_pct"])
                    cell_results.append(
                        (
                            abs(gap),
                            (
                                f"{group.get('demographic_group')} in {cell.get('job_family')} "
                                f"{cell.get('level')}: {gap:+.1f}% median total compensation "
                                f"gap (n={group.get('comp_sample_count')})"
                            ),
                        )
                    )
        cell_summary = (
            "; ".join(text for _, text in sorted(cell_results, reverse=True)[:3])
            if cell_results
            else "No unsuppressed like-for-like cells are available for a detailed comparison."
        )
        return (
            f"The overall raw mean base-pay gap is {raw_gap}; the stratified "
            f"like-for-like gap is {adjusted_gap}. The like-for-like view compares "
            f"employees within matching job families and levels. Patterns available "
            f"for review: {cell_summary}. These are descriptive comparisons, not "
            f"tests of statistical significance or proof of unequal treatment. {source_note}"
        )

    if "hiring outcomes" in normalized and "six months" in normalized:
        funnel = workforce.get("ats_hiring_funnel", {})
        if not isinstance(funnel, dict) or funnel.get("status") == "Unavailable":
            reason = (
                funnel.get("reason")
                if isinstance(funnel, dict)
                else "No ATS hiring-funnel data is available."
            )
            return (
                f"I can’t assess gender differences in hiring outcomes over the last "
                f"six months because {reason} No funnel rates have been estimated. "
                f"{source_note}"
            )
        groups = funnel.get("groups", [])
        if not isinstance(groups, list) or not groups:
            return (
                "The stored hiring-funnel data does not contain a reportable "
                "gender breakdown, so I can’t compare outcomes by gender. "
                f"{source_note}"
            )
        group_summaries = []
        for group in groups:
            if not isinstance(group, dict):
                continue
            name = str(group.get("demographic_group") or "Unspecified group")
            if group.get("is_suppressed"):
                group_summaries.append(
                    f"{name}: stage rates suppressed to protect small cohorts"
                )
                continue
            group_summaries.append(
                f"{name}: {group.get('hired_count', 0)} of {group.get('applied_count', 0)} "
                f"applicants hired ({_format_percentage(group.get('applied_to_hired_pct'))}); "
                f"screen-to-onsite {_format_percentage(group.get('screen_to_onsite_pct'))}, "
                f"onsite-to-offer {_format_percentage(group.get('onsite_to_offer_pct'))}"
            )
        return (
            "The available funnel figures are aggregates across stored records and "
            "do not isolate a verified six-month window. " + "; ".join(group_summaries) +
            f". Review stage definitions and sample sizes before drawing conclusions. {source_note}"
        )

    if "leadership positions" in normalized and "overall workforce" in normalized:
        leadership = workforce.get("promotions_and_leadership", {})
        headcount = workforce.get("headcount_and_representation", {})
        leadership_pct = (
            leadership.get("leadership_representation_pct")
            if isinstance(leadership, dict)
            else None
        )
        workforce_pct = (
            headcount.get("womens_active_representation_pct")
            if isinstance(headcount, dict)
            else None
        )
        return (
            f"Women hold {_format_percentage(leadership_pct)} of reported leadership "
            f"positions, compared with {_format_percentage(workforce_pct)} of the "
            f"overall reported workforce. These descriptive percentages use reported "
            f"demographics and may be limited by small-cohort suppression. {source_note}"
        )

    if "three biggest potential gender-equity concerns" in normalized:
        findings = workforce.get("deterministic_workforce_findings", [])
        if not isinstance(findings, list) or not findings:
            return (
                "The current deterministic checks did not flag a top concern in the "
                "available data. This is not proof that no disparities exist; review "
                "data coverage and suppressed cohorts before drawing conclusions. "
                f"{source_note}"
            )
        severity_order = {"high": 0, "medium": 1, "low": 2}
        sorted_findings = sorted(
            (finding for finding in findings if isinstance(finding, dict)),
            key=lambda finding: severity_order.get(str(finding.get("severity")), 3),
        )[:3]
        concerns = [
            f"{finding.get('title', 'Potential pattern')} "
            f"({finding.get('severity', 'unrated')}; "
            f"{finding.get('actual_metric', 'metric unavailable')} vs. "
            f"{finding.get('baseline', 'baseline unavailable')}; "
            f"n={finding.get('sample_size', 'unknown')}). "
            f"Suggested review: {finding.get('recommended_investigation', 'Review the underlying records.')}"
            for finding in sorted_findings
        ]
        return (
            "The highest-priority patterns flagged by the deterministic checks are: "
            + " ".join(concerns)
            + f"These are review signals, not conclusions of bias or causation. {source_note}"
        )

    return None


def chat_with_clara(
    session: Session,
    *,
    request: AssistantChatRequest,
    settings: Settings,
    ai_provider_resolver: Callable[[], AIProvider],
) -> AssistantChatResponse:
    """Answer HR user question using routed SQL analytics, RAG policies, and persisted records."""
    if _GREETING_ONLY_RE.match(request.question):
        return AssistantChatResponse(
            answer=(
                "Clara Inspection Desk active. Ask about Northstar Technologies workforce metrics, "
                "compensation gaps, promotion outcomes, company policies, job descriptions, "
                "candidate evaluations, or decision records."
            ),
            citations=[],
            page_context=request.page_context,
        )

    if _is_off_topic_query(request.question):
        return AssistantChatResponse(
            answer=(
                "Out of inspection scope. I am Clara, Northstar Technologies' Hiring Integrity "
                "and Workforce Equity Inspector. Ask about workforce metrics, company policies, "
                "job descriptions, candidate evaluations, integrity findings, or decision records."
            ),
            citations=[],
            page_context=request.page_context,
        )

    _, context_payload = _build_routed_context_payload(
        session, request=request, settings=settings
    )
    scripted_answer = _scripted_workforce_answer(
        request.question, context_payload
    )
    if scripted_answer is not None:
        return AssistantChatResponse(
            answer=scripted_answer,
            citations=[],
            page_context=request.page_context,
        )

    user_prompt = (
        f"CURRENT SECTION: {request.page_context.replace('_', ' ')}\n"
        f"QUESTION FROM HR TEAM: {request.question}\n\n"
        "RETRIEVED NORTHSTAR TECHNOLOGIES EVIDENCE & ANALYTICS:\n"
        f"{json.dumps(context_payload, default=str)}"
    )
    ai_provider = ai_provider_resolver()

    try:
        llm_output = ai_provider.generate_structured(
            ASSISTANT_SYSTEM_PROMPT,
            user_prompt,
            AssistantLLMOutput,
            temperature=0.1,
        )
    except AIProviderError as exc:
        details = exc.details if isinstance(exc.details, dict) else {}
        if not details.get("structured_output_unsupported"):
            raise
        text_answer = ai_provider.generate_text(
            ASSISTANT_SYSTEM_PROMPT,
            user_prompt,
            temperature=0.1,
        )
        return AssistantChatResponse(
            answer=_to_plain_text(text_answer),
            citations=[],
            page_context=request.page_context,
        )

    return AssistantChatResponse(
        answer=_to_plain_text(llm_output.answer),
        citations=llm_output.citations,
        page_context=request.page_context,
    )
