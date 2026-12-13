"""Stage 3 Decision Transparency compilation, completeness checks, grounding, and sign-off."""

from collections.abc import Callable
from datetime import datetime, timezone
from typing import Any
import uuid

from sqlalchemy import or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import AIProviderError, NotFoundError, ValidationError
from app.models.audit_event import AuditEvent
from app.models.decision_record import DecisionRecord
from app.models.evaluation import Evaluation
from app.models.evaluation_comparison import EvaluationComparison
from app.models.finding import Finding
from app.models.interview import Interview
from app.models.role import Role
from app.schemas.decision_records import (
    CandidateExplanationResponse,
    DecisionCompiledSnapshot,
    DecisionCompetencyAssessment,
    DecisionRationaleDraft,
    DecisionRationaleLLMOutput,
    DecisionRecordCreateRequest,
    DecisionRecordDetailResponse,
    DecisionRecordDraftUpdateRequest,
    DecisionRecordListResponse,
    DecisionRecordSignOffRequest,
    DecisionRecordSummary,
    DecisionWorkflowState,
    MissingEvidenceItem,
)
from app.schemas.evaluation_integrity import InterviewEvidenceItem, RubricScoreEntry
from app.schemas.role_integrity import AuditEventResponse, FindingResponse, RubricCriterion
from app.services.ai.base import AIProvider
from app.services.decision_records.prompts import (
    DECISION_RATIONALE_SYSTEM_PROMPT,
    build_decision_rationale_user_prompt,
)
from app.services.role_integrity.span_verifier import (
    normalize_source_text,
    resolve_excerpt_span,
)

UNRESOLVED_FINDING_STATUSES = {"open", "needs_more_evidence"}


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _load_interview_with_context(session: Session, interview_id: uuid.UUID) -> Interview:
    interview = session.scalar(
        select(Interview)
        .options(
            selectinload(Interview.role),
            selectinload(Interview.candidate),
            selectinload(Interview.evaluations),
        )
        .where(Interview.id == interview_id)
    )
    if interview is None:
        raise NotFoundError("Interview not found.", details={"interview_id": str(interview_id)})
    return interview


def _resolve_evaluation(
    session: Session,
    interview: Interview,
    evaluation_id: uuid.UUID | None,
) -> Evaluation | None:
    if evaluation_id is not None:
        evaluation = session.scalar(select(Evaluation).where(Evaluation.id == evaluation_id))
        if evaluation is None:
            raise NotFoundError(
                "Evaluation not found.",
                details={"evaluation_id": str(evaluation_id)},
            )
        if evaluation.interview_id != interview.id:
            raise ValidationError(
                "Evaluation does not belong to the requested interview.",
                details={"evaluation_id": str(evaluation_id), "interview_id": str(interview.id)},
            )
        return evaluation

    if not interview.evaluations:
        return None
    return sorted(interview.evaluations, key=lambda e: e.created_at, reverse=True)[0]


def _resolve_comparison(
    session: Session,
    interview: Interview,
    comparison_id: uuid.UUID | None,
) -> EvaluationComparison | None:
    if comparison_id is not None:
        comparison = session.scalar(
            select(EvaluationComparison).where(EvaluationComparison.id == comparison_id)
        )
        if comparison is None:
            raise NotFoundError(
                "Evaluation comparison not found.",
                details={"comparison_id": str(comparison_id)},
            )
        if interview.id not in (
            comparison.primary_interview_id,
            comparison.secondary_interview_id,
        ):
            raise ValidationError(
                "Evaluation comparison does not involve the requested interview.",
                details={"comparison_id": str(comparison_id), "interview_id": str(interview.id)},
            )
        return comparison

    return session.scalar(
        select(EvaluationComparison)
        .where(
            or_(
                EvaluationComparison.primary_interview_id == interview.id,
                EvaluationComparison.secondary_interview_id == interview.id,
            )
        )
        .order_by(EvaluationComparison.created_at.desc())
    )


