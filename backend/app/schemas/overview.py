"""Pydantic schemas for the Hiring Operations Overview dashboard endpoint."""

from datetime import datetime
from typing import Literal
import uuid

from pydantic import BaseModel


class OverviewKPIs(BaseModel):
    active_requisitions: int
    open_positions: int
    total_candidates: int
    scheduled_interviews: int
    completed_interviews: int
    open_integrity_findings: int


class ActiveRequisitionItem(BaseModel):
    role_id: uuid.UUID
    position: str
    department: str
    seniority: str
    hiring_manager: str
    openings: int
    candidates_count: int
    stage: str
    priority: Literal["High", "Medium", "Standard"]
    role_status: str
    open_findings_count: int
    updated_at: datetime


class CandidateActivityItem(BaseModel):
    candidate_id: uuid.UUID
    candidate_code: str
    display_name: str
    role_id: uuid.UUID
    applied_position: str
    department: str
    application_stage: str
    activity_summary: str
    last_activity_at: datetime


class UpcomingInterviewItem(BaseModel):
    interview_id: uuid.UUID
    candidate_id: uuid.UUID
    candidate_name: str
    role_id: uuid.UUID
    position: str
    department: str
    interviewer: str
    scheduled_date: str
    scheduled_time: str
    timestamp: datetime
    status: Literal["scheduled", "transcribed", "analyzed"]
    action_href: str


class IntegrityAlertItem(BaseModel):
    finding_id: uuid.UUID
    stage: str
    stage_label: str
    category: str
    severity: Literal["low", "medium", "high"]
    description: str
    review_status: str
    created_at: datetime
    target_href: str


class RecentActivityItem(BaseModel):
    event_id: uuid.UUID
    category: Literal[
        "jd_audit",
        "interview",
        "finding_review",
        "decision_record",
        "workspace",
    ]
    title: str
    description: str
    actor: str
    timestamp: datetime
    target_href: str


class FunnelStageSummary(BaseModel):
    stage_key: str
    label: str
    count: int
    conversion_rate_pct: float | None = None


class AggregateDemographicSummary(BaseModel):
    group: str
    count: int | None = None
    share_pct: float | None = None
    suppressed: bool
    suppression_reason: str | None = None


class OverviewAggregateComposition(BaseModel):
    snapshot_period: str | None = None
    total_funnel_records: int
    demographic_coverage_pct: float
    min_cohort_size: int
    funnel_stages: list[FunnelStageSummary]
    demographic_groups: list[AggregateDemographicSummary]
    privacy_notice: str


class WorkforceOverviewSummary(BaseModel):
    workforce_headcount: int
    leadership_representation_pct: float
    active_datasets_count: int


class HiringOperationsOverviewResponse(BaseModel):
    organization_name: str
    is_demo: bool
    departments: list[str]
    stages: list[str]
    kpis: OverviewKPIs
    workforce_summary: WorkforceOverviewSummary
    active_recruitment: list[ActiveRequisitionItem]
    candidate_activity: list[CandidateActivityItem]
    interviews: list[UpcomingInterviewItem]
    integrity_monitoring: list[IntegrityAlertItem]
    recent_activity: list[RecentActivityItem]
    aggregate_composition: OverviewAggregateComposition
