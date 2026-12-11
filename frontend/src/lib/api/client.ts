import { frontendEnv } from "@/lib/env";
import type {
  ApiErrorDetails,
  ApiErrorEnvelope,
  FindingResponse,
  FindingReviewRequest,
  HealthResponse,
  RoleApproveRequest,
  RoleAuditRequest,
  RoleDetailResponse,
  RoleListResponse,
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
