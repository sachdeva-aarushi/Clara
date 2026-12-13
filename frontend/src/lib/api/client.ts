import { frontendEnv } from "@/lib/env";
import type {
  ApiErrorDetails,
  ApiErrorEnvelope,
  AssistantChatRequest,
  AssistantChatResponse,
  BulkScorecardImportResponse,
  CandidateExplanationResponse,
  CompareEvaluationsRequest,
  DecisionRecordCreateRequest,
  DecisionRecordDetailResponse,
  DecisionRecordDraftUpdateRequest,
  DecisionRecordListResponse,
  DecisionRecordSignOffRequest,
  DecisionRecordStatus,
  EvaluationComparisonResponse,
  FindingListResponse,
  FindingResponse,
  FindingReviewRequest,
  FindingReviewStatus,
  FindingSeverity,
  FullComparisonRequest,
  FullComparisonResponse,
  HealthResponse,
  HeroDemoResponse,
  HiringOperationsOverviewResponse,
  InterviewArchiveRequest,
  InterviewCreateRequest,
  InterviewDeleteResponse,
  InterviewDetailResponse,
  InterviewListResponse,
  InterviewMetadataUpdateRequest,
  NorthstarSeedResponse,
  NotificationListResponse,
  PayGapAnalyticsResponse,
  RepresentationAnalyticsResponse,
  ResumeExtractResponse,
  RoleApproveRequest,
  RoleAuditRequest,
  RoleDetailResponse,
  RoleDraftSaveRequest,
  RoleListResponse,
  RoleReviseRequest,
  RoleWorkspaceResponse,
  SignedAssetUrlResponse,
  SuggestedComparisonsResponse,
  TranscriptUpdateRequest,
  UnifiedIntakeResponse,
  FullWorkforceIntelligenceResponse,
  WorkforceAnalyticsRequest,
  WorkforceExplainResponse,
  WorkforceIntelligenceResponse,
  WorkforceAnalyzeImportsResponse,
  WorkforceDatasetType,
  WorkforceImportCommitRequest,
  WorkforceImportListResponse,
  WorkforceImportSummary,
} from "@/types/api";

export class ApiClientError extends Error {
  readonly status: number | null;
  readonly code: string;
  readonly details: ApiErrorDetails;
  readonly isNetworkError: boolean;

