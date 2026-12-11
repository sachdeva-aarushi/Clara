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
  | "weakly_justified";
export type FindingSeverity = "low" | "medium" | "high";
export type FindingReviewStatus =
  | "open"
  | "accepted"
  | "dismissed"
  | "needs_more_evidence";
export type RoleStatus = "draft_audited" | "approved";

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

export interface FindingResponse {
  id: string;
  role_id: string | null;
  stage: string;
  category: FindingCategory;
  severity: FindingSeverity;
  source_type: string;
  source_record_id: string;
  excerpt: string;
  char_start: number;
  char_end: number;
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
