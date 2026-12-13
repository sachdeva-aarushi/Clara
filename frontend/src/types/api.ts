export type HealthStatus = "ok" | "degraded";

export type DatabaseConnectionStatus =
  | "connected"
  | "disconnected"
  | "unconfigured";

export interface DatabaseHealthStatus {
  status: DatabaseConnectionStatus;
  detail: string | null;
}

export interface AIHealthStatus {
  provider: string;
  model: string;
  configured: boolean;
}

export interface HealthResponse {
  status: HealthStatus;
  service: string;
  version: string;
  environment: string;
  demo_mode: boolean;
  timestamp: string;
  database: DatabaseHealthStatus;
  ai: AIHealthStatus;
}

export type StandardApiErrorCode =
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "CONFIGURATION_ERROR"
  | "AI_PROVIDER_ERROR"
  | "DATABASE_ERROR"
  | "INTERNAL_ERROR";

export type ClientErrorCode =
  | "NETWORK_ERROR"
  | "INVALID_RESPONSE"
  | "HTTP_ERROR";

export type ApiErrorCode = StandardApiErrorCode | ClientErrorCode;

export interface ValidationErrorItem {
  loc?: Array<string | number>;
  msg?: string;
  type?: string;
}

export type ApiErrorDetails =
  | Record<string, unknown>
  | Array<ValidationErrorItem | Record<string, unknown>>
  | null;

export interface ApiErrorDetail {
  code: string;
  message: string;
  details: ApiErrorDetails;
}

export interface ApiErrorEnvelope {
  error: ApiErrorDetail;
}

// ---------------------------------------------------------------------------
// Stage 1 — Role Integrity Contracts
// ---------------------------------------------------------------------------

export type RequirementClassification = "essential" | "preferred";
export type SkillCategory =
  | "technical"
  | "domain"
  | "collaboration"
  | "leadership";
export type SeniorityAlignment =
  | "aligned"
  | "inflated"
  | "under_specified"
  | "mixed";
export type FindingCategory =
  | "vague"
  | "duplicated"
  | "inflated"
  | "weakly_justified"
  | "unsupported_judgment"
  | "subjective_label"
  | "inconsistent_characterization"
  | "missing_evidence";
export type FindingSeverity = "low" | "medium" | "high";
export type FindingReviewStatus =
  | "open"
  | "accepted"
  | "dismissed"
  | "needs_more_evidence";
export type RoleStatus = "draft_audited" | "approved" | "archived";

export interface ExtractedResponsibility {
  text: string;
  excerpt: string;
  char_start: number;
  char_end: number;
}

export interface ExtractedRequirement {
  text: string;
  classification: RequirementClassification;
  justification_note: string;
  excerpt: string;
  char_start: number;
  char_end: number;
}

export interface ExtractedSkill {
  name: string;
  category: SkillCategory;
  classification: RequirementClassification;
  excerpt: string;
  char_start: number;
  char_end: number;
}

export interface AmbiguousPhrase {
  phrase: string;
  reason: string;
  suggested_clarification: string;
  excerpt: string;
  char_start: number;
  char_end: number;
}

export interface SeniorityAssessment {
  stated_seniority: string;
  observed_signals: string[];
  alignment: SeniorityAlignment;
  summary: string;
}

export interface RoleExtractionData {
  responsibilities: ExtractedResponsibility[];
  requirements: ExtractedRequirement[];
  skills: ExtractedSkill[];
  ambiguous_wording: AmbiguousPhrase[];
  seniority_assessment: SeniorityAssessment;
}

export interface CompetencyMapping {
  key: string;
  name: string;
  description: string;
  mapped_requirements: string[];
  observable_signals: string[];
}

export interface ScoringAnchors {
  level_1_below_bar: string;
  level_2_developing: string;
  level_3_meets_bar: string;
  level_4_exceeds_bar: string;
}

export interface RubricCriterion {
  competency_key: string;
  competency_name: string;
  question_prompt: string;
  linked_requirements: string[];
  scoring_anchors: ScoringAnchors;
}

export interface RoleRubric {
  version: number;
  summary: string;
  criteria: RubricCriterion[];
}

export type PairedEvidenceSourceType =
  | "evaluator_comment"
  | "interview_transcript";

export interface PairedEvidenceReference {
  label: string;
  candidate_id: string;
  candidate_name: string;
  interview_id: string;
  evaluation_id: string | null;
  source_type: PairedEvidenceSourceType;
  source_record_id: string;
  competency_key: string | null;
  excerpt: string;
  char_start: number;
  char_end: number;
}