  constructor(params: {
    message: string;
    code: string;
    status?: number | null;
    details?: ApiErrorDetails;
    isNetworkError?: boolean;
  }) {
    super(params.message);
    this.name = "ApiClientError";
    this.status = params.status ?? null;
    this.code = params.code;
    this.details = params.details ?? null;
    this.isNetworkError = params.isNetworkError ?? false;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidDetails(value: unknown): value is ApiErrorDetails {
  return value === null || isRecord(value) || Array.isArray(value);
}

function isApiErrorEnvelope(value: unknown): value is ApiErrorEnvelope {
  if (!isRecord(value) || !isRecord(value.error)) {
    return false;
  }
  const { code, message, details } = value.error;
  return (
    typeof code === "string" &&
    typeof message === "string" &&
    (details === undefined || isValidDetails(details))
  );
}

function buildApiUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${frontendEnv.apiBaseUrl}${normalizedPath}`;
}

export async function apiRequest<T>(
  path: string,
  init?: RequestInit
): Promise<T> {
  const url = buildApiUrl(path);
  const headers = new Headers(init?.headers);

  if (!headers.has("Accept")) {
    headers.set("Accept", "application/json");
  }

  const hasJsonBody =
    init?.body !== undefined &&
    init.body !== null &&
    !(typeof FormData !== "undefined" && init.body instanceof FormData);

  if (hasJsonBody && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers,
    });
  } catch (error) {
    const detailMessage =
      error instanceof Error && error.message
        ? error.message
        : "Unable to reach the Clara backend service.";
    throw new ApiClientError({
      code: "NETWORK_ERROR",
      message: `Backend service unavailable at ${frontendEnv.apiBaseUrl}.`,
      status: null,
      details: { reason: detailMessage },
      isNetworkError: true,
    });
  }

  let parsedBody: unknown = null;
  let hasParseError = false;
  const contentType = response.headers.get("content-type") ?? "";

  if (response.status !== 204) {
    const rawText = await response.text();
    if (rawText.trim().length > 0) {
      if (contentType.includes("application/json") || rawText.trim().startsWith("{") || rawText.trim().startsWith("[")) {
        try {
          parsedBody = JSON.parse(rawText) as unknown;
        } catch {
          hasParseError = true;
        }
      } else {
        hasParseError = true;
      }
    }
  }

  if (!response.ok) {
    if (isApiErrorEnvelope(parsedBody)) {
      throw new ApiClientError({
        code: parsedBody.error.code,
        message: parsedBody.error.message,
        status: response.status,
        details: parsedBody.error.details ?? null,
      });
    }

    throw new ApiClientError({
      code: "HTTP_ERROR",
      message: `Request failed with status ${response.status}.`,
      status: response.status,
      details: null,
    });
  }

  if (hasParseError || parsedBody === null) {
    throw new ApiClientError({
      code: "INVALID_RESPONSE",
      message: "Backend returned an invalid or empty JSON response.",
      status: response.status,
      details: null,
    });
  }

  return parsedBody as T;
}

export async function getHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return apiRequest<HealthResponse>("/api/health", {
    method: "GET",
    cache: "no-store",
    signal,
  });
}

export async function getOverview(
  params?: { department?: string | null },
  signal?: AbortSignal
): Promise<HiringOperationsOverviewResponse> {
  const search = new URLSearchParams();
  if (params?.department) search.set("department", params.department);
  const query = search.toString();
  const path = query ? `/api/overview?${query}` : "/api/overview";
  return apiRequest<HiringOperationsOverviewResponse>(path, {
    method: "GET",
    cache: "no-store",
    signal,
  });
}

export async function listRoles(signal?: AbortSignal): Promise<RoleListResponse> {
  return apiRequest<RoleListResponse>("/api/roles", {
    method: "GET",
    cache: "no-store",
    signal,
  });
}

export async function getRole(
  roleId: string,
  signal?: AbortSignal
): Promise<RoleDetailResponse> {
  return apiRequest<RoleDetailResponse>(`/api/roles/${encodeURIComponent(roleId)}`, {
    method: "GET",
    cache: "no-store",
    signal,
  });
}

export async function auditRole(
  payload: RoleAuditRequest
): Promise<RoleDetailResponse> {
  if (payload.file) {
    const formData = new FormData();
    formData.append("title", payload.title);
    formData.append("role_family", payload.role_family);
    formData.append("seniority", payload.seniority);
    if (payload.job_description) {
      formData.append("job_description", payload.job_description);
    }
    formData.append("file", payload.file);

    return apiRequest<RoleDetailResponse>("/api/roles/audit", {
      method: "POST",
      body: formData,
    });
  }

  return apiRequest<RoleDetailResponse>("/api/roles/audit", {
    method: "POST",
    body: JSON.stringify({
      title: payload.title,
      role_family: payload.role_family,
      seniority: payload.seniority,
      job_description: payload.job_description ?? "",
    }),
  });
}

export async function approveRole(
  roleId: string,
  payload: RoleApproveRequest
): Promise<RoleDetailResponse> {
  return apiRequest<RoleDetailResponse>(
    `/api/roles/${encodeURIComponent(roleId)}/approve`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export async function getRoleWorkspace(
  signal?: AbortSignal
): Promise<RoleWorkspaceResponse> {
  return apiRequest<RoleWorkspaceResponse>("/api/roles/workspace", {
    method: "GET",
    cache: "no-store",
    signal,
  });
}

export async function saveRoleDraft(
  roleId: string,
  payload: RoleDraftSaveRequest
): Promise<RoleDetailResponse> {
  return apiRequest<RoleDetailResponse>(
    `/api/roles/${encodeURIComponent(roleId)}/draft`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export async function regenerateRoleAudit(
  roleId: string
): Promise<RoleDetailResponse> {
  return apiRequest<RoleDetailResponse>(
    `/api/roles/${encodeURIComponent(roleId)}/regenerate`,
    {
      method: "POST",
    }
  );
}

export async function reviewFinding(
  findingId: string,
  payload: FindingReviewRequest
): Promise<FindingResponse> {
  return apiRequest<FindingResponse>(
    `/api/findings/${encodeURIComponent(findingId)}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    }
  );
}

