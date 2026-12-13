"""Stage 2 Evaluation Integrity orchestration, transcript parsing, and span verification."""

from collections.abc import Callable
from datetime import datetime, timezone
from pathlib import Path
import re
from typing import Any
import uuid

from fastapi import UploadFile

from sqlalchemy import delete, select
from sqlalchemy.orm import Session, selectinload

from app.core.config import Settings
from app.core.exceptions import AIProviderError, ClaraError, NotFoundError, ValidationError
from app.models.audit_event import AuditEvent
from app.models.candidate import Candidate
from app.models.evaluation import Evaluation
from app.models.evaluation_comparison import EvaluationComparison
from app.models.finding import Finding
from app.models.interview import Interview
from app.models.role import Role
from app.schemas.evaluation_integrity import (
    CandidateSummary,
    CompareEvaluationsRequest,
    EvaluationComparisonLLMOutput,
    EvaluationComparisonResponse,
    EvaluationResponse,
    HeroDemoResponse,
    InterviewAnalysisLLMOutput,
    InterviewCreateRequest,
    InterviewDetailResponse,
    InterviewEvidenceItem,
    InterviewListResponse,
    InterviewMetadataUpdateRequest,
    InterviewQuestion,
    RubricScoreEntry,
    TranscriptTurn,
    TranscriptUpdateRequest,
)
from app.schemas.role_integrity import FindingResponse, PairedEvidenceReference
from app.services.ai.base import AIProvider
from app.services.evaluation_integrity.hero_seed import seed_hero_demo
from app.services.evaluation_integrity.prompts import (
    EVALUATION_COMPARISON_SYSTEM_PROMPT,
    INTERVIEW_ANALYSIS_SYSTEM_PROMPT,
    build_evaluation_comparison_user_prompt,
    build_interview_analysis_user_prompt,
)
from app.services.role_integrity.span_verifier import (
    normalize_source_text,
    resolve_excerpt_span,
)