def _collect_linked_findings(
    session: Session,
    *,
    role_id: uuid.UUID,
    interview_id: uuid.UUID,
    evaluation_id: uuid.UUID | None,
    comparison_id: uuid.UUID | None,
) -> list[Finding]:
    filters = [
        (Finding.role_id == role_id) & (Finding.stage == "role_integrity"),
        Finding.interview_id == interview_id,
    ]
    if evaluation_id is not None:
        filters.append(Finding.evaluation_id == evaluation_id)
    if comparison_id is not None:
        filters.append(Finding.comparison_id == comparison_id)

    rows = session.scalars(
        select(Finding)
        .where(or_(*filters))
        .order_by(Finding.created_at.asc(), Finding.char_start.asc())
    ).all()

    seen: set[uuid.UUID] = set()
    unique: list[Finding] = []
    for row in rows:
        if row.id not in seen:
            seen.add(row.id)
            unique.append(row)
    return unique


def _assess_missing_evidence(
    *,
    role: Role,
    interview: Interview,
    evaluation: Evaluation | None,
) -> list[MissingEvidenceItem]:
    items: list[MissingEvidenceItem] = []

    if role.status != "approved":
        items.append(
            MissingEvidenceItem(
                code="role_not_approved",
                source="role",
                message=f"Role '{role.title}' (rubric v{role.rubric_version}) has not been human-approved in Stage 1.",
                blocking=True,
            )
        )

    if not interview.verified_transcript or not interview.verified_transcript.strip():
        items.append(
            MissingEvidenceItem(
                code="missing_verified_transcript",
                source="transcript",
                message="Verified reference transcript has not been loaded for this interview.",
                blocking=True,
            )
        )

    if not interview.extracted_evidence:
        items.append(
            MissingEvidenceItem(
                code="missing_transcript_analysis",
                source="evidence",
                message="Transcript-to-competency evidence extraction has not been run yet.",
                blocking=True,
            )
        )

    if evaluation is None or not evaluation.scores:
        items.append(
            MissingEvidenceItem(
                code="missing_evaluation",
                source="evaluation",
                message="No human-entered rubric scores or evaluator comments are recorded for this interview.",
                blocking=True,
            )
        )
    else:
        criteria = (role.rubric or {}).get("criteria") or []
        scored_keys = {
            str(s.get("competency_key", "")).strip()
            for s in evaluation.scores
            if isinstance(s, dict)
        }
        missing_keys = [
            str(c.get("competency_name") or c.get("competency_key"))
            for c in criteria
            if isinstance(c, dict) and str(c.get("competency_key", "")).strip() not in scored_keys
        ]
        if missing_keys:
            items.append(
                MissingEvidenceItem(
                    code="missing_rubric_scores",
                    source="rubric",
                    message=f"Missing human rubric scores for competencies: {', '.join(missing_keys)}.",
                    blocking=True,
                )
            )

    return items


def _build_compiled_snapshot(
    *,
    role: Role,
    interview: Interview,
    evaluation: Evaluation | None,
    comparison: EvaluationComparison | None,
) -> dict[str, Any]:
    rubric = role.rubric or {}
    criteria = [
        RubricCriterion.model_validate(c).model_dump()
        for c in (rubric.get("criteria") or [])
    ]
    extracted_evidence = [
        InterviewEvidenceItem.model_validate(e).model_dump()
        for e in (interview.extracted_evidence or [])
    ]
    eval_scores = (
        [RubricScoreEntry.model_validate(s).model_dump() for s in evaluation.scores]
        if evaluation is not None
        else []
    )

    snapshot = DecisionCompiledSnapshot(
        role_title=role.title,
        role_family=role.role_family,
        seniority=role.seniority,
        role_status=role.status,  # type: ignore[arg-type]
        role_revised_description=role.revised_description,
        rubric_version=role.rubric_version,
        rubric_summary=str(rubric.get("summary") or ""),
        rubric_criteria=[RubricCriterion.model_validate(c) for c in criteria],
        candidate_code=interview.candidate.candidate_code,
        candidate_name=interview.candidate.display_name,
        qualifications_summary=interview.candidate.qualifications_summary,
        interview_status=interview.status,  # type: ignore[arg-type]
        extracted_evidence=[
            InterviewEvidenceItem.model_validate(e) for e in extracted_evidence
        ],
        evaluation_id=evaluation.id if evaluation is not None else None,
        evaluator_name=evaluation.evaluator_name if evaluation is not None else None,
        evaluation_scores=[RubricScoreEntry.model_validate(s) for s in eval_scores],
        evaluation_comments=evaluation.comments if evaluation is not None else None,
        comparison_id=comparison.id if comparison is not None else None,
        comparison_summary=comparison.summary if comparison is not None else None,
    )
    return snapshot.model_dump(mode="json")


