"use client";

import Link from "next/link";
import { useState } from "react";
import { openTalkToClara } from "@/components/layout/TalkToClaraWidget";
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
  if (status === "accepted") return "black" as const;
  if (status === "dismissed") return "neutral" as const;
  if (status === "needs_more_evidence") return "orange" as const;
  return "black" as const;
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
  const [expandedFindingIds, setExpandedFindingIds] = useState<string[]>([]);
  const [showAllActivity, setShowAllActivity] = useState(false);

  const visibleFindings = findings.filter((item) => {
    if (findingFilter === "open") return item.review_status === "open";
    if (findingFilter === "high") return item.severity === "high";
    return true;
  });
  const visibleActivity = showAllActivity
    ? recentActivity
    : recentActivity.slice(0, 4);

  function toggleFindingExpand(id: string) {
    setExpandedFindingIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      {/* Integrity Monitoring */}
      <section
        aria-labelledby="integrity-monitoring-heading"
        className="rounded-[20px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_12px_30px_-10px_rgba(20,20,20,0.08)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E7E7] pb-4">
          <div>
            <h2
              id="integrity-monitoring-heading"
              className="text-base font-semibold text-[#141414]"
            >
              Integrity Monitoring
            </h2>
            <p className="mt-0.5 text-xs text-[#7A7A7A]">
              Evidence-linked criteria, evaluation, and consistency alerts requiring human review
            </p>
          </div>

          <div className="inline-flex rounded-full border border-[#E7E7E7] bg-[#F6F6F6] p-1 text-xs">
            <button
              type="button"
              onClick={() => setFindingFilter("all")}
              className={`rounded-full px-3 py-1 font-medium transition-colors ${
                findingFilter === "all"
                  ? "bg-[#141414] text-white"
                  : "text-[#7A7A7A] hover:text-[#141414]"
              }`}
            >
              All ({findings.length})
            </button>
            <button
              type="button"
              onClick={() => setFindingFilter("open")}
              className={`rounded-full px-3 py-1 font-medium transition-colors ${
                findingFilter === "open"
                  ? "bg-[#141414] text-white"
                  : "text-[#7A7A7A] hover:text-[#141414]"
              }`}
            >
              Open ({findings.filter((f) => f.review_status === "open").length})
            </button>
            <button
              type="button"
              onClick={() => setFindingFilter("high")}
              className={`rounded-full px-3 py-1 font-medium transition-colors ${
                findingFilter === "high"
                  ? "bg-[#EF6131] text-white"
                  : "text-[#7A7A7A] hover:text-[#141414]"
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
          <ul className="mt-4 space-y-3">
            {visibleFindings.slice(0, 5).map((item) => {
              const isHigh = item.severity === "high";
              const isExpanded = expandedFindingIds.includes(item.finding_id);
              const needsTruncate = item.description.length > 110;
              return (
                <li
                  key={item.finding_id}
                  className={`rounded-2xl border p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-8px_rgba(20,20,20,0.12)] ${
                    isHigh
                      ? "border-[#EF6131]/50 border-l-4 border-l-[#EF6131] bg-[#FFF5F2]"
                      : "border-[#E7E7E7] bg-[#F6F6F6] hover:border-[#141414] hover:bg-[#FFFFFF]"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge
                        variant={getSeverityBadge(item.severity)}
                        label={item.severity.toUpperCase()}
                        showDot
                      />
                      <StatusBadge variant="black" label={item.stage_label} />
                      <StatusBadge
                        variant={getReviewStatusBadge(item.review_status)}
                        label={item.review_status.replaceAll("_", " ")}
                      />
                    </div>
                    <span className="text-[11px] text-[#7A7A7A]">
                      {formatDateTime(item.created_at)}
                    </span>
                  </div>

                  <p
                    className={`mt-2.5 text-xs leading-5 font-medium text-[#141414] ${
                      !isExpanded && needsTruncate ? "line-clamp-2" : ""
                    }`}
                  >
                    {item.description}
                  </p>
                  {needsTruncate ? (
                    <button
                      type="button"
                      onClick={() => toggleFindingExpand(item.finding_id)}
                      className="mt-1 text-[11px] font-semibold text-[#EF6131] hover:underline"
                    >
                      {isExpanded ? "Show less" : "Expand detail"}
                    </button>
                  ) : null}

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E7E7] pt-2.5">
                    <span className="text-[11px] font-medium text-[#7A7A7A] capitalize">
                      {item.category.replaceAll("_", " ")}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          openTalkToClara({
                            question: `Explain this ${item.severity} ${item.stage_label} finding: "${item.description.slice(0, 120)}"`,
                            autoSend: true,
                          })
                        }
                        className="rounded-full border border-[#E7E7E7] bg-[#FFFFFF] px-2.5 py-1 text-[11px] font-medium text-[#141414] transition-colors hover:border-[#EF6131] hover:text-[#EF6131]"
                      >
                        Ask Clara
                      </button>
                      <Link
                        href={item.target_href}
                        className="inline-flex items-center gap-1 rounded-full bg-[#141414] px-3 py-1 text-[11px] font-medium text-white transition-colors hover:bg-[#EF6131]"
                      >
                        <span>View Finding</span>
                        <ArrowRightIcon className="h-3 w-3" />
                      </Link>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Recent Activity Timeline */}
      <section
        aria-labelledby="recent-activity-heading"
        className="rounded-[20px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_12px_30px_-10px_rgba(20,20,20,0.08)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E7E7] pb-4">
          <div>
            <h2
              id="recent-activity-heading"
              className="text-base font-semibold text-[#141414]"
            >
              Recent Activity
            </h2>
            <p className="mt-0.5 text-xs text-[#7A7A7A]">
              Audited job descriptions, completed interviews, reviewed findings, and decision records
            </p>
          </div>
          <Link
            href="/decision-records"
            className="inline-flex items-center gap-1 rounded-full border border-[#E7E7E7] bg-[#F6F6F6] px-3 py-1 text-xs font-medium text-[#141414] transition-colors hover:border-[#141414] hover:bg-[#141414] hover:text-white"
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
          <ol className="relative mt-5 ml-3 space-y-4 border-l-2 border-[#E7E7E7] pl-5">
            {visibleActivity.map((event, idx) => {
              const Icon = getActivityIcon(event.category);
              const isHighlight = idx === 0;
              return (
                <li key={event.event_id} className="relative">
                  <span
                    className={`absolute -left-[29px] top-3 flex h-5 w-5 items-center justify-center rounded-full border ${
                      isHighlight
                        ? "border-[#EF6131] bg-[#EF6131] text-white"
                        : "border-[#141414] bg-[#141414] text-white"
                    }`}
                    aria-hidden="true"
                  >
                    <Icon className="h-2.5 w-2.5" />
                  </span>

                  <div className="rounded-2xl border border-[#E7E7E7] bg-[#F6F6F6] p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#141414] hover:bg-[#FFFFFF]">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <Link
                        href={event.target_href}
                        className="text-xs font-semibold text-[#141414] hover:text-[#EF6131] hover:underline"
                      >
                        {event.title}
                      </Link>
                      <span className="text-[10px] font-medium text-[#7A7A7A]">
                        {formatDateTime(event.timestamp)}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs leading-5 text-[#7A7A7A]">
                      {event.description}
                    </p>
                    <div className="mt-2 flex items-center justify-between text-[10px] text-[#7A7A7A]">
                      <span>Actor: {event.actor}</span>
                      <StatusBadge
                        variant="neutral"
                        label={event.category.replaceAll("_", " ")}
                      />
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        {recentActivity.length > 4 ? (
          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={() => setShowAllActivity((prev) => !prev)}
              className="rounded-full border border-[#E7E7E7] bg-[#F6F6F6] px-3 py-1 text-[11px] font-semibold text-[#141414] transition-colors hover:border-[#141414]"
            >
              {showAllActivity
                ? "Show fewer"
                : `Show all (${recentActivity.length})`}
            </button>
          </div>
        ) : null}
      </section>
    </div>
  );
}
