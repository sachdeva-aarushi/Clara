"""Pydantic schemas for Workforce Equity Intelligence (deterministic analytics & narrative summary)."""

from typing import Literal

from pydantic import BaseModel, Field, field_validator

# ---------------------------------------------------------------------------
# Strict LLM Structured-Output Schema (zero defaults for Groq strict mode)
# ---------------------------------------------------------------------------


class WorkforceExplainLLMOutput(BaseModel):
    """Schema passed to AIProvider.generate_structured for aggregate workforce explanation."""

    summary: str = Field(min_length=20, max_length=2500)
    key_observations: list[str]
    data_limitations: list[str]
    recommended_follow_ups: list[str]


# ---------------------------------------------------------------------------
# Request & Shared Metadata Schemas
# ---------------------------------------------------------------------------


class WorkforceAnalyticsRequest(BaseModel):
    period: str | None = Field(default=None, max_length=40)
    department: str | None = Field(default=None, max_length=120)
    job_family: str | None = Field(default=None, max_length=120)
    level: str | None = Field(default=None, max_length=40)
    location: str | None = Field(default=None, max_length=120)
    reference_group: str | None = Field(default=None, max_length=80)
    min_cohort_size: int | None = Field(default=None, ge=1, le=100)

    @field_validator("period", "department", "job_family", "level", "location", "reference_group")
    @classmethod
    def _strip_optional(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class WorkforceFilterState(BaseModel):
    period: str | None = None
    department: str | None = None
    job_family: str | None = None
    level: str | None = None
    location: str | None = None


class WorkforceAvailableFilters(BaseModel):
    periods: list[str]
    departments: list[str]
    job_families: list[str]
    levels: list[str]
    demographic_groups: list[str]


class WorkforceDataCoverage(BaseModel):
    total_records: int
    reported_count: int
    undisclosed_count: int
    coverage_pct: float
    missing_compensation_count: int
    suppressed_cohort_count: int
    data_quality_notes: list[str]


# ---------------------------------------------------------------------------
# Pay-Gap & Like-for-Like Comparison Schemas
# ---------------------------------------------------------------------------


class PayGapGroupMetric(BaseModel):
    demographic_group: str
    headcount: int
    base_sample_count: int
    comp_sample_count: int
    is_reference: bool
    is_suppressed: bool
    small_cohort_warning: bool
    suppression_reason: str | None = None
    mean_base_salary: float | None = None
    median_base_salary: float | None = None
    mean_total_compensation: float | None = None
    median_total_compensation: float | None = None
    mean_base_gap_amount: float | None = None
    mean_base_gap_pct: float | None = None
    pay_ratio_base_mean: float | None = None
    median_base_gap_amount: float | None = None
    median_base_gap_pct: float | None = None
    pay_ratio_base_median: float | None = None
    mean_total_gap_amount: float | None = None
    mean_total_gap_pct: float | None = None
    pay_ratio_total_mean: float | None = None
    median_total_gap_amount: float | None = None
    median_total_gap_pct: float | None = None
    pay_ratio_total_median: float | None = None


class LikeForLikeCellGroupComparison(BaseModel):
    demographic_group: str
    headcount: int
    base_sample_count: int
    comp_sample_count: int
    is_reference: bool
    is_suppressed: bool
    small_cohort_warning: bool
    suppression_reason: str | None = None
    mean_total_compensation: float | None = None
    median_total_compensation: float | None = None
    mean_base_salary: float | None = None
    median_base_salary: float | None = None
    mean_total_gap_amount: float | None = None
    mean_total_gap_pct: float | None = None
    pay_ratio_total_mean: float | None = None
    median_total_gap_amount: float | None = None
    median_total_gap_pct: float | None = None
    pay_ratio_total_median: float | None = None


class LikeForLikeCellMetric(BaseModel):
    job_family: str
    level: str
    level_rank: int
    total_headcount: int
    reported_headcount: int
    reference_group: str | None = None
    reference_comp_sample_count: int
    groups: list[LikeForLikeCellGroupComparison]


class WeightedLikeForLikeGap(BaseModel):
    demographic_group: str
    eligible_cell_count: int
    suppressed_cell_count: int
    eligible_headcount: int
    weighted_mean_total_gap_pct: float | None = None
    weighted_median_total_gap_pct: float | None = None
    weighted_mean_base_gap_pct: float | None = None
    weighted_median_base_gap_pct: float | None = None


class PayGapAnalyticsResponse(BaseModel):
    is_synthetic: bool = True
    synthetic_notice: str
    descriptive_disclaimer: str
    period: str | None = None
    filters: WorkforceFilterState
    available_filters: WorkforceAvailableFilters
    min_cohort_size: int
    reference_group: str | None = None
    data_coverage: WorkforceDataCoverage
    raw_groups: list[PayGapGroupMetric]
    like_for_like_cells: list[LikeForLikeCellMetric]
    weighted_like_for_like_gaps: list[WeightedLikeForLikeGap]


# ---------------------------------------------------------------------------
# Representation, Progression & Hiring-Funnel Schemas
# ---------------------------------------------------------------------------


class LevelGroupRepresentation(BaseModel):
    demographic_group: str
    headcount: int
    is_suppressed: bool
    small_cohort_warning: bool
    suppression_reason: str | None = None
    share_of_level_pct: float | None = None
    share_of_reported_pct: float | None = None


class LevelRepresentationRow(BaseModel):
    level: str
    level_rank: int
    is_leadership: bool
    total_headcount: int
    reported_headcount: int
    undisclosed_count: int
    groups: list[LevelGroupRepresentation]


class LeadershipRepresentationSummary(BaseModel):
    total_leadership_headcount: int
    reported_leadership_headcount: int
    undisclosed_leadership_count: int
    leadership_share_of_workforce_pct: float
    groups: list[LevelGroupRepresentation]


class ProgressionRetentionMetric(BaseModel):
    demographic_group: str
    headcount: int
    promoted_count: int
    retained_count: int
    is_suppressed: bool
    small_cohort_warning: bool
    suppression_reason: str | None = None
    promotion_rate_pct: float | None = None
    retention_rate_pct: float | None = None


class HiringFunnelGroupMetric(BaseModel):
    demographic_group: str
    applied_count: int
    screen_count: int
    onsite_count: int
    offer_count: int
    hired_count: int
    is_suppressed: bool
    small_cohort_warning: bool
    suppression_reason: str | None = None
    applied_to_screen_pct: float | None = None
    screen_to_onsite_pct: float | None = None
    onsite_to_offer_pct: float | None = None
    offer_to_hired_pct: float | None = None
    applied_to_hired_pct: float | None = None


class RepresentationAnalyticsResponse(BaseModel):
    is_synthetic: bool = True
    synthetic_notice: str
    descriptive_disclaimer: str
    period: str | None = None
    filters: WorkforceFilterState
    available_filters: WorkforceAvailableFilters
    min_cohort_size: int
    employee_coverage: WorkforceDataCoverage
    funnel_coverage: WorkforceDataCoverage
    representation_by_level: list[LevelRepresentationRow]
    leadership_summary: LeadershipRepresentationSummary
    progression_and_retention: list[ProgressionRetentionMetric]
    hiring_funnel: list[HiringFunnelGroupMetric]


class WorkforceExplainResponse(BaseModel):
    is_synthetic: bool = True
    synthetic_notice: str
    descriptive_disclaimer: str
    summary: str
    key_observations: list[str]
    data_limitations: list[str]
    recommended_follow_ups: list[str]
    min_cohort_size: int
    ai_provider: str
    ai_model: str


# ---------------------------------------------------------------------------
# Workforce Intelligence Extension Schemas (Base vs Bonus, Slice Rep, Findings)
# ---------------------------------------------------------------------------


class BaseVsBonusGroupMetric(BaseModel):
    demographic_group: str
    headcount: int
    comp_sample_count: int
    is_suppressed: bool
    small_cohort_warning: bool
    suppression_reason: str | None = None
    mean_base_salary: float | None = None
    median_base_salary: float | None = None
    mean_bonus: float | None = None
    median_bonus: float | None = None
    mean_total_compensation: float | None = None
    bonus_share_pct: float | None = None


class DimensionGroupRepresentation(BaseModel):
    demographic_group: str
    headcount: int
    is_suppressed: bool
    small_cohort_warning: bool
    suppression_reason: str | None = None
    share_pct: float | None = None


class DimensionRepresentationRow(BaseModel):
    dimension_value: str
    total_headcount: int
    reported_headcount: int
    undisclosed_count: int
    groups: list[DimensionGroupRepresentation]


class ManagementVsExecutiveRow(BaseModel):
    tier_key: Literal["individual_contributor", "management", "executive"]
    tier_label: str
    levels_included: list[str]
    total_headcount: int
    reported_headcount: int
    groups: list[DimensionGroupRepresentation]


class WorkforceIntelligenceFinding(BaseModel):
    id: str
    category: Literal[
        "compensation_difference",
        "leadership_underrepresentation",
        "promotion_disparity",
        "hiring_conversion_difference",
        "unusual_pattern",
    ]
    title: str
    severity: Literal["high", "medium", "low"]
    affected_cohort: str
    sample_size: int
    metric_value: str
    evidence: list[str]
    recommended_investigation: str
    section_tab: Literal[
        "overview",
        "compensation",
        "representation",
        "leadership",
        "hiring",
    ]


class WorkforceIntelligenceResponse(BaseModel):
    is_synthetic: bool = True
    synthetic_notice: str
    descriptive_disclaimer: str
    min_cohort_size: int
    base_vs_bonus: list[BaseVsBonusGroupMetric]
    department_representation: list[DimensionRepresentationRow]
    job_family_representation: list[DimensionRepresentationRow]
    management_vs_executive: list[ManagementVsExecutiveRow]
    findings: list[WorkforceIntelligenceFinding]
    finding_counts_by_severity: dict[str, int]


# ---------------------------------------------------------------------------
# Full Historical & Workforce Intelligence Schemas (Unified Dashboard)
# ---------------------------------------------------------------------------


class WorkforceImportMeta(BaseModel):
    file_name: str
    dataset_type: str
    dataset_version: int
    imported_at: str
    record_count: int
    active_datasets: list[str]


class FullDataCoverage(BaseModel):
    total_employees: int
    filtered_employees: int
    demographic_reported_count: int
    demographic_coverage_pct: float
    compensation_coverage_pct: float
    progression_coverage_pct: float
    unmatched_compensation_ids: list[str] = Field(default_factory=list)
    unmatched_progression_ids: list[str] = Field(default_factory=list)


class WorkforceDashboardKpis(BaseModel):
    total_workforce: int
    womens_representation_pct: float | None = None
    leadership_representation_pct: float | None = None
    raw_gender_pay_gap_pct: float | None = None
    adjusted_pay_gap_pct: float | None = None
    promotion_rate_diff_pp: float | None = None
    open_workforce_findings: int


class VariableCompGroupMetric(BaseModel):
    demographic_group: str
    headcount: int
    sample_count: int
    is_suppressed: bool
    small_cohort_warning: bool
    suppression_reason: str | None = None
    mean_base_salary: float | None = None
    mean_bonus: float | None = None
    mean_equity: float | None = None
    mean_total_compensation: float | None = None
    mean_compa_ratio: float | None = None
    bonus_share_pct: float | None = None
    equity_share_pct: float | None = None


class CompensationAnomalyItem(BaseModel):
    id: str
    affected_group: str
    cohort_label: str
    observed_difference: str
    comparison_baseline: str
    sample_size: int
    detection_method: str
    why_investigate: str


class CompensationIntelligenceSection(BaseModel):
    methodology_note: str
    overall_by_gender: list[PayGapGroupMetric]
    raw_pay_gap_pct: float | None = None
    stratified_like_for_like_gap_pct: float | None = None
    like_for_like_cells: list[LikeForLikeCellMetric]
    variable_compensation: list[VariableCompGroupMetric]
    compa_ratio_available: bool
    equity_comp_available: bool
    anomalies: list[CompensationAnomalyItem]


class PipelineStageMetric(BaseModel):
    stage_key: str
    stage_label: str
    total_headcount: int
    reported_headcount: int
    women_count: int
    women_share_pct: float | None = None
    men_share_pct: float | None = None
    is_suppressed: bool
    drop_off_pp_from_prev: float | None = None


class LeadershipRepresentationSection(BaseModel):
    pipeline_stages: list[PipelineStageMetric]
    largest_drop_off_transition: str | None = None
    largest_drop_off_pp: float | None = None
    by_department: list[DimensionRepresentationRow]
    by_job_family: list[DimensionRepresentationRow]
    by_level: list[LevelRepresentationRow]
    occupational_segregation_notes: list[str]


class PromotionVelocityGroupMetric(BaseModel):
    demographic_group: str
    headcount: int
    promoted_count: int
    promotion_rate_pct: float | None = None
    avg_time_in_grade_years: float | None = None
    median_time_in_grade_years: float | None = None
    avg_time_between_promotions_years: float | None = None
    is_suppressed: bool
    suppression_reason: str | None = None


class BrokenRungSummary(BaseModel):
    ic_to_manager_women_rate_pct: float | None = None
    ic_to_manager_men_rate_pct: float | None = None
    gap_pp: float | None = None
    ic_women_count: int
    ic_men_count: int
    is_suppressed: bool
    summary_note: str


class PerformancePromotionRow(BaseModel):
    performance_rating: str
    women_count: int
    women_promoted: int
    women_rate_pct: float | None = None
    men_count: int
    men_promoted: int
    men_rate_pct: float | None = None
    gap_pp: float | None = None
    is_suppressed: bool


class LevelPromotionMetric(BaseModel):
    dimension_value: str
    total_count: int
    promoted_count: int
    women_rate_pct: float | None = None
    men_rate_pct: float | None = None
    is_suppressed: bool


class ApplicationOutcomeMetric(BaseModel):
    outcome: str
    women_count: int
    men_count: int
    total_count: int


class PromotionProgressionSection(BaseModel):
    velocity_available: bool
    retention_available: bool = False
    velocity_by_gender: list[PromotionVelocityGroupMetric]
    broken_rung: BrokenRungSummary
    performance_to_promotion: list[PerformancePromotionRow]
    by_level: list[LevelPromotionMetric]
    by_department: list[LevelPromotionMetric]
    application_outcomes: list[ApplicationOutcomeMetric]
    retention_and_attrition: list[ProgressionRetentionMetric]
    attrition_before_promotion_note: str


class HistoricalPeriodPoint(BaseModel):
    period: str
    total_headcount: int
    women_rep_pct: float | None = None
    women_leadership_pct: float | None = None
    raw_pay_gap_pct: float | None = None
    like_for_like_pay_gap_pct: float | None = None
    promotion_rate_women_pct: float | None = None
    promotion_rate_men_pct: float | None = None
    avg_time_in_grade_years: float | None = None
    is_suppressed: bool = False


class HistoricalTrendsSection(BaseModel):
    has_sufficient_history: bool
    period_count: int
    limitation_notice: str | None = None
    data_sources_used: list[str]
    series: list[HistoricalPeriodPoint]


class ExpandedWorkforceFinding(BaseModel):
    id: str
    category: str
    title: str
    severity: Literal["high", "medium", "low"]
    affected_cohort: str
    actual_metric: str
    baseline: str
    sample_size: int
    evidence: list[str]
    recommended_investigation: str
    section_anchor: str


class FullWorkforceIntelligenceResponse(BaseModel):
    is_synthetic: bool = True
    synthetic_notice: str
    descriptive_disclaimer: str
    min_cohort_size: int
    filters: WorkforceFilterState
    available_filters: WorkforceAvailableFilters
    available_locations: list[str] = Field(default_factory=list)
    last_successful_import: WorkforceImportMeta | None = None
    data_coverage: FullDataCoverage
    kpis: WorkforceDashboardKpis
    compensation_intelligence: CompensationIntelligenceSection
    leadership_representation: LeadershipRepresentationSection
    promotion_progression: PromotionProgressionSection
    historical_trends: HistoricalTrendsSection
    hiring_funnel: list[HiringFunnelGroupMetric]
    findings: list[ExpandedWorkforceFinding]
    clara_executive_summary: str