def _verify_rationale_grounding(
    *,
    llm_output: DecisionRationaleLLMOutput,
    verified_transcript: str | None,
    evaluation_comments: str | None,
) -> DecisionRationaleDraft:
    norm_transcript = normalize_source_text(verified_transcript) if verified_transcript else ""
    norm_comments = normalize_source_text(evaluation_comments) if evaluation_comments else ""

    verified_assessments: list[DecisionCompetencyAssessment] = []
    for idx, item in enumerate(llm_output.competency_assessments):
        if item.source_type == "missing":
            verified_assessments.append(
                DecisionCompetencyAssessment(
                    competency_key=item.competency_key.strip(),
                    competency_name=item.competency_name.strip(),
                    rubric_score=item.rubric_score,
                    evidence_summary=item.evidence_summary.strip(),
                    source_excerpt="NO_STORED_EVIDENCE",
                    source_type="missing",
                    char_start=None,
                    char_end=None,
                )
            )
            continue

        target_text = (
            norm_transcript if item.source_type == "interview_transcript" else norm_comments
        )
        resolved = resolve_excerpt_span(target_text, item.source_excerpt) if target_text else None
        if resolved is None:
            raise AIProviderError(
                "AI rationale draft contained a competency statement without a valid stored source excerpt.",
                details={
                    "context": "competency_assessments",
                    "index": idx,
                    "source_type": item.source_type,
                    "unmatched_excerpt": item.source_excerpt[:200],
                },
            )
        verbatim, start, end = resolved
        verified_assessments.append(
            DecisionCompetencyAssessment(
                competency_key=item.competency_key.strip(),
                competency_name=item.competency_name.strip(),
                rubric_score=item.rubric_score,
                evidence_summary=item.evidence_summary.strip(),
                source_excerpt=verbatim,
                source_type=item.source_type,
                char_start=start,
                char_end=end,
            )
        )

    return DecisionRationaleDraft(
        executive_summary=llm_output.executive_summary.strip(),
        competency_assessments=verified_assessments,
        evidence_gaps_note=llm_output.evidence_gaps_note.strip(),
    )


def _evaluate_live_record_state(
    session: Session,
    record: DecisionRecord,
) -> tuple[
    list[MissingEvidenceItem],
    list[FindingResponse],
    list[FindingResponse],
    bool,
    list[str],
]:
    interview = _load_interview_with_context(session, record.interview_id)
    evaluation = (
        session.scalar(select(Evaluation).where(Evaluation.id == record.evaluation_id))
        if record.evaluation_id is not None
        else None
    )
    missing = _assess_missing_evidence(
        role=interview.role,
        interview=interview,
        evaluation=evaluation,
    )
    findings = _collect_linked_findings(
        session,
        role_id=record.role_id,
        interview_id=record.interview_id,
        evaluation_id=record.evaluation_id,
        comparison_id=record.comparison_id,
    )
    unresolved = [
        FindingResponse.model_validate(f)
        for f in findings
        if f.review_status in UNRESOLVED_FINDING_STATUSES
    ]
    resolved = [
        FindingResponse.model_validate(f)
        for f in findings
        if f.review_status not in UNRESOLVED_FINDING_STATUSES
    ]

    blocking_reasons = [item.message for item in missing if item.blocking]
    if unresolved:
        blocking_reasons.append(
            f"{len(unresolved)} integrity finding(s) remain open or require more evidence before approval."
        )
    is_complete = len(missing) == 0 and len(unresolved) == 0
    return missing, unresolved, resolved, is_complete, blocking_reasons


def _derive_workflow_state(
    record: DecisionRecord,
    *,
    missing_count: int,
) -> DecisionWorkflowState:
    if record.status == "approved":
        return "decision_recorded"
    if missing_count > 0:
        return "awaiting_evidence"
    if record.status == "changes_requested" or record.reviewed_by is not None or bool(record.review_notes):
        return "under_human_review"
    return "ready_for_review"


