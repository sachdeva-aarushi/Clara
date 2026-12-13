"use client";

import Link from "next/link";
import { useState } from "react";
import { openTalkToClara } from "@/components/layout/TalkToClaraWidget";
import { EmptyState, StatusBadge } from "@/components/shared";
import { ArrowRightIcon } from "@/components/shared/icons";
import type { IntegrityAlertItem, RecentActivityItem } from "@/types/api";

interface IntegrityAndActivitySectionProps {
  findings: IntegrityAlertItem[];
  recentActivity?: RecentActivityItem[];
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

export function IntegrityAndActivitySection({
  findings,
}: IntegrityAndActivitySectionProps) {
  const [findingFilter, setFindingFilter] = useState<"all" | "open" | "high">(
    "all"
  );
  const [expandedFindingIds, setExpandedFindingIds] = useState<string[]>([]);

  const visibleFindings = findings.filter((item) => {
    if (findingFilter === "open") return item.review_status === "open";
    if (findingFilter === "high") return item.severity === "high";
    return true;
  });

  function toggleFindingExpand(id: string) {
    setExpandedFindingIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  return (
    <section
      aria-labelledby="integrity-monitoring-heading"
      className="w-full rounded-[20px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_12px_30px_-10px_rgba(20,20,20,0.08)]"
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
                ? "bg-[#141414] text-white"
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
            description="No findings match the selected severity or status filter."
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
        <ul className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          {visibleFindings.map((item) => {
            const isExpanded = expandedFindingIds.includes(item.finding_id);
            const needsTruncate = item.description.length > 110;
            return (
              <li
                key={item.finding_id}
                className="flex flex-col justify-between rounded-2xl border border-[#E7E7E7] bg-[#F6F6F6] p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#141414] hover:bg-[#FFFFFF] hover:shadow-[0_10px_24px_-8px_rgba(20,20,20,0.12)]"
              >
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#141414]">
                      <span className="uppercase">{item.severity}</span>
                      <StatusBadge variant="black" label={item.stage_label} />
                      <span className="font-normal text-[#7A7A7A] capitalize">
                        {item.review_status.replaceAll("_", " ")}
                      </span>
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
                      className="mt-1 text-[11px] font-semibold text-[#141414] underline underline-offset-2"
                    >
                      {isExpanded ? "Show less" : "Expand detail"}
                    </button>
                  ) : null}
                </div>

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
                      className="rounded-full border border-[#E7E7E7] bg-[#FFFFFF] px-2.5 py-1 text-[11px] font-medium text-[#141414] transition-colors hover:border-[#141414]"
                    >
                      Ask Clara
                    </button>
                    <Link
                      href={item.target_href}
                      className="inline-flex items-center gap-1 rounded-full bg-[#141414] px-3 py-1 text-[11px] font-medium text-white transition-colors hover:bg-[#333333]"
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
  );
}
