"""Pydantic schemas for Stage 3 Decision Transparency."""

from datetime import datetime
from typing import Literal
import uuid

from pydantic import BaseModel, Field, field_validator

from app.schemas.evaluation_integrity import (
    InterviewEvidenceItem,
    InterviewStatus,
    RubricScoreEntry,
)
from app.schemas.role_integrity import (
    AuditEventResponse,
    FindingResponse,
    RoleStatus,
    RubricCriterion,
)

# ---------------------------------------------------------------------------
# Strict LLM Structured-Output Schemas (zero defaults for Groq strict mode)
# ---------------------------------------------------------------------------


class LLMDecisionCompetencyAssessment(BaseModel):
    competency_key: str = Field(min_length=2, max_length=80)
    competency_name: str = Field(min_length=2, max_length=160)
    rubric_score: int | None
    evidence_summary: str = Field(min_length=5, max_length=800)
    source_excerpt: str = Field(min_length=2, max_length=1500)
    source_type: Literal["interview_transcript", "evaluator_comment", "missing"]


class DecisionRationaleLLMOutput(BaseModel):
    """Schema passed to AIProvider.generate_structured for Stage 3 rationale drafting."""

    executive_summary: str = Field(min_length=10, max_length=3000)
    competency_assessments: list[LLMDecisionCompetencyAssessment]
    evidence_gaps_note: str = Field(min_length=5, max_length=2000)
    candidate_facing_summary: str = Field(min_length=10, max_length=5000)


# ---------------------------------------------------------------------------
# Stage 3 Domain & API Request/Response Schemas
# ---------------------------------------------------------------------------

DecisionRecordStatus = Literal["draft", "approved", "changes_requested"]
DecisionWorkflowState = Literal[
    "awaiting_evidence",
    "ready_for_review",
    "under_human_review",
    "decision_recorded",
]
MissingEvidenceSource = Literal["role", "transcript", "evidence", "evaluation", "rubric"]
AssessmentSourceType = Literal["interview_transcript", "evaluator_comment", "missing"]


class MissingEvidenceItem(BaseModel):
    code: str
    source: MissingEvidenceSource
    message: str
    blocking: bool = True


class DecisionCompetencyAssessment(BaseModel):
    competency_key: str
    competency_name: str
    rubric_score: int | None = None
    evidence_summary: str
    source_excerpt: str
    source_type: AssessmentSourceType
    char_start: int | None = None
    char_end: int | None = None


class DecisionRationaleDraft(BaseModel):
    executive_summary: str
    competency_assessments: list[DecisionCompetencyAssessment]
    evidence_gaps_note: str


class DecisionRationaleUpdateInput(BaseModel):
    executive_summary: str | None = Field(default=None, min_length=10, max_length=3000)
    evidence_gaps_note: str | None = Field(default=None, min_length=5, max_length=2000)

    @field_validator("executive_summary", "evidence_gaps_note")
    @classmethod
    def _strip_optional(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class DecisionCompiledSnapshot(BaseModel):
    role_title: str
    role_family: str
    seniority: str
    role_status: RoleStatus
    role_revised_description: str
    rubric_version: int
    rubric_summary: str
    rubric_criteria: list[RubricCriterion]
    candidate_code: str
    candidate_name: str
    qualifications_summary: str
    interview_status: InterviewStatus
    extracted_evidence: list[InterviewEvidenceItem]
    evaluation_id: uuid.UUID | None = None
    evaluator_name: str | None = None
    evaluation_scores: list[RubricScoreEntry]
    evaluation_comments: str | None = None
    comparison_id: uuid.UUID | None = None
    comparison_summary: str | None = None


class DecisionRecordCreateRequest(BaseModel):
    interview_id: uuid.UUID
    role_id: uuid.UUID | None = None
    evaluation_id: uuid.UUID | None = None
    comparison_id: uuid.UUID | None = None
    generated_by: str = Field(default="HR Reviewer", min_length=2, max_length=120)

    @field_validator("generated_by")
    @classmethod
    def _strip_actor(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("generated_by must be at least 2 characters.")
        return cleaned


class DecisionRecordSignOffRequest(BaseModel):
    action: Literal["approve", "request_changes"]
    reviewer_name: str = Field(min_length=2, max_length=120)
    review_notes: str = Field(min_length=3, max_length=2000)
    rationale_draft: DecisionRationaleUpdateInput | None = None
    candidate_facing_summary: str | None = Field(default=None, min_length=10, max_length=5000)
    approve_candidate_explanation: bool = False

    @field_validator("reviewer_name", "review_notes")
    @classmethod
    def _strip_required(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned

    @field_validator("candidate_facing_summary")
    @classmethod
    def _strip_optional_summary(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class DecisionRecordSummary(BaseModel):
    id: uuid.UUID
    organization_id: uuid.UUID
    role_id: uuid.UUID
    role_title: str
    candidate_id: uuid.UUID
    candidate_code: str
    candidate_name: str
    interview_id: uuid.UUID
    evaluation_id: uuid.UUID | None
    comparison_id: uuid.UUID | None
    rubric_version: int
    record_version: int
    status: DecisionRecordStatus
    workflow_state: DecisionWorkflowState = "awaiting_evidence"
    final_decision: str | None = None
    is_complete: bool
    missing_evidence_count: int
    unresolved_finding_count: int
    candidate_explanation_approved: bool
    candidate_explanation_unlocked: bool
    reviewed_by: str | None
    reviewed_at: datetime | None
    created_at: datetime
    updated_at: datetime


class DecisionRecordDraftUpdateRequest(BaseModel):
    reviewer_name: str = Field(min_length=2, max_length=120)
    review_notes: str | None = Field(default=None, max_length=2000)
    final_decision: str | None = Field(default=None, max_length=120)
    rationale_draft: DecisionRationaleUpdateInput | None = None
    candidate_facing_summary: str | None = Field(default=None, max_length=5000)


class CandidateExplanationResponse(BaseModel):
    record_id: uuid.UUID
    workflow_state: DecisionWorkflowState
    unlocked: bool
    approved_by: str | None = None
    approved_at: datetime | None = None
    summary: str | None = None
    lock_reason: str | None = None


class DecisionRecordDetailResponse(DecisionRecordSummary):
    compiled_snapshot: DecisionCompiledSnapshot
    missing_evidence: list[MissingEvidenceItem]
    blocking_reasons: list[str]
    unresolved_findings: list[FindingResponse]
    resolved_findings: list[FindingResponse]
    rationale_draft: DecisionRationaleDraft
    candidate_facing_summary: str
    review_notes: str | None
    ai_provider: str
    ai_model: str
    audit_events: list[AuditEventResponse]


class DecisionRecordListResponse(BaseModel):
    items: list[DecisionRecordSummary]
    total: int