export interface ListFindingsParams {
  role_id?: string;
  interview_id?: string;
  comparison_id?: string;
  stage?: string;
  review_status?: FindingReviewStatus;
  severity?: FindingSeverity;
}

export async function listFindings(
  params?: ListFindingsParams,
  signal?: AbortSignal
): Promise<FindingListResponse> {
  const search = new URLSearchParams();
  if (params?.role_id) search.set("role_id", params.role_id);
  if (params?.interview_id) search.set("interview_id", params.interview_id);
  if (params?.comparison_id) search.set("comparison_id", params.comparison_id);
  if (params?.stage) search.set("stage", params.stage);
  if (params?.review_status) search.set("review_status", params.review_status);
  if (params?.severity) search.set("severity", params.severity);

  const query = search.toString();
  const path = query ? `/api/findings?${query}` : "/api/findings";
  return apiRequest<FindingListResponse>(path, {
    method: "GET",
    cache: "no-store",
    signal,
  });
}

export interface ListInterviewsParams {
  role_id?: string;
  candidate_id?: string;
  include_archived?: boolean;
}

export async function listInterviews(
  params?: ListInterviewsParams,
  signal?: AbortSignal
): Promise<InterviewListResponse> {
  const search = new URLSearchParams();
  if (params?.role_id) search.set("role_id", params.role_id);
  if (params?.candidate_id) search.set("candidate_id", params.candidate_id);
  if (params?.include_archived) search.set("include_archived", "true");

  const query = search.toString();
  const path = query ? `/api/interviews?${query}` : "/api/interviews";
  return apiRequest<InterviewListResponse>(path, {
    method: "GET",
    cache: "no-store",
    signal,
  });
}