export interface FindingResponse {
  id: string;
  role_id: string | null;
  interview_id: string | null;
  evaluation_id: string | null;
  comparison_id: string | null;
  stage: string;
  category: FindingCategory;
  severity: FindingSeverity;
  source_type: string;
  source_record_id: string;
  excerpt: string;
  char_start: number;
  char_end: number;
  paired_evidence: PairedEvidenceReference[] | null;
  rationale: string;
  suggested_revision: string | null;
  review_status: FindingReviewStatus;
  review_rationale: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface FindingListResponse {
  items: FindingResponse[];
  total: number;
}

export interface FindingReviewRequest {
  review_status: Exclude<FindingReviewStatus, "open">;
  review_rationale: string;
  reviewed_by: string;
}

export interface AuditEventResponse {
  id: string;
  actor: string;
  entity_type: string;
  entity_id: string;
  action: string;
  details: Record<string, unknown>;
  created_at: string;
}

export interface RoleSummary {
  id: string;
  title: string;
  role_family: string;
  seniority: string;
  status: RoleStatus;
  rubric_version: number;
  finding_count: number;
  open_finding_count: number;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface RoleListResponse {
  items: RoleSummary[];
  total: number;
}

export interface RoleDetailResponse extends RoleSummary {
  organization_id: string;
  original_description: string;
  revised_description: string;
  ai_provider: string;
  ai_model: string;
  approval_notes: string | null;
  extracted_data: RoleExtractionData;
  competencies: CompetencyMapping[];
  rubric: RoleRubric;
  findings: FindingResponse[];
  audit_events: AuditEventResponse[];
}

export type RoleManagementStatus =
  | "Draft"
  | "Published"
  | "Approved"
  | "Needs Review";

export type RoleIntegrityStatus = "Clean" | "Needs Review" | "High Risk";
export type RolePriorityLevel = "High" | "Medium" | "Standard";

export interface RoleDraftSaveRequest {
  revised_description: string;
  saved_by: string;
  notes?: string | null;
}

export interface RoleManagementItem {
  role_id: string;
  title: string;
  department: string;
  job_family: string;
  seniority: string;
  hiring_manager: string;
  status: RoleManagementStatus;
  raw_status: RoleStatus;
  last_audited_at: string;
  integrity_status: RoleIntegrityStatus;
  priority: RolePriorityLevel;
  priority_score: number;
  priority_reasons: string[];
  finding_count: number;
  open_finding_count: number;
  high_severity_count: number;
  rubric_version: number;
}

export interface RoleWorkspaceSummary {
  total_job_descriptions: number;
  published_roles: number;
  draft_roles: number;
  roles_requiring_review: number;
  high_priority_audits: number;
  findings_by_severity: Record<string, number>;
  findings_by_category: Record<string, number>;
}

export interface RoleWorkspaceResponse {
  summary: RoleWorkspaceSummary;
  roles: RoleManagementItem[];
  priority_queue: RoleManagementItem[];
}

export interface RoleAuditRequest {
  title: string;
  role_family: string;
  seniority: string;
  job_description?: string;
  file?: File | null;
}

export interface RoleApproveRequest {
  revised_description: string;
  rubric?: RoleRubric | null;
  reviewer_name: string;
  approval_notes?: string | null;
}

export interface RoleReviseRequest {
  instruction: string;
  revised_by?: string;
  include_interview_questions?: boolean;
}

// ---------------------------------------------------------------------------
// Stage 2 — Evaluation Integrity Contracts
// ---------------------------------------------------------------------------

export type InterviewStatus = "scheduled" | "transcribed" | "analyzed";
export type EvidenceStrengthOrGap = "strength" | "adequate" | "gap" | "unclear";

export interface CandidateSummary {
  id: string;
  role_id: string;
  candidate_code: string;
  display_name: string;
  qualifications_summary: string;
  is_demo: boolean;
  created_at: string;
}

export interface InterviewQuestion {
  question_index: number;
  competency_key: string;
  competency_name: string;
  prompt: string;
}

export interface TranscriptTurn {
  speaker: string;
  question_index: number | null;
  competency_key: string | null;
  text: string;
  char_start: number;
  char_end: number;
}

export interface InterviewEvidenceItem {
  question_index: number;
  competency_key: string;
  competency_name: string;
  summary: string;
  strength_or_gap: EvidenceStrengthOrGap;
  excerpt: string;
  char_start: number;
  char_end: number;
}

export interface RubricScoreEntry {
  competency_key: string;
  competency_name: string;
  score: number;
  notes: string | null;
}

export interface EvaluationResponse {
  id: string;
  role_id: string;
  interview_id: string;
  evaluator_name: string;
  rubric_version: number;
  scores: RubricScoreEntry[];
  comments: string;
  submitted_at: string | null;
  created_at: string;
}

export interface InterviewDetailResponse {
  id: string;
  organization_id: string;
  role_id: string;
  role_title: string;
  rubric_version: number;
  status: InterviewStatus;
  audio_url: string | null;
  audio_filename?: string | null;
  resume_filename?: string | null;
  resume_text?: string | null;
  feedback_report_filename?: string | null;
  transcription_mode: string;
  interviewer_name: string | null;
  interviewer_designation: string | null;
  department: string | null;
  interview_round: string | null;
  scheduled_at: string | null;
  remarks: string | null;
  processing_stage: string;
  processing_error: string | null;
  is_archived: boolean;
  candidate: CandidateSummary;
  question_set: InterviewQuestion[];
  reference_transcript: string;
  verified_transcript: string | null;
  transcript_turns: TranscriptTurn[];
  extracted_evidence: InterviewEvidenceItem[];
  evaluations: EvaluationResponse[];
  findings: FindingResponse[];
  ai_provider: string | null;
  ai_model: string | null;
  transcribed_at: string | null;
  analyzed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface EvaluationComparisonResponse {
  id: string;
  organization_id: string;
  role_id: string;
  primary_interview_id: string;
  secondary_interview_id: string;
  primary_evaluation_id: string;
  secondary_evaluation_id: string;
  primary_candidate_name: string;
  secondary_candidate_name: string;
  rubric_version: number;
  summary: string;
  aligned_competencies: string[];
  discrepancy_count: number;
  ai_provider: string;
  ai_model: string;
  findings: FindingResponse[];
  created_at: string;
}

export interface InterviewListResponse {
  items: InterviewDetailResponse[];
  total: number;
  comparisons: EvaluationComparisonResponse[];
}

export interface HeroDemoResponse {
  role_id: string;
  role_title: string;
  rubric_version: number;
  created: boolean;
  interviews: InterviewDetailResponse[];
  comparisons: EvaluationComparisonResponse[];
}

export interface InterviewCreateCandidateInput {
  candidate_code?: string | null;
  display_name: string;
  qualifications_summary?: string;
}

export interface InterviewCreateEvaluationInput {
  evaluator_name: string;
  scores: RubricScoreEntry[];
  comments: string;
}

export interface InterviewCreateRequest {
  role_id: string;
  candidate: InterviewCreateCandidateInput;
  audio_url?: string | null;
  question_set?: InterviewQuestion[] | null;
  reference_transcript?: string;
  verified_transcript?: string | null;
  interviewer_name?: string | null;
  interviewer_designation?: string | null;
  department?: string | null;
  interview_round?: string | null;
  scheduled_at?: string | null;
  remarks?: string | null;
  evaluation?: InterviewCreateEvaluationInput | null;
}

export interface InterviewMetadataUpdateRequest {
  candidate_name?: string | null;
  candidate_code?: string | null;
  qualifications_summary?: string | null;
  role_id?: string | null;
  interviewer_name?: string | null;
  interviewer_designation?: string | null;
  department?: string | null;
  interview_round?: string | null;
  scheduled_at?: string | null;
  remarks?: string | null;
}

export interface InterviewArchiveRequest {
  archived: boolean;
}

export interface InterviewDeleteResponse {
  deleted_id: string;
}

export interface TranscriptUpdateRequest {
  verified_transcript: string;
  edited_by?: string;
}

export interface CompareEvaluationsRequest {
  role_id?: string | null;
  primary_interview_id: string;
  secondary_interview_id: string;
  primary_evaluation_id?: string | null;
  secondary_evaluation_id?: string | null;
}

// ---------------------------------------------------------------------------
// Stage 3 — Decision Transparency Contracts
// ---------------------------------------------------------------------------

export type DecisionRecordStatus = "draft" | "approved" | "changes_requested";
export type DecisionWorkflowState =
  | "awaiting_evidence"
  | "ready_for_review"
  | "under_human_review"
  | "decision_recorded";
export type MissingEvidenceSource =
  | "role"
  | "transcript"
  | "evidence"
  | "evaluation"
  | "rubric";
export type AssessmentSourceType =
  | "interview_transcript"
  | "evaluator_comment"
  | "missing";

export interface MissingEvidenceItem {
  code: string;
  source: MissingEvidenceSource;
  message: string;
  blocking: boolean;
}

export interface DecisionCompetencyAssessment {
  competency_key: string;
  competency_name: string;
  rubric_score: number | null;
  evidence_summary: string;
  source_excerpt: string;
  source_type: AssessmentSourceType;
  char_start: number | null;
  char_end: number | null;
}

export interface DecisionRationaleDraft {
  executive_summary: string;
  competency_assessments: DecisionCompetencyAssessment[];
  evidence_gaps_note: string;
}

export interface DecisionRationaleUpdateInput {
  executive_summary?: string | null;
  evidence_gaps_note?: string | null;
}

export interface DecisionCompiledSnapshot {
  role_title: string;
  role_family: string;
  seniority: string;
  role_status: RoleStatus;
  role_revised_description: string;
  rubric_version: number;
  rubric_summary: string;
  rubric_criteria: RubricCriterion[];
  candidate_code: string;
  candidate_name: string;
  qualifications_summary: string;
  interview_status: InterviewStatus;
  extracted_evidence: InterviewEvidenceItem[];
  evaluation_id: string | null;
  evaluator_name: string | null;
  evaluation_scores: RubricScoreEntry[];
  evaluation_comments: string | null;
  comparison_id: string | null;
  comparison_summary: string | null;
}

export interface DecisionRecordSummary {
  id: string;
  organization_id: string;
  role_id: string;
  role_title: string;
  candidate_id: string;
  candidate_code: string;
  candidate_name: string;
  interview_id: string;
  evaluation_id: string | null;
  comparison_id: string | null;
  rubric_version: number;
  record_version: number;
  status: DecisionRecordStatus;
  workflow_state?: DecisionWorkflowState;
  final_decision?: string | null;
  is_complete: boolean;
  missing_evidence_count: number;
  unresolved_finding_count: number;
  candidate_explanation_approved: boolean;
  candidate_explanation_unlocked: boolean;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface DecisionRecordDetailResponse extends DecisionRecordSummary {
  compiled_snapshot: DecisionCompiledSnapshot;
  missing_evidence: MissingEvidenceItem[];
  blocking_reasons: string[];
  unresolved_findings: FindingResponse[];
  resolved_findings: FindingResponse[];
  rationale_draft: DecisionRationaleDraft;
  candidate_facing_summary: string;
  review_notes: string | null;
  ai_provider: string;
  ai_model: string;
  audit_events: AuditEventResponse[];
}

export interface DecisionRecordListResponse {
  items: DecisionRecordSummary[];
  total: number;
}

export interface DecisionRecordCreateRequest {
  interview_id: string;
  role_id?: string | null;
  evaluation_id?: string | null;
  comparison_id?: string | null;
  generated_by?: string;
}

export interface DecisionRecordSignOffRequest {
  action: "approve" | "request_changes";
  reviewer_name: string;
  review_notes: string;
  rationale_draft?: DecisionRationaleUpdateInput | null;
  candidate_facing_summary?: string | null;
  approve_candidate_explanation?: boolean;
}

export interface DecisionRecordDraftUpdateRequest {
  reviewer_name: string;
  review_notes?: string | null;
  final_decision?: string | null;
  rationale_draft?: DecisionRationaleUpdateInput | null;
  candidate_facing_summary?: string | null;
}

export interface CandidateExplanationResponse {
  record_id: string;
  workflow_state: DecisionWorkflowState;
  unlocked: boolean;
  approved_by?: string | null;
  approved_at?: string | null;
  summary?: string | null;
  lock_reason?: string | null;
}

// ---------------------------------------------------------------------------
// Workforce Equity Intelligence Contracts
// ---------------------------------------------------------------------------

export interface WorkforceAnalyticsRequest {
  period?: string | null;
  department?: string | null;
  job_family?: string | null;
  level?: string | null;
  location?: string | null;
  reference_group?: string | null;
  min_cohort_size?: number | null;
}

export interface WorkforceFilterState {
  period: string | null;
  department: string | null;
  job_family: string | null;
  level: string | null;
  location?: string | null;
}

export interface WorkforceAvailableFilters {
  periods: string[];
  departments: string[];
  job_families: string[];
  levels: string[];
  demographic_groups: string[];
}

export interface WorkforceDataCoverage {
  total_records: number;
  reported_count: number;
  undisclosed_count: number;
  coverage_pct: number;
  missing_compensation_count: number;
  suppressed_cohort_count: number;
  data_quality_notes: string[];
}

export interface PayGapGroupMetric {
  demographic_group: string;
  headcount: number;
  base_sample_count: number;
  comp_sample_count: number;
  is_reference: boolean;
  is_suppressed: boolean;
  small_cohort_warning: boolean;
  suppression_reason: string | null;
  mean_base_salary: number | null;
  median_base_salary: number | null;
  mean_total_compensation: number | null;
  median_total_compensation: number | null;
  mean_base_gap_amount: number | null;
  mean_base_gap_pct: number | null;
  pay_ratio_base_mean: number | null;
  median_base_gap_amount: number | null;
  median_base_gap_pct: number | null;
  pay_ratio_base_median: number | null;
  mean_total_gap_amount: number | null;
  mean_total_gap_pct: number | null;
  pay_ratio_total_mean: number | null;
  median_total_gap_amount: number | null;
  median_total_gap_pct: number | null;
  pay_ratio_total_median: number | null;
}

export interface LikeForLikeCellGroupComparison {
  demographic_group: string;
  headcount: number;
  base_sample_count: number;
  comp_sample_count: number;
  is_reference: boolean;
  is_suppressed: boolean;
  small_cohort_warning: boolean;
  suppression_reason: string | null;
  mean_total_compensation: number | null;
  median_total_compensation: number | null;
  mean_base_salary: number | null;
  median_base_salary: number | null;
  mean_total_gap_amount: number | null;
  mean_total_gap_pct: number | null;
  pay_ratio_total_mean: number | null;
  median_total_gap_amount: number | null;
  median_total_gap_pct: number | null;
  pay_ratio_total_median: number | null;
}

export interface LikeForLikeCellMetric {
  job_family: string;
  level: string;
  level_rank: number;
  total_headcount: number;
  reported_headcount: number;
  reference_group: string | null;
  reference_comp_sample_count: number;
  groups: LikeForLikeCellGroupComparison[];
}

export interface WeightedLikeForLikeGap {
  demographic_group: string;
  eligible_cell_count: number;
  suppressed_cell_count: number;
  eligible_headcount: number;
  weighted_mean_total_gap_pct: number | null;
  weighted_median_total_gap_pct: number | null;
  weighted_mean_base_gap_pct: number | null;
  weighted_median_base_gap_pct: number | null;
}

export interface PayGapAnalyticsResponse {
  is_synthetic: boolean;
  synthetic_notice: string;
  descriptive_disclaimer: string;
  period: string | null;
  filters: WorkforceFilterState;
  available_filters: WorkforceAvailableFilters;
  min_cohort_size: number;
  reference_group: string | null;
  data_coverage: WorkforceDataCoverage;
  raw_groups: PayGapGroupMetric[];
  like_for_like_cells: LikeForLikeCellMetric[];
  weighted_like_for_like_gaps: WeightedLikeForLikeGap[];
}

export interface LevelGroupRepresentation {
  demographic_group: string;
  headcount: number;
  is_suppressed: boolean;
  small_cohort_warning: boolean;
  suppression_reason: string | null;
  share_of_level_pct: number | null;
  share_of_reported_pct: number | null;
}

export interface LevelRepresentationRow {
  level: string;
  level_rank: number;
  is_leadership: boolean;
  total_headcount: number;
  reported_headcount: number;
  undisclosed_count: number;
  groups: LevelGroupRepresentation[];
}

export interface LeadershipRepresentationSummary {
  total_leadership_headcount: number;
  reported_leadership_headcount: number;
  undisclosed_leadership_count: number;
  leadership_share_of_workforce_pct: number;
  groups: LevelGroupRepresentation[];
}

export interface ProgressionRetentionMetric {
  demographic_group: string;
  headcount: number;
  promoted_count: number;
  retained_count: number;
  is_suppressed: boolean;
  small_cohort_warning: boolean;
  suppression_reason: string | null;
  promotion_rate_pct: number | null;
  retention_rate_pct: number | null;
}

export interface HiringFunnelGroupMetric {
  demographic_group: string;
  applied_count: number;
  screen_count: number;
  onsite_count: number;
  offer_count: number;
  hired_count: number;
  is_suppressed: boolean;
  small_cohort_warning: boolean;
  suppression_reason: string | null;
  applied_to_screen_pct: number | null;
  screen_to_onsite_pct: number | null;
  onsite_to_offer_pct: number | null;
  offer_to_hired_pct: number | null;
  applied_to_hired_pct: number | null;
}

export interface RepresentationAnalyticsResponse {
  is_synthetic: boolean;
  synthetic_notice: string;
  descriptive_disclaimer: string;
  period: string | null;
  filters: WorkforceFilterState;
  available_filters: WorkforceAvailableFilters;
  min_cohort_size: number;
  employee_coverage: WorkforceDataCoverage;
  funnel_coverage: WorkforceDataCoverage;
  representation_by_level: LevelRepresentationRow[];
  leadership_summary: LeadershipRepresentationSummary;
  progression_and_retention: ProgressionRetentionMetric[];
  hiring_funnel: HiringFunnelGroupMetric[];
}

export interface WorkforceExplainResponse {
  is_synthetic: boolean;
  synthetic_notice: string;
  descriptive_disclaimer: string;
  summary: string;
  key_observations: string[];
  data_limitations: string[];
  recommended_follow_ups: string[];
  min_cohort_size: number;
  ai_provider: string;
  ai_model: string;
}

// ---------------------------------------------------------------------------
// Hiring Operations Overview Contracts
// ---------------------------------------------------------------------------

export interface OverviewKPIs {
  active_requisitions: number;
  open_positions: number;
  total_candidates: number;
  scheduled_interviews: number;
  completed_interviews: number;
  open_integrity_findings: number;
}

export interface ActiveRequisitionItem {
  role_id: string;
  position: string;
  department: string;
  seniority: string;
  hiring_manager: string;
  openings: number;
  candidates_count: number;
  stage: string;
  priority: "High" | "Medium" | "Standard";
  role_status: string;
  open_findings_count: number;
  updated_at: string;
}

export interface CandidateActivityItem {
  candidate_id: string;
  candidate_code: string;
  display_name: string;
  role_id: string;
  applied_position: string;
  department: string;
  application_stage: string;
  activity_summary: string;
  last_activity_at: string;
}

export interface UpcomingInterviewItem {
  interview_id: string;
  candidate_id: string;
  candidate_name: string;
  role_id: string;
  position: string;
  department: string;
  interviewer: string;
  scheduled_date: string;
  scheduled_time: string;
  timestamp: string;
  status: "scheduled" | "transcribed" | "analyzed";
  action_href: string;
}

export interface IntegrityAlertItem {
  finding_id: string;
  stage: string;
  stage_label: string;
  category: string;
  severity: "low" | "medium" | "high";
  description: string;
  review_status: string;
  created_at: string;
  target_href: string;
}

export interface RecentActivityItem {
  event_id: string;
  category:
    | "jd_audit"
    | "interview"
    | "finding_review"
    | "decision_record"
    | "workspace";
  title: string;
  description: string;
  actor: string;
  timestamp: string;
  target_href: string;
}

export interface FunnelStageSummary {
  stage_key: string;
  label: string;
  count: number;
  conversion_rate_pct: number | null;
}

export interface AggregateDemographicSummary {
  group: string;
  count: number | null;
  share_pct: number | null;
  suppressed: boolean;
  suppression_reason: string | null;
}

export interface OverviewAggregateComposition {
  snapshot_period: string | null;
  total_funnel_records: number;
  demographic_coverage_pct: number;
  min_cohort_size: number;
  funnel_stages: FunnelStageSummary[];
  demographic_groups: AggregateDemographicSummary[];
  privacy_notice: string;
}

export interface WorkforceOverviewSummary {
  workforce_headcount: number;
  leadership_representation_pct: number;
  active_datasets_count: number;
}

export interface HiringOperationsOverviewResponse {
  organization_name: string;
  is_demo: boolean;
  departments: string[];
  stages: string[];
  kpis: OverviewKPIs;
  workforce_summary?: WorkforceOverviewSummary;
  active_recruitment: ActiveRequisitionItem[];
  candidate_activity: CandidateActivityItem[];
  interviews: UpcomingInterviewItem[];
  integrity_monitoring: IntegrityAlertItem[];
  recent_activity: RecentActivityItem[];
  aggregate_composition: OverviewAggregateComposition;
}

// ---------------------------------------------------------------------------
// Workforce Intelligence Extension Contracts
// ---------------------------------------------------------------------------

export interface BaseVsBonusGroupMetric {
  demographic_group: string;
  headcount: number;
  comp_sample_count: number;
  is_suppressed: boolean;
  small_cohort_warning: boolean;
  suppression_reason: string | null;
  mean_base_salary: number | null;
  median_base_salary: number | null;
  mean_bonus: number | null;
  median_bonus: number | null;
  mean_total_compensation: number | null;
  bonus_share_pct: number | null;
}

export interface DimensionGroupRepresentation {
  demographic_group: string;
  headcount: number;
  is_suppressed: boolean;
  small_cohort_warning: boolean;
  suppression_reason: string | null;
  share_pct: number | null;
}

export interface DimensionRepresentationRow {
  dimension_value: string;
  total_headcount: number;
  reported_headcount: number;
  undisclosed_count: number;
  groups: DimensionGroupRepresentation[];
}

export interface ManagementVsExecutiveRow {
  tier_key: "individual_contributor" | "management" | "executive";
  tier_label: string;
  levels_included: string[];
  total_headcount: number;
  reported_headcount: number;
  groups: DimensionGroupRepresentation[];
}

export type WorkforceFindingCategory =
  | "compensation_difference"
  | "leadership_underrepresentation"
  | "promotion_disparity"
  | "hiring_conversion_difference"
  | "unusual_pattern";

export type WorkforceSectionTab =
  | "overview"
  | "compensation"
  | "representation"
  | "leadership"
  | "hiring"
  | "findings";

export interface WorkforceIntelligenceFinding {
  id: string;
  category: WorkforceFindingCategory;
  title: string;
  severity: "high" | "medium" | "low";
  affected_cohort: string;
  sample_size: number;
  metric_value: string;
  evidence: string[];
  recommended_investigation: string;
  section_tab: Exclude<WorkforceSectionTab, "findings">;
}

export interface WorkforceIntelligenceResponse {
  is_synthetic: boolean;
  synthetic_notice: string;
  descriptive_disclaimer: string;
  min_cohort_size: number;
  base_vs_bonus: BaseVsBonusGroupMetric[];
  department_representation: DimensionRepresentationRow[];
  job_family_representation: DimensionRepresentationRow[];
  management_vs_executive: ManagementVsExecutiveRow[];
  findings: WorkforceIntelligenceFinding[];
  finding_counts_by_severity: Record<string, number>;
}

// ---------------------------------------------------------------------------
// Talk to Clara & Notifications Contracts
// ---------------------------------------------------------------------------

export type PageContextType =
  | "overview"
  | "role_integrity"
  | "evaluation_integrity"
  | "decision_records"
  | "workforce_equity";

export interface AssistantChatRequest {
  question: string;
  page_context: PageContextType;
  record_id?: string | null;
  record_type?: "role" | "interview" | "decision_record" | "finding" | null;
}

export interface AssistantCitation {
  source_type: string;
  record_id: string;
  label: string;
  excerpt: string;
}

export interface AssistantChatResponse {
  answer: string;
  citations: AssistantCitation[];
  page_context: PageContextType;
  ai_provider: string;
  ai_model: string;
}

export interface NotificationItem {
  id: string;
  category:
    | "evaluation_inconsistency"
    | "pending_interview_review"
    | "jd_attention"
    | "compensation_anomaly"
    | "leadership_representation";
  severity: "high" | "medium" | "low";
  title: string;
  description: string;
  record_type: string;
  record_id: string;
  target_href: string;
  created_at: string;
}

export interface NotificationListResponse {
  items: NotificationItem[];
  total: number;
  high_count: number;
}

// ---------------------------------------------------------------------------
// Full Candidate Resume, Transcript & Remarks Comparison Contracts
// ---------------------------------------------------------------------------

export interface ResumeExtractResponse {
  filename: string;
  text: string;
  word_count: number;
  years_experience: number;
  matched_skills: string[];
  extracted_candidate_name?: string | null;
}

export interface FullComparisonRequest {
  primary_interview_id: string;
  secondary_interview_id: string;
  primary_resume_text?: string | null;
  secondary_resume_text?: string | null;
  primary_resume_filename?: string | null;
  secondary_resume_filename?: string | null;
  primary_remarks?: string | null;
  secondary_remarks?: string | null;
  primary_voluntary_demographic?: string | null;
  secondary_voluntary_demographic?: string | null;
}

export type AsymmetryCategory =
  | "language_asymmetry"
  | "assertiveness_bias"
  | "unequal_scrutiny"
  | "evidence_asymmetry"
  | "evaluation_consistency";

export interface RubricEvidenceMappingItem {
  competency_key: string;
  requirement: string;
  primary_resume_excerpt: string;
  primary_transcript_excerpt: string;
  primary_transcript_timestamp?: string | null;
  primary_coverage: "strong" | "partial" | "missing";
  primary_evaluator_score?: number | null;
  primary_evaluator_remarks: string;
  secondary_resume_excerpt: string;
  secondary_transcript_excerpt: string;
  secondary_transcript_timestamp?: string | null;
  secondary_coverage: "strong" | "partial" | "missing";
  secondary_evaluator_score?: number | null;
  secondary_evaluator_remarks: string;
}

export interface AsymmetryFinding {
  category: AsymmetryCategory;
  label: string;
  status: "flagged" | "review" | "aligned";
  severity: "high" | "medium" | "low";
  linked_requirement?: string | null;
  primary_excerpt: string;
  secondary_excerpt: string;
  explanation: string;
  performance_vs_standard_note: string;
  recommended_investigation: string;
}

export interface RubricBreakdownItem {
  competency: string;
  primary_score: number | null;
  secondary_score: number | null;
  primary_assessed?: boolean;
  secondary_assessed?: boolean;
}

export interface ResumeMetricSummary {
  filename: string | null;
  years_experience: number;
  matched_skills: string[];
  word_count: number;
}

export interface ClarasTake {
  risk_level: "high" | "medium" | "low";
  headline: string;
  summary: string;
  gender_pattern_note: string | null;
  legitimate_differences_note: string;
  recommended_action: string;
  flagged_contrasts: string[];
}

export interface FullComparisonResponse {
  primary_interview_id: string;
  secondary_interview_id: string;
  primary_name: string;
  secondary_name: string;
  primary_interviewer?: string | null;
  secondary_interviewer?: string | null;
  interview_conditions_note?: string | null;
  role_title: string;
  rubric_version: number;
  rubric_breakdown: RubricBreakdownItem[];
  rubric_evidence_mapping?: RubricEvidenceMappingItem[];
  primary_resume: ResumeMetricSummary;
  secondary_resume: ResumeMetricSummary;
  asymmetry_findings: AsymmetryFinding[];
  claras_take: ClarasTake;
  demographic_data_provided: boolean;
  analysis_source: "groq" | "deterministic";
}

// ---------------------------------------------------------------------------
// Workforce CSV Data Intake Contracts
// ---------------------------------------------------------------------------

export type WorkforceDatasetType = "roster" | "compensation" | "progression";

export interface ValidationReport {
  is_valid: boolean;
  missing_required_columns: string[];
  duplicate_employee_ids: string[];
  invalid_dates: string[];
  inconsistent_currencies: string[];
  missing_values_count: number;
  unmatched_employee_ids: string[];
  warnings: string[];
}

export interface WorkforceImportSummary {
  id: string;
  dataset_type: WorkforceDatasetType;
  dataset_version: number;
  file_name: string;
  status: string;
  is_active: boolean;
  record_count: number;
  detected_columns: string[];
  column_mapping: Record<string, string>;
  validation_summary: ValidationReport;
  preview_rows: Array<Record<string, unknown>>;
  created_at: string;
}

export interface WorkforceImportListResponse {
  items: WorkforceImportSummary[];
  active_by_type: Record<string, WorkforceImportSummary | null>;
}

export interface WorkforceImportCommitRequest {
  column_mapping: Record<string, string>;
  replace_active?: boolean;
}

export interface WorkforceAnalyzeImportsResponse {
  joined_employees_count: number;
  unmatched_compensation_ids: string[];
  unmatched_progression_ids: string[];
  snapshot_period: string;
  active_datasets: string[];
  message: string;
}

// ---------------------------------------------------------------------------
// Full Workforce Equity & Historical Intelligence Contracts
// ---------------------------------------------------------------------------

export interface WorkforceImportMeta {
  file_name: string;
  dataset_type: string;
  dataset_version: number;
  imported_at: string;
  record_count: number;
  active_datasets: string[];
}

export interface FullDataCoverage {
  total_employees: number;
  filtered_employees: number;
  demographic_reported_count: number;
  demographic_coverage_pct: number;
  compensation_coverage_pct: number;
  progression_coverage_pct: number;
  unmatched_compensation_ids: string[];
  unmatched_progression_ids: string[];
}

export interface WorkforceDashboardKpis {
  total_workforce: number;
  womens_representation_pct: number | null;
  leadership_representation_pct: number | null;
  raw_gender_pay_gap_pct: number | null;
  adjusted_pay_gap_pct: number | null;
  promotion_rate_diff_pp: number | null;
  open_workforce_findings: number;
}

export interface VariableCompGroupMetric {
  demographic_group: string;
  headcount: number;
  sample_count: number;
  is_suppressed: boolean;
  small_cohort_warning: boolean;
  suppression_reason?: string | null;
  mean_base_salary?: number | null;
  mean_bonus?: number | null;
  mean_equity?: number | null;
  mean_total_compensation?: number | null;
  mean_compa_ratio?: number | null;
  bonus_share_pct?: number | null;
  equity_share_pct?: number | null;
}

export interface CompensationAnomalyItem {
  id: string;
  affected_group: string;
  cohort_label: string;
  observed_difference: string;
  comparison_baseline: string;
  sample_size: number;
  detection_method: string;
  why_investigate: string;
}

export interface CompensationIntelligenceSection {
  methodology_note: string;
  overall_by_gender: PayGapGroupMetric[];
  raw_pay_gap_pct: number | null;
  stratified_like_for_like_gap_pct: number | null;
  like_for_like_cells: LikeForLikeCellMetric[];
  variable_compensation: VariableCompGroupMetric[];
  compa_ratio_available: boolean;
  equity_comp_available: boolean;
  anomalies: CompensationAnomalyItem[];
}

export interface PipelineStageMetric {
  stage_key: string;
  stage_label: string;
  total_headcount: number;
  reported_headcount: number;
  women_count: number;
  women_share_pct: number | null;
  men_share_pct: number | null;
  is_suppressed: boolean;
  drop_off_pp_from_prev: number | null;
}

export interface LeadershipRepresentationSection {
  pipeline_stages: PipelineStageMetric[];
  largest_drop_off_transition: string | null;
  largest_drop_off_pp: number | null;
  by_department: DimensionRepresentationRow[];
  by_job_family: DimensionRepresentationRow[];
  by_level: LevelRepresentationRow[];
  occupational_segregation_notes: string[];
}

export interface PromotionVelocityGroupMetric {
  demographic_group: string;
  headcount: number;
  promoted_count: number;
  promotion_rate_pct: number | null;
  avg_time_in_grade_years: number | null;
  median_time_in_grade_years: number | null;
  avg_time_between_promotions_years: number | null;
  is_suppressed: boolean;
  suppression_reason?: string | null;
}

export interface BrokenRungSummary {
  ic_to_manager_women_rate_pct: number | null;
  ic_to_manager_men_rate_pct: number | null;
  gap_pp: number | null;
  ic_women_count: number;
  ic_men_count: number;
  is_suppressed: boolean;
  summary_note: string;
}

export interface PerformancePromotionRow {
  performance_rating: string;
  women_count: number;
  women_promoted: number;
  women_rate_pct: number | null;
  men_count: number;
  men_promoted: number;
  men_rate_pct: number | null;
  gap_pp: number | null;
  is_suppressed: boolean;
}

export interface LevelPromotionMetric {
  dimension_value: string;
  total_count: number;
  promoted_count: number;
  women_rate_pct: number | null;
  men_rate_pct: number | null;
  is_suppressed: boolean;
}

export interface ApplicationOutcomeMetric {
  outcome: string;
  women_count: number;
  men_count: number;
  total_count: number;
}

export interface PromotionProgressionSection {
  velocity_available: boolean;
  retention_available?: boolean;
  velocity_by_gender: PromotionVelocityGroupMetric[];
  broken_rung: BrokenRungSummary;
  performance_to_promotion: PerformancePromotionRow[];
  by_level: LevelPromotionMetric[];
  by_department: LevelPromotionMetric[];
  application_outcomes: ApplicationOutcomeMetric[];
  retention_and_attrition: ProgressionRetentionMetric[];
  attrition_before_promotion_note: string;
}

export interface HistoricalPeriodPoint {
  period: string;
  total_headcount: number;
  women_rep_pct: number | null;
  women_leadership_pct: number | null;
  raw_pay_gap_pct: number | null;
  like_for_like_pay_gap_pct: number | null;
  promotion_rate_women_pct: number | null;
  promotion_rate_men_pct: number | null;
  avg_time_in_grade_years: number | null;
  is_suppressed: boolean;
}

export interface HistoricalTrendsSection {
  has_sufficient_history: boolean;
  period_count: number;
  limitation_notice: string | null;
  data_sources_used: string[];
  series: HistoricalPeriodPoint[];
}

export interface ExpandedWorkforceFinding {
  id: string;
  category: string;
  title: string;
  severity: "high" | "medium" | "low";
  affected_cohort: string;
  actual_metric: string;
  baseline: string;
  sample_size: number;
  evidence: string[];
  recommended_investigation: string;
  section_anchor: string;
}

export interface FullWorkforceIntelligenceResponse {
  is_synthetic: boolean;
  synthetic_notice: string;
  descriptive_disclaimer: string;
  min_cohort_size: number;
  filters: WorkforceFilterState;
  available_filters: WorkforceAvailableFilters;
  available_locations: string[];
  last_successful_import: WorkforceImportMeta | null;
  data_coverage: FullDataCoverage;
  kpis: WorkforceDashboardKpis;
  compensation_intelligence: CompensationIntelligenceSection;
  leadership_representation: LeadershipRepresentationSection;
  promotion_progression: PromotionProgressionSection;
  historical_trends: HistoricalTrendsSection;
  hiring_funnel: HiringFunnelGroupMetric[];
  findings: ExpandedWorkforceFinding[];
  clara_executive_summary: string;
}

// ---------------------------------------------------------------------------
// Unified Interview Intake, Suggested Comparisons & Signed Attachments
// ---------------------------------------------------------------------------

export interface SignedAssetUrlResponse {
  interview_id?: string;
  asset_type?: string;
  attached: boolean;
  storage_path?: string | null;
  signed_url: string | null;
  source?: string;
}

export interface UnifiedIntakeResponse {
  match_status: "matched" | "created" | "ambiguous";
  candidate: CandidateSummary;
  interview: InterviewDetailResponse;
  attachments: Record<string, SignedAssetUrlResponse>;
  extracted_evaluation?: {
    evaluator_name?: string;
    comments?: string;
    scores_count?: number;
  } | null;
}

export interface BulkScorecardErrorItem {
  row_number: number;
  candidate_code?: string | null;
  display_name?: string | null;
  field: string;
  error: string;
}

export interface BulkScorecardImportResponse {
  role_id: string;
  dry_run: boolean;
  created_count: number;
  updated_count: number;
  skipped_count: number;
  errors: BulkScorecardErrorItem[];
  interviews: InterviewDetailResponse[];
}

export interface SuggestedComparisonItem {
  role_id: string;
  role_title: string;
  rubric_version: number;
  primary_interview_id: string;
  secondary_interview_id: string;
  primary_candidate_name: string;
  secondary_candidate_name: string;
  pairing_reason: string;
  comparability_score: number;
  already_compared: boolean;
}

export interface SuggestedComparisonsResponse {
  suggestions: SuggestedComparisonItem[];
  total: number;
}

export interface NorthstarSeedResponse {
  status: string;
  role_id: string;
  role_title: string;
  candidates_seeded: number;
  interviews_seeded: number;
}