def _load_record_audit_events(
    session: Session,
    record: DecisionRecord,
) -> list[AuditEventResponse]:
    linked_findings = _collect_linked_findings(
        session,
        role_id=record.role_id,
        interview_id=record.interview_id,
        evaluation_id=record.evaluation_id,
        comparison_id=record.comparison_id,
    )
    finding_ids = [str(f.id) for f in linked_findings]
    filters = [
        (AuditEvent.entity_type == "decision_record") & (AuditEvent.entity_id == str(record.id)),
    ]
    if finding_ids:
        filters.append(
            (AuditEvent.entity_type == "finding") & (AuditEvent.entity_id.in_(finding_ids))
        )
    events = session.scalars(
        select(AuditEvent)
        .where(
            AuditEvent.organization_id == record.organization_id,
            or_(*filters),
        )
        .order_by(AuditEvent.created_at.asc())
    ).all()
    return [AuditEventResponse.model_validate(event) for event in events]


def _serialize_summary(
    session: Session,
    record: DecisionRecord,
) -> tuple[
    DecisionRecordSummary,
    list[MissingEvidenceItem],
    list[FindingResponse],
    list[FindingResponse],
    list[str],
]:
    missing, unresolved, resolved, is_complete, blocking_reasons = _evaluate_live_record_state(
        session, record
    )
    snapshot = record.compiled_snapshot or {}
    unlocked = (
        record.status == "approved"
        and bool(record.candidate_explanation_approved)
        and is_complete
    )
    workflow_state = _derive_workflow_state(record, missing_count=len(missing))
    summary = DecisionRecordSummary(
        id=record.id,
        organization_id=record.organization_id,
        role_id=record.role_id,
        role_title=str(snapshot.get("role_title") or record.role.title),
        candidate_id=record.candidate_id,
        candidate_code=str(snapshot.get("candidate_code") or record.candidate.candidate_code),
        candidate_name=str(snapshot.get("candidate_name") or record.candidate.display_name),
        interview_id=record.interview_id,
        evaluation_id=record.evaluation_id,
        comparison_id=record.comparison_id,
        rubric_version=record.rubric_version,
        record_version=record.record_version,
        status=record.status,  # type: ignore[arg-type]
        workflow_state=workflow_state,
        final_decision=record.final_decision,
        is_complete=is_complete,
        missing_evidence_count=len(missing),
        unresolved_finding_count=len(unresolved),
        candidate_explanation_approved=bool(record.candidate_explanation_approved),
        candidate_explanation_unlocked=unlocked,
        reviewed_by=record.reviewed_by,
        reviewed_at=record.reviewed_at,
        created_at=record.created_at,
        updated_at=record.updated_at,
    )
    return summary, missing, unresolved, resolved, blocking_reasons


def _serialize_detail(session: Session, record: DecisionRecord) -> DecisionRecordDetailResponse:
    summary, missing, unresolved, resolved, blocking_reasons = _serialize_summary(
        session, record
    )
    return DecisionRecordDetailResponse(
        **summary.model_dump(),
        compiled_snapshot=DecisionCompiledSnapshot.model_validate(record.compiled_snapshot),
        missing_evidence=missing,
        blocking_reasons=blocking_reasons,
        unresolved_findings=unresolved,
        resolved_findings=resolved,
        rationale_draft=DecisionRationaleDraft.model_validate(record.rationale_draft),
        candidate_facing_summary=record.candidate_facing_summary,
        review_notes=record.review_notes,
        ai_provider=record.ai_provider,
        ai_model=record.ai_model,
        audit_events=_load_record_audit_events(session, record),
    )


