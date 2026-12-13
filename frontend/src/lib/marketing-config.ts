/**
 * Marketing site configuration.
 *
 * WORKSPACE_URL is the single place that decides where "Open Workspace" goes.
 * In the Clara repository the workspace overview lives at "/overview" (with
 * stage routes /role-integrity, /evaluation-integrity, /decision-records,
 * /workforce-equity). To point at a different deployment, set
 * NEXT_PUBLIC_WORKSPACE_URL (e.g. https://app.example.com) in .env.local.
 */
export const WORKSPACE_URL: string =
  process.env.NEXT_PUBLIC_WORKSPACE_URL?.trim() || "/overview";

/** Builds a link to a workspace stage route, honouring WORKSPACE_URL. */
export function workspaceHref(path: string): string {
  if (WORKSPACE_URL === "/" || WORKSPACE_URL === "/overview") return path;
  return `${WORKSPACE_URL.replace(/\/$/, "")}${path}`;
}

export const WORKSPACE_ROUTES = {
  roleIntegrity: "/role-integrity",
  evaluationIntegrity: "/evaluation-integrity",
  decisionRecords: "/decision-records",
  workforceEquity: "/workforce-equity",
} as const;

export const NAV_LINKS = [
  { label: "The Problem", href: "#problem" },
  { label: "Platform", href: "#platform" },
  { label: "How It Works", href: "#how-it-works" },
  { label: "Workforce Equity", href: "#workforce-equity" },
  { label: "FAQ", href: "#faq" },
] as const;
