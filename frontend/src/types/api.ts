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