def compile_decision_record(
    session: Session,
    *,
    payload: DecisionRecordCreateRequest,
    ai_provider: AIProvider | None = None,
    ai_provider_resolver: Callable[[], AIProvider] | None = None,
) -> DecisionRecordDetailResponse:
    """Compile persisted Stage 1/2 evidence into a DecisionRecord with Groq rationale draft."""
    interview = _load_interview_with_context(session, payload.interview_id)

    if payload.role_id is not None and payload.role_id != interview.role_id:
        role_exists = session.scalar(select(Role.id).where(Role.id == payload.role_id))
        if role_exists is None:
            raise NotFoundError("Role not found.", details={"role_id": str(payload.role_id)})
        raise ValidationError(
            "Requested role_id does not match the interview's role.",
            details={"role_id": str(payload.role_id), "interview_role_id": str(interview.role_id)},
        )

    evaluation = _resolve_evaluation(session, interview, payload.evaluation_id)
    comparison = _resolve_comparison(session, interview, payload.comparison_id)

    missing_evidence = _assess_missing_evidence(
        role=interview.role,
        interview=interview,
        evaluation=evaluation,
    )
    linked_findings = _collect_linked_findings(
        session,
        role_id=interview.role_id,
        interview_id=interview.id,
        evaluation_id=evaluation.id if evaluation else None,
        comparison_id=comparison.id if comparison else None,
    )
    unresolved_dicts = [
        FindingResponse.model_validate(f).model_dump(mode="json")
        for f in linked_findings
        if f.review_status in UNRESOLVED_FINDING_STATUSES
    ]
    resolved_dicts = [
        FindingResponse.model_validate(f).model_dump(mode="json")
        for f in linked_findings
        if f.review_status not in UNRESOLVED_FINDING_STATUSES
    ]

    compiled_snapshot = _build_compiled_snapshot(
        role=interview.role,
        interview=interview,
        evaluation=evaluation,
        comparison=comparison,
    )

    active_provider = ai_provider if ai_provider is not None else ai_provider_resolver()  # type: ignore[misc]
    user_prompt = build_decision_rationale_user_prompt(
        compiled_snapshot=compiled_snapshot,
        verified_transcript=interview.verified_transcript,
        missing_evidence=[m.model_dump(mode="json") for m in missing_evidence],
        unresolved_findings=unresolved_dicts,
        resolved_findings=resolved_dicts,
    )

    llm_output = active_provider.generate_structured(
        DECISION_RATIONALE_SYSTEM_PROMPT,
        user_prompt,
        DecisionRationaleLLMOutput,
        temperature=0.1,
    )
    try:
        verified_rationale = _verify_rationale_grounding(
            llm_output=llm_output,
            verified_transcript=interview.verified_transcript,
            evaluation_comments=evaluation.comments if evaluation else None,
        )
    except AIProviderError as first_err:
        details = first_err.details if isinstance(first_err.details, dict) else {}
        unmatched = details.get("unmatched_excerpt")
        if not unmatched:
            raise
        retry_prompt = (
            f"{user_prompt}\n\n"
            f"CORRECTION REQUIRED: Excerpt {unmatched!r} was not found verbatim in the referenced "
            "source text. Either copy an exact contiguous substring from VERIFIED TRANSCRIPT or "
            "EVALUATOR COMMENTS, or set source_type='missing' and source_excerpt='NO_STORED_EVIDENCE'."
        )
        llm_output = active_provider.generate_structured(
            DECISION_RATIONALE_SYSTEM_PROMPT,
            retry_prompt,
            DecisionRationaleLLMOutput,
            temperature=0.0,
        )
        verified_rationale = _verify_rationale_grounding(
            llm_output=llm_output,
            verified_transcript=interview.verified_transcript,
            evaluation_comments=evaluation.comments if evaluation else None,
        )

    record = DecisionRecord(
        organization_id=interview.organization_id,
        role_id=interview.role_id,
        candidate_id=interview.candidate_id,
        interview_id=interview.id,
        evaluation_id=evaluation.id if evaluation else None,
        comparison_id=comparison.id if comparison else None,
        rubric_version=interview.role.rubric_version,
        record_version=1,
        status="draft",
        compiled_snapshot=compiled_snapshot,
        missing_evidence=[m.model_dump(mode="json") for m in missing_evidence],
        rationale_draft=verified_rationale.model_dump(mode="json"),
        candidate_facing_summary=llm_output.candidate_facing_summary.strip(),
        candidate_explanation_approved=False,
        ai_provider=active_provider.provider_name,
        ai_model=active_provider.model_name,
    )
    session.add(record)
    session.flush()

    session.add(
        AuditEvent(
            organization_id=record.organization_id,
            actor=f"reviewer:{payload.generated_by}",
            entity_type="decision_record",
            entity_id=str(record.id),
            action="created",
            details={
                "interview_id": str(interview.id),
                "role_id": str(interview.role_id),
                "rubric_version": record.rubric_version,
                "missing_evidence_count": len(missing_evidence),
                "unresolved_finding_count": len(unresolved_dicts),
                "ai_provider": active_provider.provider_name,
                "ai_model": active_provider.model_name,
            },
        )
    )
    session.commit()

    persisted = session.scalar(
        select(DecisionRecord)
        .options(selectinload(DecisionRecord.role), selectinload(DecisionRecord.candidate))
        .where(DecisionRecord.id == record.id)
    )
    assert persisted is not None
    return _serialize_detail(session, persisted)


