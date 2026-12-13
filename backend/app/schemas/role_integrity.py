"""Pydantic schemas for Stage 1 Role Integrity LLM extraction, API payloads, and findings."""

from datetime import datetime
from typing import Any, Literal
import uuid

from pydantic import BaseModel, ConfigDict, Field, field_validator

# ---------------------------------------------------------------------------
# Strict LLM Structured-Output Schemas (all fields required for Groq strict)
# ---------------------------------------------------------------------------


class LLMExtractedResponsibility(BaseModel):
    text: str = Field(min_length=3, max_length=500)
    excerpt: str = Field(min_length=3, max_length=1000)


class LLMExtractedRequirement(BaseModel):
    text: str = Field(min_length=3, max_length=500)
    classification: Literal["essential", "preferred"]
    justification_note: str = Field(min_length=3, max_length=500)
    excerpt: str = Field(min_length=3, max_length=1000)


class LLMExtractedSkill(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    category: Literal["technical", "domain", "collaboration", "leadership"]
    classification: Literal["essential", "preferred"]
    excerpt: str = Field(min_length=2, max_length=1000)


class LLMAmbiguousPhrase(BaseModel):
    phrase: str = Field(min_length=2, max_length=300)
    reason: str = Field(min_length=5, max_length=500)
    suggested_clarification: str = Field(min_length=5, max_length=500)
    excerpt: str = Field(min_length=2, max_length=1000)


class LLMSeniorityAssessment(BaseModel):
    stated_seniority: str = Field(min_length=2, max_length=100)
    observed_signals: list[str]
    alignment: Literal["aligned", "inflated", "under_specified", "mixed"]
    summary: str = Field(min_length=5, max_length=1000)


class LLMRoleAuditFinding(BaseModel):
    category: Literal["vague", "duplicated", "inflated", "weakly_justified"]
    severity: Literal["low", "medium", "high"]
    excerpt: str = Field(min_length=2, max_length=1000)
    rationale: str = Field(min_length=5, max_length=1000)
    suggested_revision: str = Field(min_length=3, max_length=1000)


class LLMCompetencyMapping(BaseModel):
    key: str = Field(min_length=2, max_length=80)
    name: str = Field(min_length=2, max_length=160)
    description: str = Field(min_length=5, max_length=600)
    mapped_requirements: list[str]
    observable_signals: list[str]


class LLMScoringAnchors(BaseModel):
    level_1_below_bar: str = Field(min_length=5, max_length=500)
    level_2_developing: str = Field(min_length=5, max_length=500)
    level_3_meets_bar: str = Field(min_length=5, max_length=500)
    level_4_exceeds_bar: str = Field(min_length=5, max_length=500)


class LLMRubricCriterion(BaseModel):
    competency_key: str = Field(min_length=2, max_length=80)
    competency_name: str = Field(min_length=2, max_length=160)
    question_prompt: str = Field(min_length=5, max_length=600)
    linked_requirements: list[str]
    scoring_anchors: LLMScoringAnchors


class RoleAuditLLMOutput(BaseModel):
    """Schema passed to AIProvider.generate_structured for Stage 1 role audit."""

    updated_role_title: str = Field(min_length=2, max_length=200)
    updated_seniority: str = Field(min_length=2, max_length=80)
    responsibilities: list[LLMExtractedResponsibility]
    requirements: list[LLMExtractedRequirement]
    skills: list[LLMExtractedSkill]
    ambiguous_wording: list[LLMAmbiguousPhrase]
    seniority_assessment: LLMSeniorityAssessment
    findings: list[LLMRoleAuditFinding]
    competencies: list[LLMCompetencyMapping]
    rubric_summary: str = Field(min_length=10, max_length=1000)
    rubric_criteria: list[LLMRubricCriterion]
    revised_description: str = Field(min_length=30, max_length=15000)

    @field_validator("updated_role_title", "updated_seniority")
    @classmethod
    def _strip_updated_metadata(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Updated role metadata cannot be blank.")
        return cleaned


# ---------------------------------------------------------------------------
# Verified Domain & API Response Schemas
# ---------------------------------------------------------------------------


class ExtractedResponsibility(BaseModel):
    text: str
    excerpt: str
    char_start: int = Field(ge=0)
    char_end: int = Field(gt=0)


class ExtractedRequirement(BaseModel):
    text: str
    classification: Literal["essential", "preferred"]
    justification_note: str
    excerpt: str
    char_start: int = Field(ge=0)
    char_end: int = Field(gt=0)


class ExtractedSkill(BaseModel):
    name: str
    category: Literal["technical", "domain", "collaboration", "leadership"]
    classification: Literal["essential", "preferred"]
    excerpt: str
    char_start: int = Field(ge=0)
    char_end: int = Field(gt=0)


class AmbiguousPhrase(BaseModel):
    phrase: str
    reason: str
    suggested_clarification: str
    excerpt: str
    char_start: int = Field(ge=0)
    char_end: int = Field(gt=0)


class SeniorityAssessment(BaseModel):
    stated_seniority: str
    observed_signals: list[str]
    alignment: Literal["aligned", "inflated", "under_specified", "mixed"]
    summary: str


class RoleExtractionData(BaseModel):
    responsibilities: list[ExtractedResponsibility]
    requirements: list[ExtractedRequirement]
    skills: list[ExtractedSkill]
    ambiguous_wording: list[AmbiguousPhrase]
    seniority_assessment: SeniorityAssessment


class CompetencyMapping(BaseModel):
    key: str
    name: str
    description: str
    mapped_requirements: list[str]
    observable_signals: list[str]


class ScoringAnchors(BaseModel):
    level_1_below_bar: str
    level_2_developing: str
    level_3_meets_bar: str
    level_4_exceeds_bar: str


class RubricCriterion(BaseModel):
    competency_key: str
    competency_name: str
    question_prompt: str | None = None
    linked_requirements: list[str]
    scoring_anchors: ScoringAnchors


class RoleRubric(BaseModel):
    version: int = Field(ge=1)
    summary: str
    criteria: list[RubricCriterion]
    interview_questions: list[str] = Field(default_factory=list)


FindingCategory = Literal[
    "vague",
    "duplicated",
    "inflated",
    "weakly_justified",
    "unsupported_judgment",
    "subjective_label",
    "inconsistent_characterization",
    "missing_evidence",
]
FindingSeverity = Literal["low", "medium", "high"]
FindingReviewStatus = Literal["open", "accepted", "dismissed", "needs_more_evidence"]
RoleStatus = Literal["draft_audited", "approved", "archived"]


class RoleReviseRequest(BaseModel):
    instruction: str = Field(min_length=3, max_length=2000)
    revised_by: str = Field(default="HR Reviewer", min_length=1, max_length=120)
    include_interview_questions: bool = True


class PairedEvidenceReference(BaseModel):
    label: str
    candidate_id: uuid.UUID
    candidate_name: str
    interview_id: uuid.UUID
    evaluation_id: uuid.UUID | None = None
    source_type: Literal["evaluator_comment", "interview_transcript"]
    source_record_id: str
    competency_key: str | None = None
    excerpt: str
    char_start: int = Field(ge=0)
    char_end: int = Field(gt=0)


class FindingResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    role_id: uuid.UUID | None
    interview_id: uuid.UUID | None = None
    evaluation_id: uuid.UUID | None = None
    comparison_id: uuid.UUID | None = None
    stage: str
    category: FindingCategory
    severity: FindingSeverity
    source_type: str
    source_record_id: str
    excerpt: str
    char_start: int
    char_end: int
    paired_evidence: list[PairedEvidenceReference] | None = None
    rationale: str
    suggested_revision: str | None
    review_status: FindingReviewStatus
    review_rationale: str | None
    reviewed_by: str | None
    reviewed_at: datetime | None
    created_at: datetime


class FindingListResponse(BaseModel):
    items: list[FindingResponse]
    total: int


class FindingReviewRequest(BaseModel):
    review_status: Literal["accepted", "dismissed", "needs_more_evidence"]
    review_rationale: str = Field(min_length=3, max_length=2000)
    reviewed_by: str = Field(min_length=2, max_length=120)

    @field_validator("review_rationale", "reviewed_by")
    @classmethod
    def _strip_required(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned


class AuditEventResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    actor: str
    entity_type: str
    entity_id: str
    action: str
    details: dict[str, Any]
    created_at: datetime


class RoleAuditJsonRequest(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    role_family: str = Field(min_length=2, max_length=120)
    seniority: str = Field(min_length=2, max_length=80)
    job_description: str = Field(min_length=50, max_length=50000)

    @field_validator("title", "role_family", "seniority", "job_description")
    @classmethod
    def _strip_text(cls, value: str) -> str:
        return value.strip()


class RoleApproveRequest(BaseModel):
    revised_description: str = Field(min_length=30, max_length=50000)
    rubric: RoleRubric | None = None
    reviewer_name: str = Field(min_length=2, max_length=120)
    approval_notes: str | None = Field(default=None, max_length=2000)

    @field_validator("revised_description", "reviewer_name")
    @classmethod
    def _strip_non_empty(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned

    @field_validator("approval_notes")
    @classmethod
    def _strip_optional(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class RoleSummary(BaseModel):
    id: uuid.UUID
    title: str
    role_family: str
    seniority: str
    status: RoleStatus
    rubric_version: int
    finding_count: int
    open_finding_count: int
    approved_by: str | None
    approved_at: datetime | None
    created_at: datetime
    updated_at: datetime


class RoleListResponse(BaseModel):
    items: list[RoleSummary]
    total: int


class RoleDetailResponse(RoleSummary):
    organization_id: uuid.UUID
    original_description: str
    revised_description: str
    ai_provider: str
    ai_model: str
    approval_notes: str | None
    extracted_data: RoleExtractionData
    competencies: list[CompetencyMapping]
    rubric: RoleRubric
    findings: list[FindingResponse]
    audit_events: list[AuditEventResponse]


RoleManagementStatus = Literal["Draft", "Published", "Approved", "Needs Review"]
RoleIntegrityStatus = Literal["Clean", "Needs Review", "High Risk"]
RolePriorityLevel = Literal["High", "Medium", "Standard"]


class RoleDraftSaveRequest(BaseModel):
    revised_description: str = Field(min_length=30, max_length=50000)
    saved_by: str = Field(default="HR Reviewer", min_length=2, max_length=120)
    notes: str | None = Field(default=None, max_length=2000)

    @field_validator("revised_description", "saved_by")
    @classmethod
    def _strip_non_empty(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned

    @field_validator("notes")
    @classmethod
    def _strip_optional(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class RoleManagementItem(BaseModel):
    role_id: uuid.UUID
    title: str
    department: str
    job_family: str
    seniority: str
    hiring_manager: str
    status: RoleManagementStatus
    raw_status: RoleStatus
    last_audited_at: datetime
    integrity_status: RoleIntegrityStatus
    priority: RolePriorityLevel
    priority_score: int
    priority_reasons: list[str]
    finding_count: int
    open_finding_count: int
    high_severity_count: int
    rubric_version: int


class RoleWorkspaceSummary(BaseModel):
    total_job_descriptions: int
    published_roles: int
    draft_roles: int
    roles_requiring_review: int
    high_priority_audits: int
    findings_by_severity: dict[str, int]
    findings_by_category: dict[str, int]


class RoleWorkspaceResponse(BaseModel):
    summary: RoleWorkspaceSummary
    roles: list[RoleManagementItem]
    priority_queue: list[RoleManagementItem]
