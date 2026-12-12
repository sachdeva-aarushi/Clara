"use client";

import Link from "next/link";
import { useState } from "react";
import { EmptyState, StatusBadge } from "@/components/shared";
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  ClipboardCheckIcon,
  FileCheckIcon,
  FileTextIcon,
  ShieldCheckIcon,
} from "@/components/shared/icons";
import type { IntegrityAlertItem, RecentActivityItem } from "@/types/api";

interface IntegrityAndActivitySectionProps {
  findings: IntegrityAlertItem[];
  recentActivity: RecentActivityItem[];
}

function formatDateTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getSeverityBadge(severity: IntegrityAlertItem["severity"]) {
  if (severity === "high") return "critical" as const;
  if (severity === "medium") return "warning" as const;
  return "neutral" as const;
}

function getReviewStatusBadge(status: string) {
  if (status === "accepted") return "teal" as const;
  if (status === "dismissed") return "neutral" as const;
  if (status === "needs_more_evidence") return "warning" as const;
  return "navy" as const;
}

function getActivityIcon(category: RecentActivityItem["category"]) {
  if (category === "jd_audit") return FileCheckIcon;
  if (category === "interview") return ClipboardCheckIcon;
  if (category === "finding_review") return AlertTriangleIcon;
  if (category === "decision_record") return FileTextIcon;
  return ShieldCheckIcon;
}

export function IntegrityAndActivitySection({
  findings,
  recentActivity,
}: IntegrityAndActivitySectionProps) {
  const [findingFilter, setFindingFilter] = useState<"all" | "open" | "high">(
    "all"
  );

  const visibleFindings = findings.filter((item) => {
    if (findingFilter === "open") return item.review_status === "open";
    if (findingFilter === "high") return item.severity === "high";
    return true;
  });

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
      {/* Integrity Monitoring */}
      <section
        aria-labelledby="integrity-monitoring-heading"
        className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-5 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id="integrity-monitoring-heading"
              className="font-serif text-lg font-normal text-[#0F172A]"
            >
              Integrity Monitoring
            </h2>
            <p className="mt-0.5 text-xs text-[#526987]">
              Evidence-linked criteria, evaluation, and consistency alerts requiring human review
            </p>
          </div>

          <div className="inline-flex rounded-md border border-[#CBD5E1] bg-[#F8FAFC] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setFindingFilter("all")}
              className={`rounded px-2.5 py-1 font-medium transition-colors ${
                findingFilter === "all"
                  ? "bg-[#183B63] text-white"
                  : "text-[#526987] hover:text-[#0F172A]"
              }`}
            >
              All ({findings.length})
            </button>
            <button
              type="button"
              onClick={() => setFindingFilter("open")}
              className={`rounded px-2.5 py-1 font-medium transition-colors ${
                findingFilter === "open"
                  ? "bg-[#183B63] text-white"
                  : "text-[#526987] hover:text-[#0F172A]"
              }`}
            >
              Open ({findings.filter((f) => f.review_status === "open").length})
            </button>
            <button
              type="button"
              onClick={() => setFindingFilter("high")}
              className={`rounded px-2.5 py-1 font-medium transition-colors ${
                findingFilter === "high"
                  ? "bg-[#183B63] text-white"
                  : "text-[#526987] hover:text-[#0F172A]"
              }`}
            >
              High ({findings.filter((f) => f.severity === "high").length})
            </button>
          </div>
        </div>

        {visibleFindings.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No integrity findings in this view"
              description={
                findings.length === 0
                  ? "Run a job description audit in Role Integrity or compare candidate evaluations in Evaluation Integrity to surface evidence-linked findings."
                  : "No findings match the selected severity or status filter."
              }
              actions={[
                {
                  label: "Open Evaluation Integrity",
                  href: "/evaluation-integrity",
                  variant: "primary",
                },
              ]}
            />
          </div>
        ) : (
          <ul className="mt-4 space-y-2.5">
            {visibleFindings.slice(0, 6).map((item) => (
              <li
                key={item.finding_id}
                className="rounded-md border border-[#CBD5E1] bg-[#F8FAFC] p-3.5 transition-colors hover:border-[#183B63]"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge
                      variant={getSeverityBadge(item.severity)}
                      label={item.severity.toUpperCase()}
                      showDot
                    />
                    <StatusBadge variant="navy" label={item.stage_label} />
                    <StatusBadge
                      variant={getReviewStatusBadge(item.review_status)}
                      label={item.review_status.replaceAll("_", " ")}
                    />
                  </div>
                  <span className="text-[11px] text-[#526987]">
                    {formatDateTime(item.created_at)}
                  </span>
                </div>

                <p className="mt-2 line-clamp-2 text-xs leading-5 text-[#0F172A]">
                  {item.description}
                </p>

                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[#526987]">
                    Category: {item.category.replaceAll("_", " ")}
                  </span>
                  <Link
                    href={item.target_href}
                    className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 py-1 text-xs font-medium text-[#183B63] hover:border-[#183B63]"
                  >
                    <span>View Finding</span>
                    <ArrowRightIcon className="h-3 w-3" />
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Recent Activity */}
      <section
        aria-labelledby="recent-activity-heading"
        className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-5 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id="recent-activity-heading"
              className="font-serif text-lg font-normal text-[#0F172A]"
            >
              Recent Activity
            </h2>
            <p className="mt-0.5 text-xs text-[#526987]">
              Audited job descriptions, completed interviews, reviewed findings, and decision records
            </p>
          </div>
          <Link
            href="/decision-records"
            className="inline-flex items-center gap-1 text-xs font-medium text-[#183B63] hover:text-[#152F4D]"
          >
            <span>Decision Records</span>
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </Link>
        </div>

        {recentActivity.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No recent hiring operations recorded"
              description="Activity appears automatically as job descriptions are audited, interviews are reviewed, findings are resolved, and decision records are signed off."
            />
          </div>
        ) : (
          <ol className="mt-4 divide-y divide-[#E2E8F0]">
            {recentActivity.map((event) => {
              const Icon = getActivityIcon(event.category);
              return (
                <li
                  key={event.event_id}
                  className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded border border-[#CBD5E1] bg-[#F8FAFC] text-[#183B63]">
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0">
                      <Link
                        href={event.target_href}
                        className="text-sm font-medium text-[#0F172A] hover:text-[#183B63] hover:underline"
                      >
                        {event.title}
                      </Link>
                      <p className="mt-0.5 text-xs leading-5 text-[#526987]">
                        {event.description}
                      </p>
                      <p className="mt-1 text-[11px] text-[#64748B]">
                        Recorded by {event.actor}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 text-[11px] text-[#526987]">
                    {formatDateTime(event.timestamp)}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}