def list_decision_records(
    session: Session,
    *,
    role_id: uuid.UUID | None = None,
    interview_id: uuid.UUID | None = None,
    candidate_id: uuid.UUID | None = None,
    status: str | None = None,
) -> DecisionRecordListResponse:
    """List persisted decision records with live completeness metrics."""
    stmt = (
        select(DecisionRecord)
        .options(selectinload(DecisionRecord.role), selectinload(DecisionRecord.candidate))
        .order_by(DecisionRecord.created_at.desc())
    )
    if role_id is not None:
        stmt = stmt.where(DecisionRecord.role_id == role_id)
    if interview_id is not None:
        stmt = stmt.where(DecisionRecord.interview_id == interview_id)
    if candidate_id is not None:
        stmt = stmt.where(DecisionRecord.candidate_id == candidate_id)
    if status:
        stmt = stmt.where(DecisionRecord.status == status)

    records = session.scalars(stmt).all()
    summaries = [_serialize_summary(session, r)[0] for r in records]
    return DecisionRecordListResponse(items=summaries, total=len(summaries))


def get_decision_record_detail(
    session: Session,
    record_id: uuid.UUID,
) -> DecisionRecordDetailResponse:
    """Retrieve a DecisionRecord with live-evaluated completeness and audit events."""
    record = session.scalar(
        select(DecisionRecord)
        .options(selectinload(DecisionRecord.role), selectinload(DecisionRecord.candidate))
        .where(DecisionRecord.id == record_id)
    )
    if record is None:
        raise NotFoundError(
            "Decision record not found.",
            details={"record_id": str(record_id)},
        )
    return _serialize_detail(session, record)


def sign_off_decision_record(
    session: Session,
    *,
    record_id: uuid.UUID,
    payload: DecisionRecordSignOffRequest,
) -> DecisionRecordDetailResponse:
    """Apply human sign-off approval or request changes on a DecisionRecord."""
    record = session.scalar(
        select(DecisionRecord)
        .options(selectinload(DecisionRecord.role), selectinload(DecisionRecord.candidate))
        .where(DecisionRecord.id == record_id)
    )
    if record is None:
        raise NotFoundError(
            "Decision record not found.",
            details={"record_id": str(record_id)},
        )

    missing, unresolved, _resolved, is_complete, blocking_reasons = _evaluate_live_record_state(
        session, record
    )

    if payload.action == "approve" and not is_complete:
        raise ValidationError(
            "Decision record cannot be approved while evidence is missing or findings remain unresolved.",
            details={
                "blocking_reasons": blocking_reasons,
                "missing_evidence": [m.model_dump(mode="json") for m in missing],
                "unresolved_finding_ids": [str(f.id) for f in unresolved],
            },
        )

    updated_rationale = dict(record.rationale_draft or {})
    if payload.rationale_draft is not None:
        if payload.rationale_draft.executive_summary is not None:
            updated_rationale["executive_summary"] = payload.rationale_draft.executive_summary
        if payload.rationale_draft.evidence_gaps_note is not None:
            updated_rationale["evidence_gaps_note"] = payload.rationale_draft.evidence_gaps_note

    if payload.candidate_facing_summary is not None:
        record.candidate_facing_summary = payload.candidate_facing_summary

    record.rationale_draft = updated_rationale
    record.missing_evidence = [m.model_dump(mode="json") for m in missing]
    record.reviewed_by = payload.reviewer_name
    record.reviewed_at = _utc_now()
    record.review_notes = payload.review_notes
    record.record_version += 1

    if payload.action == "approve":
        record.status = "approved"
        record.candidate_explanation_approved = bool(payload.approve_candidate_explanation)
        audit_action = "approved"
    else:
        record.status = "changes_requested"
        record.candidate_explanation_approved = False
        audit_action = "changes_requested"

    session.add(
        AuditEvent(
            organization_id=record.organization_id,
            actor=f"reviewer:{payload.reviewer_name}",
            entity_type="decision_record",
            entity_id=str(record.id),
            action=audit_action,
            details={
                "record_version": record.record_version,
                "status": record.status,
                "candidate_explanation_approved": record.candidate_explanation_approved,
                "review_notes": payload.review_notes,
            },
        )
    )
    session.commit()

    refreshed = session.scalar(
        select(DecisionRecord)
        .options(selectinload(DecisionRecord.role), selectinload(DecisionRecord.candidate))
        .where(DecisionRecord.id == record.id)
    )
    assert refreshed is not None
    return _serialize_detail(session, refreshed)


