"""Pydantic schemas for Stage 2 Evaluation Integrity LLM outputs and API payloads."""

from datetime import datetime
from typing import Literal
import uuid

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.role_integrity import FindingResponse, PairedEvidenceReference

# ---------------------------------------------------------------------------
# Strict LLM Structured-Output Schemas (zero defaults for Groq strict mode)
# ---------------------------------------------------------------------------


class LLMInterviewEvidenceItem(BaseModel):
    question_index: int = Field(ge=1)
    competency_key: str = Field(min_length=2, max_length=80)
    competency_name: str = Field(min_length=2, max_length=160)
    summary: str = Field(min_length=5, max_length=600)
    strength_or_gap: Literal["strength", "adequate", "gap", "unclear"]
    excerpt: str = Field(min_length=5, max_length=1500)


class LLMInterviewFinding(BaseModel):
    category: Literal[
        "unsupported_judgment",
        "subjective_label",
        "inconsistent_characterization",
        "missing_evidence",
    ]
    severity: Literal["low", "medium", "high"]
    excerpt: str = Field(min_length=5, max_length=1500)
    rationale: str = Field(min_length=5, max_length=1000)
    suggested_revision: str = Field(min_length=3, max_length=1000)


class InterviewAnalysisLLMOutput(BaseModel):
    """Schema passed to AIProvider.generate_structured for Stage 2 transcript analysis."""

    extracted_evidence: list[LLMInterviewEvidenceItem]
    findings: list[LLMInterviewFinding]


class LLMEvaluationComparisonFinding(BaseModel):
    category: Literal[
        "unsupported_judgment",
        "subjective_label",
        "inconsistent_characterization",
        "missing_evidence",
    ]
    severity: Literal["low", "medium", "high"]
    competency_key: str = Field(min_length=2, max_length=80)
    primary_comment_excerpt: str = Field(min_length=2, max_length=1000)
    secondary_comment_excerpt: str = Field(min_length=2, max_length=1000)
    primary_transcript_excerpt: str = Field(min_length=5, max_length=1500)
    secondary_transcript_excerpt: str = Field(min_length=5, max_length=1500)
    rationale: str = Field(min_length=5, max_length=1200)
    suggested_revision: str = Field(min_length=3, max_length=1000)


class EvaluationComparisonLLMOutput(BaseModel):
    """Schema passed to AIProvider.generate_structured for Stage 2 paired comparison."""

    summary: str = Field(min_length=10, max_length=1500)
    aligned_competencies: list[str]
    findings: list[LLMEvaluationComparisonFinding]


# ---------------------------------------------------------------------------
# Stage 2 Domain & API Request/Response Schemas
# ---------------------------------------------------------------------------

InterviewStatus = Literal["scheduled", "transcribed", "analyzed"]
EvidenceRating = Literal["strength", "adequate", "gap", "unclear"]


class CandidateSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    role_id: uuid.UUID
    candidate_code: str
    display_name: str
    qualifications_summary: str
    is_demo: bool
    created_at: datetime


