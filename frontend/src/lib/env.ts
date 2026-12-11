const DEFAULT_API_BASE_URL = "http://localhost:8000";

function normalizeBaseUrl(rawUrl: string | undefined): string {
  const trimmed = rawUrl?.trim();
  if (!trimmed) {
    return DEFAULT_API_BASE_URL;
  }
  return trimmed.replace(/\/+$/, "");
}

function parseDemoMode(rawValue: string | undefined): boolean {
  if (rawValue === undefined || rawValue.trim() === "") {
    return true;
  }
  return rawValue.trim().toLowerCase() !== "false";
}

export interface FrontendEnvironment {
  readonly apiBaseUrl: string;
  readonly demoMode: boolean;
  readonly tenantName: string;
}

export const frontendEnv: FrontendEnvironment = {
  apiBaseUrl: normalizeBaseUrl(process.env.NEXT_PUBLIC_API_BASE_URL),
  demoMode: parseDemoMode(process.env.NEXT_PUBLIC_DEMO_MODE),
  tenantName: "Northstar Technologies",
};