_QUESTION_LINE_RE = re.compile(r"^Q(\d+)(?:\s*\[([^\]]+)\])?\s*:\s*(.*)$", re.IGNORECASE)
_ANSWER_LINE_RE = re.compile(r"^A(\d+)\s*:\s*(.*)$", re.IGNORECASE)


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def parse_transcript_turns(
    transcript: str,
    question_set: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Parse normalized transcript text into structured TranscriptTurn dicts with offsets."""
    q_map = {
        int(q["question_index"]): q.get("competency_key")
        for q in question_set
        if isinstance(q, dict) and "question_index" in q
    }

    turns: list[dict[str, Any]] = []
    offset = 0
    current_q: int | None = None
    lines = transcript.split("\n")

    for line in lines:
        line_len = len(line)
        stripped = line.strip()
        if stripped:
            leading_ws = len(line) - len(line.lstrip())
            char_start = offset + leading_ws
            char_end = char_start + len(stripped)

            q_match = _QUESTION_LINE_RE.match(stripped)
            a_match = _ANSWER_LINE_RE.match(stripped)
            if q_match:
                q_idx = int(q_match.group(1))
                current_q = q_idx
                comp_key = (q_match.group(2) or "").strip() or q_map.get(q_idx)
                turns.append(
                    {
                        "speaker": "Interviewer",
                        "question_index": q_idx,
                        "competency_key": comp_key,
                        "text": stripped,
                        "char_start": char_start,
                        "char_end": char_end,
                    }
                )
            elif a_match:
                q_idx = int(a_match.group(1))
                current_q = q_idx
                turns.append(
                    {
                        "speaker": "Candidate",
                        "question_index": q_idx,
                        "competency_key": q_map.get(q_idx),
                        "text": stripped,
                        "char_start": char_start,
                        "char_end": char_end,
                    }
                )
            else:
                turns.append(
                    {
                        "speaker": "Transcript",
                        "question_index": current_q,
                        "competency_key": q_map.get(current_q) if current_q else None,
                        "text": stripped,
                        "char_start": char_start,
                        "char_end": char_end,
                    }
                )
        offset += line_len + 1

    return turns


def _serialize_interview(interview: Interview) -> InterviewDetailResponse:
    evaluations = [
        EvaluationResponse(
            id=ev.id,
            role_id=ev.role_id,
            interview_id=ev.interview_id,
            evaluator_name=ev.evaluator_name,
            rubric_version=ev.rubric_version,
            scores=[RubricScoreEntry.model_validate(s) for s in ev.scores],
            comments=ev.comments,
            submitted_at=ev.submitted_at,
            created_at=ev.created_at,
        )
        for ev in interview.evaluations
    ]
    findings = [FindingResponse.model_validate(f) for f in interview.findings]
    return InterviewDetailResponse(
        id=interview.id,
        organization_id=interview.organization_id,
        role_id=interview.role_id,
        role_title=interview.role.title,
        rubric_version=interview.rubric_version,
        status=interview.status,  # type: ignore[arg-type]
        audio_url=interview.audio_url,
        audio_filename=(
            Path(interview.audio_storage_path).name
            if getattr(interview, "audio_storage_path", None)
            else (
                Path(interview.audio_url).name
                if interview.audio_url and not interview.audio_url.endswith("/audio-file")
                else None
            )
        ),
        resume_filename=interview.resume_filename,
        resume_text=interview.resume_text,
        feedback_report_filename=getattr(interview, "feedback_report_filename", None),
        interviewer_name=interview.interviewer_name,
        interviewer_designation=interview.interviewer_designation,
        department=interview.department,
        interview_round=interview.interview_round,
        scheduled_at=interview.scheduled_at,
        remarks=interview.remarks,
        processing_stage=interview.processing_stage,
        processing_error=interview.processing_error,
        is_archived=interview.is_archived,
        transcription_mode=interview.transcription_mode,
        candidate=CandidateSummary.model_validate(interview.candidate),
        question_set=[InterviewQuestion.model_validate(q) for q in interview.question_set],
        reference_transcript=interview.reference_transcript,
        verified_transcript=interview.verified_transcript,
        transcript_turns=[TranscriptTurn.model_validate(t) for t in interview.transcript_turns],
        extracted_evidence=[
            InterviewEvidenceItem.model_validate(e) for e in interview.extracted_evidence
        ],
        evaluations=evaluations,
        findings=findings,
        ai_provider=interview.ai_provider,
        ai_model=interview.ai_model,
        transcribed_at=interview.transcribed_at,
        analyzed_at=interview.analyzed_at,
        created_at=interview.created_at,
        updated_at=interview.updated_at,
    )


def _serialize_comparison(comparison: EvaluationComparison) -> EvaluationComparisonResponse:
    return EvaluationComparisonResponse(
        id=comparison.id,
        organization_id=comparison.organization_id,
        role_id=comparison.role_id,
        primary_interview_id=comparison.primary_interview_id,
        secondary_interview_id=comparison.secondary_interview_id,
        primary_evaluation_id=comparison.primary_evaluation_id,
        secondary_evaluation_id=comparison.secondary_evaluation_id,
        primary_candidate_name=comparison.primary_interview.candidate.display_name,
        secondary_candidate_name=comparison.secondary_interview.candidate.display_name,
        rubric_version=comparison.rubric_version,
        summary=comparison.summary,
        aligned_competencies=list(comparison.aligned_competencies or []),
        discrepancy_count=comparison.discrepancy_count,
        ai_provider=comparison.ai_provider,
        ai_model=comparison.ai_model,
        findings=[FindingResponse.model_validate(f) for f in comparison.findings],
        created_at=comparison.created_at,
    )


def _load_interview(session: Session, interview_id: uuid.UUID) -> Interview:
    interview = session.scalar(
        select(Interview)
        .options(
            selectinload(Interview.role),
            selectinload(Interview.candidate),
            selectinload(Interview.evaluations),
            selectinload(Interview.findings),
        )
        .where(Interview.id == interview_id)
    )
    if interview is None:
        raise NotFoundError("Interview not found.", details={"interview_id": str(interview_id)})
    return interview


def _load_comparisons(
    session: Session,
    *,
    role_id: uuid.UUID | None = None,
    interview_ids: set[uuid.UUID] | None = None,
) -> list[EvaluationComparisonResponse]:
    stmt = (
        select(EvaluationComparison)
        .options(
            selectinload(EvaluationComparison.primary_interview).selectinload(Interview.candidate),
            selectinload(EvaluationComparison.secondary_interview).selectinload(
                Interview.candidate
            ),
            selectinload(EvaluationComparison.findings),
        )
        .order_by(EvaluationComparison.created_at.desc())
    )
    if role_id is not None:
        stmt = stmt.where(EvaluationComparison.role_id == role_id)
    comparisons = session.scalars(stmt).all()
    if interview_ids is not None:
        comparisons = [
            c
            for c in comparisons
            if c.primary_interview_id in interview_ids or c.secondary_interview_id in interview_ids
        ]
    return [_serialize_comparison(c) for c in comparisons]


def list_interviews(
    session: Session,
    *,
    role_id: uuid.UUID | None = None,
    candidate_id: uuid.UUID | None = None,
    include_archived: bool = False,
) -> InterviewListResponse:
    """List persisted candidate interviews and paired comparisons."""
    stmt = (
        select(Interview)
        .options(
            selectinload(Interview.role),
            selectinload(Interview.candidate),
            selectinload(Interview.evaluations),
            selectinload(Interview.findings),
        )
        .order_by(Interview.created_at.asc())
    )
    if not include_archived:
        stmt = stmt.where(Interview.is_archived.is_(False))
    if role_id is not None:
        stmt = stmt.where(Interview.role_id == role_id)
    if candidate_id is not None:
        stmt = stmt.where(Interview.candidate_id == candidate_id)

    interviews = session.scalars(stmt).all()
    serialized = [_serialize_interview(item) for item in interviews]
    interview_ids = {item.id for item in interviews} if candidate_id is not None else None
    comparisons = _load_comparisons(session, role_id=role_id, interview_ids=interview_ids)
    return InterviewListResponse(
        items=serialized,
        total=len(serialized),
        comparisons=comparisons,
    )


def load_or_create_hero_demo(
    session: Session,
    *,
    role_id: uuid.UUID | None = None,
) -> HeroDemoResponse:
    """Idempotently load or seed the Daniel vs. Maya hero scenario."""
    summary = seed_hero_demo(session, role_id=role_id)
    session.commit()

    role: Role = summary["role"]
    interviews = [_serialize_interview(_load_interview(session, iid)) for iid in summary["interview_ids"]]
    comparisons = _load_comparisons(session, role_id=role.id)
    return HeroDemoResponse(
        role_id=role.id,
        role_title=role.title,
        rubric_version=role.rubric_version,
        created=bool(summary["created"]),
        interviews=interviews,
        comparisons=comparisons,
    )


def create_interview(
    session: Session,
    *,
    payload: InterviewCreateRequest,
    settings: Settings,
) -> InterviewDetailResponse:
    """Create a candidate, interview record, and optional evaluation for a role."""
    role = session.scalar(select(Role).where(Role.id == payload.role_id))
    if role is None:
        raise NotFoundError("Role not found.", details={"role_id": str(payload.role_id)})

    candidate_code = payload.candidate.candidate_code or f"CAND-{str(uuid.uuid4())[:8].upper()}"
    candidate = Candidate(
        organization_id=role.organization_id,
        role_id=role.id,
        candidate_code=candidate_code,
        display_name=payload.candidate.display_name,
        qualifications_summary=payload.candidate.qualifications_summary,
        is_demo=True,
    )
    session.add(candidate)
    session.flush()

    if payload.question_set is not None:
        question_set = [q.model_dump() for q in payload.question_set]
    else:
        criteria = (role.rubric or {}).get("criteria") or []
        question_set = [
            {
                "question_index": idx + 1,
                "competency_key": c.get("competency_key", f"comp_{idx + 1}"),
                "competency_name": c.get("competency_name", f"Competency {idx + 1}"),
                "prompt": c.get("question_prompt", "Describe relevant technical experience."),
            }
            for idx, c in enumerate(criteria)
        ]

    ref_transcript = (
        normalize_source_text(payload.reference_transcript)
        if payload.reference_transcript
        else ""
    )
    verified = (
        normalize_source_text(payload.verified_transcript)
        if payload.verified_transcript
        else None
    )
    turns = parse_transcript_turns(verified, question_set) if verified else []
    status_val = "transcribed" if verified else "scheduled"
    stage_val = "transcript_review" if verified else "scheduled"

    interview = Interview(
        organization_id=role.organization_id,
        role_id=role.id,
        candidate_id=candidate.id,
        rubric_version=role.rubric_version,
        status=status_val,
        audio_url=payload.audio_url,
        interviewer_name=payload.interviewer_name,
        interviewer_designation=payload.interviewer_designation,
        department=payload.department or role.role_family,
        interview_round=payload.interview_round,
        scheduled_at=payload.scheduled_at,
        remarks=payload.remarks,
        processing_stage=stage_val,
        transcription_mode=settings.transcription_mode,
        question_set=question_set,
        reference_transcript=ref_transcript,
        verified_transcript=verified,
        transcript_turns=turns,
        extracted_evidence=[],
        transcribed_at=_utc_now() if verified else None,
    )
    session.add(interview)
    session.flush()

    if payload.evaluation is not None:
        session.add(
            Evaluation(
                organization_id=role.organization_id,
                role_id=role.id,
                interview_id=interview.id,
                evaluator_name=payload.evaluation.evaluator_name,
                rubric_version=role.rubric_version,
                scores=[s.model_dump() for s in payload.evaluation.scores],
                comments=normalize_source_text(payload.evaluation.comments),
                submitted_at=_utc_now(),
            )
        )

    session.add(
        AuditEvent(
            organization_id=role.organization_id,
            actor="system:interview",
            entity_type="interview",
            entity_id=str(interview.id),
            action="created",
            details={"role_id": str(role.id), "candidate_code": candidate.candidate_code},
        )
    )
    session.commit()
    session.expire(interview, ["findings"])
    return _serialize_interview(_load_interview(session, interview.id))


def transcribe_interview(
    session: Session,
    *,
    interview_id: uuid.UUID,
    use_reference_fallback: bool = True,
) -> InterviewDetailResponse:
    """Load verified reference transcript fallback (no live STT dependency)."""
    interview = _load_interview(session, interview_id)
    if not interview.verified_transcript or use_reference_fallback:
        interview.verified_transcript = normalize_source_text(interview.reference_transcript)

    interview.transcript_turns = parse_transcript_turns(
        interview.verified_transcript, interview.question_set
    )
    if interview.status == "scheduled":
        interview.status = "transcribed"
    interview.transcribed_at = _utc_now()

    session.add(
        AuditEvent(
            organization_id=interview.organization_id,
            actor="system:transcription",
            entity_type="interview",
            entity_id=str(interview.id),
            action="transcribed",
            details={"transcription_mode": interview.transcription_mode},
        )
    )
    session.commit()
    session.expire(interview, ["findings"])
    return _serialize_interview(_load_interview(session, interview.id))


def update_verified_transcript(
    session: Session,
    *,
    interview_id: uuid.UUID,
    payload: TranscriptUpdateRequest,
) -> InterviewDetailResponse:
    """Save human edits to verified_transcript and reset status to 'transcribed'."""
    interview = _load_interview(session, interview_id)
    cleaned = normalize_source_text(payload.verified_transcript)
    if len(cleaned) < 20:
        raise ValidationError("Verified transcript must be at least 20 characters.")

    interview.verified_transcript = cleaned
    interview.transcript_turns = parse_transcript_turns(cleaned, interview.question_set)
    interview.status = "transcribed"
    interview.transcribed_at = _utc_now()

    session.add(
        AuditEvent(
            organization_id=interview.organization_id,
            actor=f"reviewer:{payload.edited_by}",
            entity_type="interview",
            entity_id=str(interview.id),
            action="transcript_updated",
            details={"transcript_length": len(cleaned)},
        )
    )
    session.commit()
    session.expire(interview, ["findings"])
    return _serialize_interview(_load_interview(session, interview.id))


def _verify_analysis_spans(
    transcript: str,
    llm_output: InterviewAnalysisLLMOutput,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    verified_evidence: list[dict[str, Any]] = []
    for idx, item in enumerate(llm_output.extracted_evidence):
        resolved = resolve_excerpt_span(transcript, item.excerpt)
        if resolved is None:
            raise AIProviderError(
                "AI output contained an interview evidence item without a valid verbatim transcript span.",
                details={
                    "context": "extracted_evidence",
                    "index": idx,
                    "unmatched_excerpt": item.excerpt[:200],
                },
            )
        verbatim, start, end = resolved
        verified_evidence.append(
            {
                "question_index": item.question_index,
                "competency_key": item.competency_key.strip(),
                "competency_name": item.competency_name.strip(),
                "summary": item.summary.strip(),
                "strength_or_gap": item.strength_or_gap,
                "excerpt": verbatim,
                "char_start": start,
                "char_end": end,
            }
        )

    verified_findings: list[dict[str, Any]] = []
    for idx, f in enumerate(llm_output.findings):
        resolved = resolve_excerpt_span(transcript, f.excerpt)
        if resolved is None:
            raise AIProviderError(
                "AI output contained an interview finding without a valid verbatim transcript span.",
                details={
                    "context": "interview_finding",
                    "index": idx,
                    "unmatched_excerpt": f.excerpt[:200],
                },
            )
        verbatim, start, end = resolved
        verified_findings.append(
            {
                "category": f.category,
                "severity": f.severity,
                "excerpt": verbatim,
                "char_start": start,
                "char_end": end,
                "rationale": f.rationale.strip(),
                "suggested_revision": f.suggested_revision.strip() or None,
            }
        )

    return verified_evidence, verified_findings


def analyze_interview(
    session: Session,
    *,
    interview_id: uuid.UUID,
    ai_provider: AIProvider | None = None,
    ai_provider_resolver: Callable[[], AIProvider] | None = None,
) -> InterviewDetailResponse:
    """Extract rubric-mapped competency evidence from verified_transcript via Groq."""
    interview = _load_interview(session, interview_id)
    if not interview.verified_transcript or not interview.verified_transcript.strip():
        raise ValidationError(
            "Verified transcript must be loaded before running interview analysis.",
            details={"interview_id": str(interview.id)},
        )

    active_provider = ai_provider if ai_provider is not None else ai_provider_resolver()  # type: ignore[misc]
    transcript = normalize_source_text(interview.verified_transcript)
    user_prompt = build_interview_analysis_user_prompt(
        role_title=interview.role.title,
        rubric_version=interview.rubric_version,
        rubric=interview.role.rubric,
        verified_transcript=transcript,
    )

    llm_output = active_provider.generate_structured(
        INTERVIEW_ANALYSIS_SYSTEM_PROMPT,
        user_prompt,
        InterviewAnalysisLLMOutput,
        temperature=0.1,
    )
    try:
        verified_evidence, verified_findings = _verify_analysis_spans(transcript, llm_output)
    except AIProviderError as first_err:
        details = first_err.details if isinstance(first_err.details, dict) else {}
        unmatched = details.get("unmatched_excerpt")
        if not unmatched:
            raise
        retry_prompt = (
            f"{user_prompt}\n\n"
            f"CORRECTION REQUIRED: Excerpt {unmatched!r} does not appear verbatim in the verified transcript. "
            "Regenerate JSON using ONLY exact contiguous substrings copied character-for-character from "
            "---BEGIN VERIFIED TRANSCRIPT--- ... ---END VERIFIED TRANSCRIPT---."
        )
        llm_output = active_provider.generate_structured(
            INTERVIEW_ANALYSIS_SYSTEM_PROMPT,
            retry_prompt,
            InterviewAnalysisLLMOutput,
            temperature=0.0,
        )
        verified_evidence, verified_findings = _verify_analysis_spans(transcript, llm_output)

    session.execute(
        delete(Finding).where(
            Finding.interview_id == interview.id,
            Finding.stage == "evaluation_integrity",
            Finding.source_type == "interview_transcript",
        )
    )
    session.flush()

    for f in verified_findings:
        session.add(
            Finding(
                organization_id=interview.organization_id,
                role_id=interview.role_id,
                interview_id=interview.id,
                stage="evaluation_integrity",
                category=f["category"],
                severity=f["severity"],
                source_type="interview_transcript",
                source_record_id=str(interview.id),
                excerpt=f["excerpt"],
                char_start=f["char_start"],
                char_end=f["char_end"],
                rationale=f["rationale"],
                suggested_revision=f["suggested_revision"],
                review_status="open",
            )
        )

    interview.extracted_evidence = verified_evidence
    interview.status = "analyzed"
    interview.processing_stage = "analysis_complete"
    interview.processing_error = None
    interview.ai_provider = active_provider.provider_name
    interview.ai_model = active_provider.model_name
    interview.analyzed_at = _utc_now()

    session.add(
        AuditEvent(
            organization_id=interview.organization_id,
            actor="system:ai",
            entity_type="interview",
            entity_id=str(interview.id),
            action="analyzed",
            details={
                "evidence_count": len(verified_evidence),
                "finding_count": len(verified_findings),
                "ai_provider": active_provider.provider_name,
                "ai_model": active_provider.model_name,
            },
        )
    )
    session.commit()
    session.expire(interview, ["findings"])
    return _serialize_interview(_load_interview(session, interview.id))


def _require_paired_span(
    source_text: str,
    excerpt: str,
    *,
    label: str,
    candidate_id: uuid.UUID,
    candidate_name: str,
    interview_id: uuid.UUID,
    evaluation_id: uuid.UUID | None,
    source_type: str,
    source_record_id: str,
    competency_key: str,
) -> dict[str, Any]:
    resolved = resolve_excerpt_span(source_text, excerpt)
    if resolved is None:
        raise AIProviderError(
            f"AI comparison finding contained an ungrounded {source_type} excerpt ({label}).",
            details={
                "context": source_type,
                "label": label,
                "unmatched_excerpt": excerpt[:200],
            },
        )
    verbatim, start, end = resolved
    return {
        "label": label,
        "candidate_id": str(candidate_id),
        "candidate_name": candidate_name,
        "interview_id": str(interview_id),
        "evaluation_id": str(evaluation_id) if evaluation_id else None,
        "source_type": source_type,
        "source_record_id": source_record_id,
        "competency_key": competency_key,
        "excerpt": verbatim,
        "char_start": start,
        "char_end": end,
    }


def _verify_comparison_spans(
    *,
    primary_interview: Interview,
    secondary_interview: Interview,
    primary_eval: Evaluation,
    secondary_eval: Evaluation,
    primary_transcript: str,
    secondary_transcript: str,
    llm_output: EvaluationComparisonLLMOutput,
) -> list[dict[str, Any]]:
    primary_name = primary_interview.candidate.display_name
    secondary_name = secondary_interview.candidate.display_name
    primary_comments = normalize_source_text(primary_eval.comments)
    secondary_comments = normalize_source_text(secondary_eval.comments)

    verified_findings: list[dict[str, Any]] = []
    for item in llm_output.findings:
        comp_key = item.competency_key.strip()
        ref_primary_comment = _require_paired_span(
            primary_comments,
            item.primary_comment_excerpt,
            label=f"{primary_name} evaluator comment",
            candidate_id=primary_interview.candidate_id,
            candidate_name=primary_name,
            interview_id=primary_interview.id,
            evaluation_id=primary_eval.id,
            source_type="evaluator_comment",
            source_record_id=str(primary_eval.id),
            competency_key=comp_key,
        )
        ref_secondary_comment = _require_paired_span(
            secondary_comments,
            item.secondary_comment_excerpt,
            label=f"{secondary_name} evaluator comment",
            candidate_id=secondary_interview.candidate_id,
            candidate_name=secondary_name,
            interview_id=secondary_interview.id,
            evaluation_id=secondary_eval.id,
            source_type="evaluator_comment",
            source_record_id=str(secondary_eval.id),
            competency_key=comp_key,
        )
        ref_primary_transcript = _require_paired_span(
            primary_transcript,
            item.primary_transcript_excerpt,
            label=f"{primary_name} transcript evidence",
            candidate_id=primary_interview.candidate_id,
            candidate_name=primary_name,
            interview_id=primary_interview.id,
            evaluation_id=None,
            source_type="interview_transcript",
            source_record_id=str(primary_interview.id),
            competency_key=comp_key,
        )
        ref_secondary_transcript = _require_paired_span(
            secondary_transcript,
            item.secondary_transcript_excerpt,
            label=f"{secondary_name} transcript evidence",
            candidate_id=secondary_interview.candidate_id,
            candidate_name=secondary_name,
            interview_id=secondary_interview.id,
            evaluation_id=None,
            source_type="interview_transcript",
            source_record_id=str(secondary_interview.id),
            competency_key=comp_key,
        )

        verified_findings.append(
            {
                "category": item.category,
                "severity": item.severity,
                "excerpt": ref_primary_comment["excerpt"],
                "char_start": ref_primary_comment["char_start"],
                "char_end": ref_primary_comment["char_end"],
                "paired_evidence": [
                    ref_primary_comment,
                    ref_secondary_comment,
                    ref_primary_transcript,
                    ref_secondary_transcript,
                ],
                "rationale": item.rationale.strip(),
                "suggested_revision": item.suggested_revision.strip() or None,
            }
        )

    return verified_findings


def _resolve_evaluation(
    interview: Interview,
    evaluation_id: uuid.UUID | None,
) -> Evaluation:
    if evaluation_id is not None:
        matched = next((e for e in interview.evaluations if e.id == evaluation_id), None)
        if matched is None:
            raise NotFoundError(
                "Evaluation not found for interview.",
                details={"interview_id": str(interview.id), "evaluation_id": str(evaluation_id)},
            )
        return matched

    if not interview.evaluations:
        raise ValidationError(
            "Both interviews must have evaluator feedback before comparing.",
            details={"interview_id": str(interview.id)},
        )
    return interview.evaluations[0]


def compare_evaluations(
    session: Session,
    *,
    payload: CompareEvaluationsRequest,
    ai_provider: AIProvider | None = None,
    ai_provider_resolver: Callable[[], AIProvider] | None = None,
) -> EvaluationComparisonResponse:
    """Compare two candidates' evaluator feedback against shared rubric and transcript evidence."""
    if payload.primary_interview_id == payload.secondary_interview_id:
        raise ValidationError("Select two distinct candidate interviews to compare.")

    primary_interview = _load_interview(session, payload.primary_interview_id)
    secondary_interview = _load_interview(session, payload.secondary_interview_id)

    if primary_interview.role_id != secondary_interview.role_id:
        raise ValidationError("Compared interviews must belong to the same role.")
    if payload.role_id is not None and primary_interview.role_id != payload.role_id:
        raise ValidationError("Interviews do not match the requested role_id.")

    if not primary_interview.verified_transcript or not secondary_interview.verified_transcript:
        raise ValidationError(
            "Both interviews must have verified transcripts loaded before comparing evaluations."
        )

    primary_eval = _resolve_evaluation(primary_interview, payload.primary_evaluation_id)
    secondary_eval = _resolve_evaluation(secondary_interview, payload.secondary_evaluation_id)
    active_provider = ai_provider if ai_provider is not None else ai_provider_resolver()  # type: ignore[misc]

    primary_transcript = normalize_source_text(primary_interview.verified_transcript)
    secondary_transcript = normalize_source_text(secondary_interview.verified_transcript)

    user_prompt = build_evaluation_comparison_user_prompt(
        role_title=primary_interview.role.title,
        rubric_version=primary_interview.rubric_version,
        rubric=primary_interview.role.rubric,
        primary_label=primary_interview.candidate.display_name,
        primary_scores=primary_eval.scores,
        primary_comments=normalize_source_text(primary_eval.comments),
        primary_transcript=primary_transcript,
        secondary_label=secondary_interview.candidate.display_name,
        secondary_scores=secondary_eval.scores,
        secondary_comments=normalize_source_text(secondary_eval.comments),
        secondary_transcript=secondary_transcript,
    )

    llm_output = active_provider.generate_structured(
        EVALUATION_COMPARISON_SYSTEM_PROMPT,
        user_prompt,
        EvaluationComparisonLLMOutput,
        temperature=0.1,
    )
    try:
        verified_findings = _verify_comparison_spans(
            primary_interview=primary_interview,
            secondary_interview=secondary_interview,
            primary_eval=primary_eval,
            secondary_eval=secondary_eval,
            primary_transcript=primary_transcript,
            secondary_transcript=secondary_transcript,
            llm_output=llm_output,
        )
    except AIProviderError as first_err:
        details = first_err.details if isinstance(first_err.details, dict) else {}
        unmatched = details.get("unmatched_excerpt")
        if not unmatched:
            raise
        retry_prompt = (
            f"{user_prompt}\n\n"
            f"CORRECTION REQUIRED: Excerpt {unmatched!r} did not appear verbatim in its source text. "
            "Regenerate JSON using ONLY exact contiguous substrings copied character-for-character from "
            "the respective primary/secondary evaluator comment and verified transcript blocks."
        )
        llm_output = active_provider.generate_structured(
            EVALUATION_COMPARISON_SYSTEM_PROMPT,
            retry_prompt,
            EvaluationComparisonLLMOutput,
            temperature=0.0,
        )
        verified_findings = _verify_comparison_spans(
            primary_interview=primary_interview,
            secondary_interview=secondary_interview,
            primary_eval=primary_eval,
            secondary_eval=secondary_eval,
            primary_transcript=primary_transcript,
            secondary_transcript=secondary_transcript,
            llm_output=llm_output,
        )

    comparison = EvaluationComparison(
        organization_id=primary_interview.organization_id,
        role_id=primary_interview.role_id,
        primary_interview_id=primary_interview.id,
        secondary_interview_id=secondary_interview.id,
        primary_evaluation_id=primary_eval.id,
        secondary_evaluation_id=secondary_eval.id,
        rubric_version=primary_interview.rubric_version,
        summary=llm_output.summary.strip(),
        aligned_competencies=[c.strip() for c in llm_output.aligned_competencies if c.strip()],
        discrepancy_count=len(verified_findings),
        ai_provider=active_provider.provider_name,
        ai_model=active_provider.model_name,
    )
    session.add(comparison)
    session.flush()

    for f in verified_findings:
        session.add(
            Finding(
                organization_id=primary_interview.organization_id,
                role_id=primary_interview.role_id,
                interview_id=primary_interview.id,
                evaluation_id=primary_eval.id,
                comparison_id=comparison.id,
                stage="evaluation_integrity",
                category=f["category"],
                severity=f["severity"],
                source_type="paired_evaluation_comparison",
                source_record_id=str(comparison.id),
                excerpt=f["excerpt"],
                char_start=f["char_start"],
                char_end=f["char_end"],
                paired_evidence=f["paired_evidence"],
                rationale=f["rationale"],
                suggested_revision=f["suggested_revision"],
                review_status="open",
            )
        )

    session.add(
        AuditEvent(
            organization_id=primary_interview.organization_id,
            actor="system:ai",
            entity_type="evaluation_comparison",
            entity_id=str(comparison.id),
            action="compared",
            details={
                "primary_interview_id": str(primary_interview.id),
                "secondary_interview_id": str(secondary_interview.id),
                "discrepancy_count": len(verified_findings),
                "ai_provider": active_provider.provider_name,
                "ai_model": active_provider.model_name,
            },
        )
    )
    session.commit()

    persisted = session.scalar(
        select(EvaluationComparison)
        .options(
            selectinload(EvaluationComparison.primary_interview).selectinload(Interview.candidate),
            selectinload(EvaluationComparison.secondary_interview).selectinload(
                Interview.candidate
            ),
            selectinload(EvaluationComparison.findings),
        )
        .where(EvaluationComparison.id == comparison.id)
    )
    assert persisted is not None
    return _serialize_comparison(persisted)


_ALLOWED_AUDIO_EXTENSIONS = {".mp3", ".wav", ".m4a"}
_ALLOWED_AUDIO_CONTENT_TYPES = {
    "",
    "audio/mpeg",
    "audio/mp3",
    "audio/wav",
    "audio/x-wav",
    "audio/wave",
    "audio/mp4",
    "audio/x-m4a",
    "audio/m4a",
    "application/octet-stream",
}
_AUDIO_UPLOAD_DIR = Path(__file__).resolve().parents[3] / "uploads" / "audio"


async def upload_interview_audio(
    session: Session,
    *,
    interview_id: uuid.UUID,
    file: UploadFile,
    max_upload_mb: int,
) -> InterviewDetailResponse:
    """Validate and store an uploaded MP3/WAV/M4A interview recording safely."""
    interview = _load_interview(session, interview_id)
    filename = (file.filename or "").strip()
    ext = Path(filename).suffix.lower() if filename else ""
    if ext not in _ALLOWED_AUDIO_EXTENSIONS:
        raise ValidationError(
            "Only MP3, WAV, and M4A interview recordings are supported.",
            details={"filename": filename or None},
        )

    content_type = (file.content_type or "").split(";")[0].strip().lower()
    if content_type not in _ALLOWED_AUDIO_CONTENT_TYPES:
        raise ValidationError(
            "Uploaded audio file has an unsupported content type.",
            details={"content_type": file.content_type},
        )

    max_bytes = max(1, max_upload_mb) * 1024 * 1024
    try:
        raw_bytes = await file.read(max_bytes + 1)
    finally:
        await file.close()

    if not raw_bytes:
        raise ValidationError("Uploaded audio file is empty.")
    if len(raw_bytes) > max_bytes:
        raise ValidationError(
            f"Uploaded audio file exceeds the {max_upload_mb} MB limit.",
            details={"max_upload_mb": max_upload_mb},
        )

    _AUDIO_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    # Remove any prior extension for this interview_id
    for old_ext in _ALLOWED_AUDIO_EXTENSIONS:
        candidate_path = _AUDIO_UPLOAD_DIR / f"{interview.id}{old_ext}"
        if candidate_path.exists():
            candidate_path.unlink()

    target_path = _AUDIO_UPLOAD_DIR / f"{interview.id}{ext}"
    target_path.write_bytes(raw_bytes)

    safe_name = Path(file.filename or f"recording{ext}").name
    interview.audio_storage_path = (
        f"orgs/{interview.organization_id}/interviews/{interview.id}/{safe_name}"
    )
    interview.audio_url = f"/api/interviews/{interview.id}/audio-file"
    interview.processing_stage = "uploaded"
    interview.processing_error = None
    session.add(
        AuditEvent(
            organization_id=interview.organization_id,
            actor="reviewer:hr_upload",
            entity_type="interview",
            entity_id=str(interview.id),
            action="audio_uploaded",
            details={
                "extension": ext,
                "size_bytes": len(raw_bytes),
            },
        )
    )
    session.commit()
    session.expire(interview, ["findings"])
    return _serialize_interview(_load_interview(session, interview.id))


def resolve_interview_audio_file(
    session: Session,
    *,
    interview_id: uuid.UUID,
) -> tuple[Path, str]:
    """Locate locally uploaded audio file for streaming playback."""
    _load_interview(session, interview_id)
    for ext, mime in (
        (".mp3", "audio/mpeg"),
        (".wav", "audio/wav"),
        (".m4a", "audio/mp4"),
    ):
        candidate_path = _AUDIO_UPLOAD_DIR / f"{interview_id}{ext}"
        if candidate_path.exists():
            return candidate_path, mime
    raise NotFoundError(
        "No uploaded audio file found for this interview.",
        details={"interview_id": str(interview_id)},
    )


def _format_timestamp(seconds: float) -> str:
    total = max(0, int(seconds))
    mins = total // 60
    secs = total % 60
    return f"{mins:02d}:{secs:02d}"


def transcribe_uploaded_audio(
    session: Session,
    *,
    interview_id: uuid.UUID,
    settings: Settings,
    ai_provider_resolver: Callable[[], AIProvider],
) -> InterviewDetailResponse:
    """Transcribe uploaded MP3/WAV/M4A audio via Groq Whisper speech-to-text API."""
    interview = _load_interview(session, interview_id)
    audio_path, _mime = resolve_interview_audio_file(session, interview_id=interview_id)

    interview.processing_stage = "transcribing"
    interview.processing_error = None
    session.commit()

    ai_provider = ai_provider_resolver()
    try:
        stt_result = ai_provider.transcribe_audio(
            file_bytes=audio_path.read_bytes(),
            filename=audio_path.name,
            model=settings.groq_transcription_model,
        )
    except Exception as exc:
        interview.processing_stage = "failed"
        interview.processing_error = str(exc)
        session.commit()
        raise

    segments = stt_result.get("segments") or []
    if segments:
        formatted_lines = [
            f"[{_format_timestamp(seg['start'])} - {_format_timestamp(seg['end'])}] "
            f"Speaker: {seg['text']}"
            for seg in segments
        ]
        transcript_text = "\n".join(formatted_lines)
    else:
        transcript_text = str(stt_result.get("text") or "").strip()

    normalized = normalize_source_text(transcript_text)
    if not interview.reference_transcript:
        interview.reference_transcript = normalized
    interview.verified_transcript = normalized
    interview.transcript_turns = parse_transcript_turns(normalized, interview.question_set)
    interview.status = "transcribed"
    interview.processing_stage = "transcript_review"
    interview.processing_error = None
    interview.transcription_mode = "groq_whisper"
    interview.transcribed_at = _utc_now()

    session.add(
        AuditEvent(
            organization_id=interview.organization_id,
            actor="system:groq_whisper",
            entity_type="interview",
            entity_id=str(interview.id),
            action="audio_transcribed",
            details={
                "model": stt_result.get("model"),
                "segment_count": len(segments),
                "transcript_length": len(normalized),
            },
        )
    )
    session.commit()
    session.expire(interview, ["findings"])
    return _serialize_interview(_load_interview(session, interview.id))


def update_interview_metadata(
    session: Session,
    *,
    interview_id: uuid.UUID,
    payload: InterviewMetadataUpdateRequest,
) -> InterviewDetailResponse:
    """Update editable interview and candidate metadata."""
    interview = _load_interview(session, interview_id)
    if payload.candidate_name is not None:
        interview.candidate.display_name = payload.candidate_name.strip()
    if payload.qualifications_summary is not None:
        interview.candidate.qualifications_summary = payload.qualifications_summary.strip()
    if payload.interviewer_name is not None:
        interview.interviewer_name = payload.interviewer_name.strip() or None
    if payload.interviewer_designation is not None:
        interview.interviewer_designation = payload.interviewer_designation.strip() or None
    if payload.department is not None:
        interview.department = payload.department.strip() or None
    if payload.interview_round is not None:
        interview.interview_round = payload.interview_round.strip() or None
    if payload.scheduled_at is not None:
        interview.scheduled_at = payload.scheduled_at
    if payload.remarks is not None:
        interview.remarks = payload.remarks.strip() or None

    session.add(
        AuditEvent(
            organization_id=interview.organization_id,
            actor="reviewer:hr_admin",
            entity_type="interview",
            entity_id=str(interview.id),
            action="metadata_updated",
            details={"candidate_name": interview.candidate.display_name},
        )
    )
    session.commit()
    session.expire(interview, ["findings"])
    return _serialize_interview(_load_interview(session, interview.id))


def archive_interview(
    session: Session,
    *,
    interview_id: uuid.UUID,
    archived: bool,
) -> InterviewDetailResponse:
    """Archive or restore an interview while preserving audit history and findings."""
    interview = _load_interview(session, interview_id)
    interview.is_archived = archived
    session.add(
        AuditEvent(
            organization_id=interview.organization_id,
            actor="reviewer:hr_admin",
            entity_type="interview",
            entity_id=str(interview.id),
            action="archived" if archived else "restored",
            details={"is_archived": archived},
        )
    )
    session.commit()
    session.expire(interview, ["findings"])
    return _serialize_interview(_load_interview(session, interview.id))


def delete_interview(
    session: Session,
    *,
    interview_id: uuid.UUID,
) -> dict[str, str]:
    """Delete an interview if no approved decision record locks it, logging an AuditEvent."""
    from app.models.decision_record import DecisionRecord

    interview = _load_interview(session, interview_id)
    approved_record = session.scalar(
        select(DecisionRecord).where(
            DecisionRecord.interview_id == interview.id,
            DecisionRecord.status == "approved",
        )
    )
    if approved_record is not None:
        raise ClaraError(
            "Cannot delete an interview linked to an approved Decision Record. Archive it instead.",
            code="CONFLICT_ERROR",
            status_code=409,
            details={"decision_record_id": str(approved_record.id)},
        )

    session.add(
        AuditEvent(
            organization_id=interview.organization_id,
            actor="reviewer:hr_admin",
            entity_type="interview",
            entity_id=str(interview.id),
            action="deleted",
            details={"candidate_name": interview.candidate.display_name},
        )
    )
    session.delete(interview)
    session.commit()
    return {"deleted_id": str(interview_id)}