class CandidateCreateInput(BaseModel):
    candidate_code: str | None = Field(default=None, min_length=2, max_length=64)
    display_name: str = Field(min_length=2, max_length=120)
    qualifications_summary: str = Field(
        default="Qualifications pending review.",
        min_length=3,
        max_length=2000,
    )

    @field_validator("display_name", "qualifications_summary")
    @classmethod
    def _strip_required(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned

    @field_validator("candidate_code")
    @classmethod
    def _strip_optional_code(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class InterviewQuestion(BaseModel):
    question_index: int = Field(ge=1)
    competency_key: str = Field(min_length=1, max_length=80)
    competency_name: str = Field(min_length=1, max_length=160)
    prompt: str = Field(min_length=3, max_length=1000)


class TranscriptTurn(BaseModel):
    speaker: str
    question_index: int | None = None
    competency_key: str | None = None
    text: str
    char_start: int = Field(ge=0)
    char_end: int = Field(gt=0)


class InterviewEvidenceItem(BaseModel):
    question_index: int = Field(ge=1)
    competency_key: str
    competency_name: str
    summary: str
    strength_or_gap: EvidenceRating
    excerpt: str
    char_start: int = Field(ge=0)
    char_end: int = Field(gt=0)


class RubricScoreEntry(BaseModel):
    competency_key: str = Field(min_length=1, max_length=80)
    competency_name: str = Field(min_length=1, max_length=160)
    score: int | None = Field(default=None, ge=1, le=4)
    assessment_status: Literal["assessed", "not_assessed"] | None = None
    notes: str | None = Field(default=None, max_length=1000)

    @field_validator("competency_key", "competency_name")
    @classmethod
    def _strip_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned

    @field_validator("notes")
    @classmethod
    def _strip_notes(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class EvaluationCreateInput(BaseModel):
    evaluator_name: str = Field(min_length=2, max_length=120)
    scores: list[RubricScoreEntry] = Field(min_length=1)
    comments: str = Field(min_length=10, max_length=10000)

    @field_validator("evaluator_name", "comments")
    @classmethod
    def _strip_required(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned


class EvaluationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    role_id: uuid.UUID
    interview_id: uuid.UUID
    evaluator_name: str
    rubric_version: int
    scores: list[RubricScoreEntry]
    comments: str
    submitted_at: datetime | None
    created_at: datetime


class InterviewCreateRequest(BaseModel):
    role_id: uuid.UUID
    candidate: CandidateCreateInput
    audio_url: str | None = Field(default=None, max_length=500)
    interviewer_name: str | None = Field(default=None, max_length=120)
    interviewer_designation: str | None = Field(default=None, max_length=120)
    department: str | None = Field(default=None, max_length=120)
    interview_round: str | None = Field(default=None, max_length=80)
    scheduled_at: datetime | None = None
    remarks: str | None = Field(default=None, max_length=2000)
    question_set: list[InterviewQuestion] | None = None
    reference_transcript: str | None = Field(default=None, max_length=50000)
    verified_transcript: str | None = Field(default=None, min_length=20, max_length=50000)
    evaluation: EvaluationCreateInput | None = None

    @field_validator(
        "reference_transcript",
        "verified_transcript",
        "audio_url",
        "interviewer_name",
        "interviewer_designation",
        "department",
        "interview_round",
        "remarks",
    )
    @classmethod
    def _strip_optional(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class InterviewMetadataUpdateRequest(BaseModel):
    candidate_name: str | None = Field(default=None, min_length=2, max_length=120)
    qualifications_summary: str | None = Field(default=None, min_length=3, max_length=2000)
    interviewer_name: str | None = Field(default=None, max_length=120)
    interviewer_designation: str | None = Field(default=None, max_length=120)
    department: str | None = Field(default=None, max_length=120)
    interview_round: str | None = Field(default=None, max_length=80)
    scheduled_at: datetime | None = None
    remarks: str | None = Field(default=None, max_length=2000)


class InterviewArchiveRequest(BaseModel):
    archived: bool = True


class HeroDemoRequest(BaseModel):
    role_id: uuid.UUID | None = None


class TranscribeRequest(BaseModel):
    use_reference_fallback: bool = True


class TranscriptUpdateRequest(BaseModel):
    verified_transcript: str = Field(min_length=20, max_length=50000)
    edited_by: str = Field(default="HR Reviewer", min_length=2, max_length=120)

    @field_validator("verified_transcript", "edited_by")
    @classmethod
    def _strip_required(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned


class CompareEvaluationsRequest(BaseModel):
    role_id: uuid.UUID | None = None
    primary_interview_id: uuid.UUID
    secondary_interview_id: uuid.UUID
    primary_evaluation_id: uuid.UUID | None = None
    secondary_evaluation_id: uuid.UUID | None = None


class InterviewDetailResponse(BaseModel):
    id: uuid.UUID
    organization_id: uuid.UUID
    role_id: uuid.UUID
    role_title: str
    rubric_version: int
    status: InterviewStatus
    audio_url: str | None
    audio_filename: str | None = None
    resume_filename: str | None = None
    resume_text: str | None = None
    feedback_report_filename: str | None = None
    interviewer_name: str | None = None
    interviewer_designation: str | None = None
    department: str | None = None
    interview_round: str | None = None
    scheduled_at: datetime | None = None
    remarks: str | None = None
    processing_stage: str = "scheduled"
    processing_error: str | None = None
    is_archived: bool = False
    transcription_mode: str
    candidate: CandidateSummary
    question_set: list[InterviewQuestion]
    reference_transcript: str
    verified_transcript: str | None
    transcript_turns: list[TranscriptTurn]
    extracted_evidence: list[InterviewEvidenceItem]
    evaluations: list[EvaluationResponse]
    findings: list[FindingResponse]
    ai_provider: str | None
    ai_model: str | None
    transcribed_at: datetime | None
    analyzed_at: datetime | None
    created_at: datetime
    updated_at: datetime


class EvaluationComparisonResponse(BaseModel):
    id: uuid.UUID
    organization_id: uuid.UUID
    role_id: uuid.UUID
    primary_interview_id: uuid.UUID
    secondary_interview_id: uuid.UUID
    primary_evaluation_id: uuid.UUID
    secondary_evaluation_id: uuid.UUID
    primary_candidate_name: str
    secondary_candidate_name: str
    rubric_version: int
    summary: str
    aligned_competencies: list[str]
    discrepancy_count: int
    ai_provider: str
    ai_model: str
    findings: list[FindingResponse]
    created_at: datetime


class InterviewListResponse(BaseModel):
    items: list[InterviewDetailResponse]
    total: int
    comparisons: list[EvaluationComparisonResponse]


class HeroDemoResponse(BaseModel):
    role_id: uuid.UUID
    role_title: str
    rubric_version: int
    created: bool
    interviews: list[InterviewDetailResponse]
    comparisons: list[EvaluationComparisonResponse]


__all__ = [
    "CandidateCreateInput",
    "CandidateSummary",
    "CompareEvaluationsRequest",
    "EvaluationComparisonLLMOutput",
    "EvaluationComparisonResponse",
    "EvaluationCreateInput",
    "EvaluationResponse",
    "EvidenceRating",
    "HeroDemoRequest",
    "HeroDemoResponse",
    "InterviewAnalysisLLMOutput",
    "InterviewArchiveRequest",
    "InterviewCreateRequest",
    "InterviewDetailResponse",
    "InterviewEvidenceItem",
    "InterviewListResponse",
    "InterviewMetadataUpdateRequest",
    "InterviewQuestion",
    "InterviewStatus",
    "LLMEvaluationComparisonFinding",
    "LLMInterviewEvidenceItem",
    "LLMInterviewFinding",
    "PairedEvidenceReference",
    "RubricScoreEntry",
    "TranscribeRequest",
    "TranscriptTurn",
    "TranscriptUpdateRequest",
]