export async function createInterview(
  payload: InterviewCreateRequest
): Promise<InterviewDetailResponse> {
  return apiRequest<InterviewDetailResponse>("/api/interviews", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function loadHeroDemo(payload?: {
  role_id?: string | null;
}): Promise<HeroDemoResponse> {
  return apiRequest<HeroDemoResponse>("/api/interviews/hero-demo", {
    method: "POST",
    body: JSON.stringify(payload ?? {}),
  });
}

export async function transcribeInterview(
  interviewId: string,
  payload?: { use_reference_fallback?: boolean }
): Promise<InterviewDetailResponse> {
  return apiRequest<InterviewDetailResponse>(
    `/api/interviews/${encodeURIComponent(interviewId)}/transcribe`,
    {
      method: "POST",
      body: JSON.stringify(payload ?? { use_reference_fallback: true }),
    }
  );
}

export async function updateInterviewTranscript(
  interviewId: string,
  payload: TranscriptUpdateRequest
): Promise<InterviewDetailResponse> {
  return apiRequest<InterviewDetailResponse>(
    `/api/interviews/${encodeURIComponent(interviewId)}/transcript`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    }
  );
}

export async function analyzeInterview(
  interviewId: string
): Promise<InterviewDetailResponse> {
  return apiRequest<InterviewDetailResponse>(
    `/api/interviews/${encodeURIComponent(interviewId)}/analyze`,
    {
      method: "POST",
    }
  );
}

export async function compareEvaluations(
  payload: CompareEvaluationsRequest
): Promise<EvaluationComparisonResponse> {
  return apiRequest<EvaluationComparisonResponse>("/api/evaluations/compare", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export interface ListDecisionRecordsParams {
  role_id?: string;
  interview_id?: string;
  candidate_id?: string;
  status?: DecisionRecordStatus;
}

export async function listDecisionRecords(
  params?: ListDecisionRecordsParams,
  signal?: AbortSignal
): Promise<DecisionRecordListResponse> {
  const search = new URLSearchParams();
  if (params?.role_id) search.set("role_id", params.role_id);
  if (params?.interview_id) search.set("interview_id", params.interview_id);
  if (params?.candidate_id) search.set("candidate_id", params.candidate_id);
  if (params?.status) search.set("status", params.status);

  const query = search.toString();
  const path = query ? `/api/decision-records?${query}` : "/api/decision-records";
  return apiRequest<DecisionRecordListResponse>(path, {
    method: "GET",
    cache: "no-store",
    signal,
  });
}

export async function createDecisionRecord(
  payload: DecisionRecordCreateRequest
): Promise<DecisionRecordDetailResponse> {
  return apiRequest<DecisionRecordDetailResponse>("/api/decision-records", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function getDecisionRecord(
  recordId: string,
  signal?: AbortSignal
): Promise<DecisionRecordDetailResponse> {
  return apiRequest<DecisionRecordDetailResponse>(
    `/api/decision-records/${encodeURIComponent(recordId)}`,
    {
      method: "GET",
      cache: "no-store",
      signal,
    }
  );
}

export async function signOffDecisionRecord(
  recordId: string,
  payload: DecisionRecordSignOffRequest
): Promise<DecisionRecordDetailResponse> {
  return apiRequest<DecisionRecordDetailResponse>(
    `/api/decision-records/${encodeURIComponent(recordId)}/sign-off`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export async function getWorkforcePayGap(
  payload?: WorkforceAnalyticsRequest,
  signal?: AbortSignal
): Promise<PayGapAnalyticsResponse> {
  return apiRequest<PayGapAnalyticsResponse>("/api/workforce/pay-gap", {
    method: "POST",
    body: JSON.stringify(payload ?? {}),
    signal,
  });
}

export async function getWorkforceRepresentation(
  payload?: WorkforceAnalyticsRequest,
  signal?: AbortSignal
): Promise<RepresentationAnalyticsResponse> {
  return apiRequest<RepresentationAnalyticsResponse>(
    "/api/workforce/representation",
    {
      method: "POST",
      body: JSON.stringify(payload ?? {}),
      signal,
    }
  );
}

export async function explainWorkforceAnalytics(
  payload?: WorkforceAnalyticsRequest
): Promise<WorkforceExplainResponse> {
  return apiRequest<WorkforceExplainResponse>("/api/workforce/explain", {
    method: "POST",
    body: JSON.stringify(payload ?? {}),
  });
}

export async function getWorkforceIntelligence(
  payload?: WorkforceAnalyticsRequest,
  signal?: AbortSignal
): Promise<WorkforceIntelligenceResponse> {
  return apiRequest<WorkforceIntelligenceResponse>(
    "/api/workforce/intelligence",
    {
      method: "POST",
      body: JSON.stringify(payload ?? {}),
      signal,
    }
  );
}

export async function getFullWorkforceIntelligence(
  payload?: WorkforceAnalyticsRequest,
  signal?: AbortSignal
): Promise<FullWorkforceIntelligenceResponse> {
  return apiRequest<FullWorkforceIntelligenceResponse>(
    "/api/workforce/full-intelligence",
    {
      method: "POST",
      body: JSON.stringify(payload ?? {}),
      signal,
    }
  );
}

export async function uploadInterviewAudio(
  interviewId: string,
  file: File
): Promise<InterviewDetailResponse> {
  const formData = new FormData();
  formData.append("file", file);
  return apiRequest<InterviewDetailResponse>(
    `/api/interviews/${encodeURIComponent(interviewId)}/audio`,
    {
      method: "POST",
      body: formData,
    }
  );
}

export async function transcribeInterviewAudio(
  interviewId: string
): Promise<InterviewDetailResponse> {
  return apiRequest<InterviewDetailResponse>(
    `/api/interviews/${encodeURIComponent(interviewId)}/transcribe-audio`,
    {
      method: "POST",
    }
  );
}

export async function updateInterviewMetadata(
  interviewId: string,
  payload: InterviewMetadataUpdateRequest
): Promise<InterviewDetailResponse> {
  return apiRequest<InterviewDetailResponse>(
    `/api/interviews/${encodeURIComponent(interviewId)}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    }
  );
}

export async function archiveInterview(
  interviewId: string,
  payload: InterviewArchiveRequest
): Promise<InterviewDetailResponse> {
  return apiRequest<InterviewDetailResponse>(
    `/api/interviews/${encodeURIComponent(interviewId)}/archive`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export async function deleteInterview(
  interviewId: string
): Promise<InterviewDeleteResponse> {
  return apiRequest<InterviewDeleteResponse>(
    `/api/interviews/${encodeURIComponent(interviewId)}`,
    {
      method: "DELETE",
    }
  );
}

export async function chatWithClara(
  payload: AssistantChatRequest
): Promise<AssistantChatResponse> {
  return apiRequest<AssistantChatResponse>("/api/assistant/chat", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function uploadInterviewResume(
  interviewId: string,
  file: File
): Promise<InterviewDetailResponse> {
  const formData = new FormData();
  formData.append("file", file);
  return apiRequest<InterviewDetailResponse>(
    `/api/interviews/${encodeURIComponent(interviewId)}/resume`,
    {
      method: "POST",
      body: formData,
    }
  );
}

export async function listNotifications(
  signal?: AbortSignal
): Promise<NotificationListResponse> {
  return apiRequest<NotificationListResponse>("/api/notifications", {
    method: "GET",
    cache: "no-store",
    signal,
  });
}

export async function extractResume(
  file: File
): Promise<ResumeExtractResponse> {
  const formData = new FormData();
  formData.append("file", file);
  return apiRequest<ResumeExtractResponse>("/api/evaluations/extract-resume", {
    method: "POST",
    body: formData,
  });
}

export async function compareCandidatesFull(
  payload: FullComparisonRequest
): Promise<FullComparisonResponse> {
  return apiRequest<FullComparisonResponse>(
    "/api/evaluations/compare-candidates-full",
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export async function listWorkforceImports(
  signal?: AbortSignal
): Promise<WorkforceImportListResponse> {
  return apiRequest<WorkforceImportListResponse>("/api/workforce/imports", {
    method: "GET",
    cache: "no-store",
    signal,
  });
}

export async function previewWorkforceImport(
  datasetType: WorkforceDatasetType,
  file: File
): Promise<WorkforceImportSummary> {
  const formData = new FormData();
  formData.append("dataset_type", datasetType);
  formData.append("file", file);
  return apiRequest<WorkforceImportSummary>("/api/workforce/imports/preview", {
    method: "POST",
    body: formData,
  });
}

export async function commitWorkforceImport(
  importId: string,
  payload: WorkforceImportCommitRequest
): Promise<WorkforceImportSummary> {
  return apiRequest<WorkforceImportSummary>(
    `/api/workforce/imports/${encodeURIComponent(importId)}/commit`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export async function archiveWorkforceImport(
  importId: string
): Promise<WorkforceImportSummary> {
  return apiRequest<WorkforceImportSummary>(
    `/api/workforce/imports/${encodeURIComponent(importId)}/archive`,
    {
      method: "POST",
    }
  );
}

export async function deleteWorkforceImport(
  importId: string
): Promise<{ deleted_id: string }> {
  return apiRequest<{ deleted_id: string }>(
    `/api/workforce/imports/${encodeURIComponent(importId)}`,
    {
      method: "DELETE",
    }
  );
}

export async function analyzeWorkforceImports(): Promise<WorkforceAnalyzeImportsResponse> {
  return apiRequest<WorkforceAnalyzeImportsResponse>(
    "/api/workforce/imports/analyze",
    {
      method: "POST",
    }
  );
}

export function getRoleExportUrl(
  roleId: string,
  format: "pdf" | "docx"
): string {
  return `${frontendEnv.apiBaseUrl}/api/roles/${encodeURIComponent(roleId)}/export?format=${format}`;
}

export async function archiveRole(
  roleId: string
): Promise<{ id: string; status: string }> {
  return apiRequest<{ id: string; status: string }>(
    `/api/roles/${encodeURIComponent(roleId)}/archive`,
    {
      method: "POST",
    }
  );
}

export async function deleteRole(
  roleId: string
): Promise<{ deleted_id: string }> {
  return apiRequest<{ deleted_id: string }>(
    `/api/roles/${encodeURIComponent(roleId)}`,
    {
      method: "DELETE",
    }
  );
}

export async function reviseRole(
  roleId: string,
  payload: RoleReviseRequest
): Promise<RoleDetailResponse> {
  return apiRequest<RoleDetailResponse>(
    `/api/roles/${encodeURIComponent(roleId)}/revise`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export async function saveDecisionReviewDraft(
  recordId: string,
  payload: DecisionRecordDraftUpdateRequest
): Promise<DecisionRecordDetailResponse> {
  return apiRequest<DecisionRecordDetailResponse>(
    `/api/decision-records/${encodeURIComponent(recordId)}/review-draft`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export async function getGatedCandidateExplanation(
  recordId: string,
  signal?: AbortSignal
): Promise<CandidateExplanationResponse> {
  return apiRequest<CandidateExplanationResponse>(
    `/api/decision-records/${encodeURIComponent(recordId)}/candidate-explanation`,
    {
      method: "GET",
      cache: "no-store",
      signal,
    }
  );
}

export async function unifiedInterviewIntake(
  formData: FormData
): Promise<UnifiedIntakeResponse> {
  return apiRequest<UnifiedIntakeResponse>("/api/interviews/intake", {
    method: "POST",
    body: formData,
  });
}

export function getScorecardTemplateUrl(
  roleId: string,
  format: "csv" | "xlsx" = "csv"
): string {
  return `${frontendEnv.apiBaseUrl}/api/interviews/intake/scorecard-template?role_id=${encodeURIComponent(roleId)}&format=${format}`;
}

export async function bulkScorecardImport(
  formData: FormData
): Promise<BulkScorecardImportResponse> {
  return apiRequest<BulkScorecardImportResponse>(
    "/api/interviews/intake/bulk-scorecard",
    {
      method: "POST",
      body: formData,
    }
  );
}

export async function getSuggestedComparisons(
  roleId?: string,
  limit = 10,
  signal?: AbortSignal
): Promise<SuggestedComparisonsResponse> {
  const params = new URLSearchParams({ limit: String(limit) });
  if (roleId) params.set("role_id", roleId);
  return apiRequest<SuggestedComparisonsResponse>(
    `/api/evaluations/suggested-comparisons?${params.toString()}`,
    {
      method: "GET",
      cache: "no-store",
      signal,
    }
  );
}

export async function seedNorthstarInterviews(
  reset = false
): Promise<NorthstarSeedResponse> {
  return apiRequest<NorthstarSeedResponse>(
    `/api/interviews/northstar-seed?reset=${reset ? "true" : "false"}`,
    {
      method: "POST",
    }
  );
}

export async function getSignedAssetUrl(
  interviewId: string,
  assetType: "audio" | "resume" | "feedback_report",
  signal?: AbortSignal
): Promise<SignedAssetUrlResponse> {
  return apiRequest<SignedAssetUrlResponse>(
    `/api/interviews/${encodeURIComponent(interviewId)}/attachments/${assetType}/signed-url`,
    {
      method: "GET",
      cache: "no-store",
      signal,
    }
  );
}