def save_decision_review_draft(
    session: Session,
    *,
    record_id: uuid.UUID,
    payload: DecisionRecordDraftUpdateRequest,
) -> DecisionRecordDetailResponse:
    """Save in-progress human review edits and transition into under_human_review."""
    record = session.scalar(
        select(DecisionRecord)
        .options(selectinload(DecisionRecord.role), selectinload(DecisionRecord.candidate))
        .where(DecisionRecord.id == record_id)
    )
    if record is None:
        raise NotFoundError(f"Decision record {record_id} was not found.")

    updated_rationale = dict(record.rationale_draft or {})
    if payload.rationale_draft is not None:
        if payload.rationale_draft.executive_summary is not None:
            updated_rationale["executive_summary"] = payload.rationale_draft.executive_summary
        if payload.rationale_draft.evidence_gaps_note is not None:
            updated_rationale["evidence_gaps_note"] = payload.rationale_draft.evidence_gaps_note
        record.rationale_draft = updated_rationale

    if payload.candidate_facing_summary is not None:
        record.candidate_facing_summary = payload.candidate_facing_summary.strip()

    if payload.review_notes is not None:
        record.review_notes = payload.review_notes.strip() or None

    if payload.final_decision is not None:
        record.final_decision = payload.final_decision.strip() or None

    record.reviewed_by = payload.reviewer_name.strip()
    record.reviewed_at = _utc_now()
    if record.status == "approved":
        record.status = "changes_requested"
        record.candidate_explanation_approved = False
    record.record_version += 1

    session.add(
        AuditEvent(
            organization_id=record.organization_id,
            actor=f"reviewer:{record.reviewed_by}",
            entity_type="decision_record",
            entity_id=str(record.id),
            action="review_draft_saved",
            details={
                "record_version": record.record_version,
                "final_decision": record.final_decision,
                "review_notes": record.review_notes,
            },
        )
    )
    session.commit()

    refreshed = session.scalar(
        select(DecisionRecord)
        .options(selectinload(DecisionRecord.role), selectinload(DecisionRecord.candidate))
        .where(DecisionRecord.id == record.id)
    )
    assert refreshed is not None
    return _serialize_detail(session, refreshed)


def get_gated_candidate_explanation(
    session: Session,
    record_id: uuid.UUID,
) -> CandidateExplanationResponse:
    """Return candidate-facing explanation only when human sign-off & approval unlocked it."""
    record = session.scalar(
        select(DecisionRecord)
        .options(selectinload(DecisionRecord.role), selectinload(DecisionRecord.candidate))
        .where(DecisionRecord.id == record_id)
    )
    if record is None:
        raise NotFoundError(f"Decision record {record_id} was not found.")

    summary, _, _, _, blocking_reasons = _serialize_summary(session, record)
    if summary.candidate_explanation_unlocked:
        return CandidateExplanationResponse(
            record_id=record.id,
            workflow_state=summary.workflow_state,
            unlocked=True,
            approved_by=record.reviewed_by,
            approved_at=record.reviewed_at,
            summary=record.candidate_facing_summary,
            lock_reason=None,
        )

    lock_reason = (
        blocking_reasons[0]
        if blocking_reasons
        else "Candidate-facing explanation remains locked until a human reviewer approves the decision record and enables candidate explanation release."
    )
    return CandidateExplanationResponse(
        record_id=record.id,
        workflow_state=summary.workflow_state,
        unlocked=False,
        approved_by=None,
        approved_at=None,
        summary=None,
        lock_reason=lock_reason,
    )
