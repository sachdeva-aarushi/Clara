"use client";

import Link from "next/link";
import { useState } from "react";
import { EmptyState, StatusBadge } from "@/components/shared";
import { ArrowRightIcon, ShieldCheckIcon } from "@/components/shared/icons";
import type {
  CandidateActivityItem,
  UpcomingInterviewItem,
} from "@/types/api";

interface CandidateAndInterviewsSectionProps {
  candidates: CandidateActivityItem[];
  interviews: UpcomingInterviewItem[];
}

function formatShortDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function getInterviewStatusBadge(status: UpcomingInterviewItem["status"]) {
  if (status === "analyzed") {
    return { variant: "teal" as const, label: "Analyzed" };
  }
  if (status === "transcribed") {
    return { variant: "teal" as const, label: "Transcript Ready" };
  }
  return { variant: "navy" as const, label: "Scheduled" };
}

export function CandidateAndInterviewsSection({
  candidates,
  interviews,
}: CandidateAndInterviewsSectionProps) {
  const [interviewFilter, setInterviewFilter] = useState<"all" | "scheduled">(
    "all"
  );

  const visibleInterviews =
    interviewFilter === "scheduled"
      ? interviews.filter((iv) => iv.status === "scheduled")
      : interviews;

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
      {/* Candidate Activity */}
      <section
        aria-labelledby="candidate-activity-heading"
        className="flex flex-col justify-between rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-5 shadow-xs"
      >
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2
                id="candidate-activity-heading"
                className="font-serif text-lg font-normal text-[#0F172A]"
              >
                Candidate Activity
              </h2>
              <p className="mt-0.5 text-xs text-[#526987]">
                Recent applicants, applied roles, and current evaluation milestones
              </p>
            </div>
            <Link
              href="/evaluation-integrity"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#183B63] hover:text-[#152F4D]"
            >
              <span>Review Candidates</span>
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </Link>
          </div>

          {candidates.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="No candidate activity found"
                description="No candidates match the active filters. Load or create an interview in Evaluation Integrity to track candidate progress."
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
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[460px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#CBD5E1] bg-[#F8FAFC] text-[11px] font-semibold tracking-wide text-[#526987] uppercase">
                    <th className="px-3 py-2">Candidate</th>
                    <th className="px-3 py-2">Applied Position</th>
                    <th className="px-3 py-2">Stage</th>
                    <th className="px-3 py-2">Activity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {candidates.map((cand) => (
                    <tr
                      key={cand.candidate_id}
                      className="transition-colors hover:bg-[#F8FAFC]"
                    >
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-[#0F172A]">
                          {cand.display_name}
                        </div>
                        <div className="text-[11px] text-[#526987]">
                          {cand.candidate_code}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-[#0F172A]">
                        <div>{cand.applied_position}</div>
                        <div className="text-[11px] text-[#526987]">
                          {cand.department}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <StatusBadge
                          variant="teal"
                          label={cand.application_stage}
                        />
                      </td>
                      <td className="px-3 py-2.5 text-xs text-[#526987]">
                        <div>{cand.activity_summary}</div>
                        <div className="text-[11px] text-[#64748B]">
                          {formatShortDate(cand.last_activity_at)}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="mt-4 flex items-center gap-2 rounded border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-[11px] text-[#526987]">
          <ShieldCheckIcon className="h-3.5 w-3.5 shrink-0 text-[#0F766E]" />
          <span>
            Individual demographic attributes are never stored or displayed alongside candidate evaluations.
          </span>
        </div>
      </section>

      {/* Upcoming Interviews */}
      <section
        aria-labelledby="upcoming-interviews-heading"
        className="flex flex-col justify-between rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-5 shadow-xs"
      >
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2
                id="upcoming-interviews-heading"
                className="font-serif text-lg font-normal text-[#0F172A]"
              >
                Upcoming Interviews
              </h2>
              <p className="mt-0.5 text-xs text-[#526987]">
                Structured rubric interviews and evaluator assignments
              </p>
            </div>

            <div className="inline-flex rounded-md border border-[#CBD5E1] bg-[#F8FAFC] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setInterviewFilter("all")}
                className={`rounded px-2.5 py-1 font-medium transition-colors ${
                  interviewFilter === "all"
                    ? "bg-[#183B63] text-white"
                    : "text-[#526987] hover:text-[#0F172A]"
                }`}
              >
                All ({interviews.length})
              </button>
              <button
                type="button"
                onClick={() => setInterviewFilter("scheduled")}
                className={`rounded px-2.5 py-1 font-medium transition-colors ${
                  interviewFilter === "scheduled"
                    ? "bg-[#183B63] text-white"
                    : "text-[#526987] hover:text-[#0F172A]"
                }`}
              >
                Scheduled (
                {interviews.filter((iv) => iv.status === "scheduled").length})
              </button>
            </div>
          </div>

          {visibleInterviews.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title={
                  interviewFilter === "scheduled"
                    ? "No scheduled interviews pending"
                    : "No interviews recorded"
                }
                description={
                  interviewFilter === "scheduled"
                    ? "All current interviews have verified transcripts or completed evidence reviews. Switch to All or schedule a new interview in Evaluation Integrity."
                    : "Open Evaluation Integrity to load the Northstar demo panel or schedule a new interview."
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
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[520px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#CBD5E1] bg-[#F8FAFC] text-[11px] font-semibold tracking-wide text-[#526987] uppercase">
                    <th className="px-3 py-2">Candidate &amp; Position</th>
                    <th className="px-3 py-2">Interviewer</th>
                    <th className="px-3 py-2">Date &amp; Time</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {visibleInterviews.map((iv) => {
                    const badge = getInterviewStatusBadge(iv.status);
                    return (
                      <tr
                        key={iv.interview_id}
                        className="transition-colors hover:bg-[#F8FAFC]"
                      >
                        <td className="px-3 py-2.5">
                          <div className="font-medium text-[#0F172A]">
                            {iv.candidate_name}
                          </div>
                          <div className="text-xs text-[#526987]">
                            {iv.position}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-xs text-[#0F172A]">
                          {iv.interviewer}
                        </td>
                        <td className="px-3 py-2.5 text-xs text-[#526987]">
                          <div>{iv.scheduled_date}</div>
                          <div className="text-[11px] text-[#64748B]">
                            {iv.scheduled_time}
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <StatusBadge
                            variant={badge.variant}
                            label={badge.label}
                            showDot
                          />
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <Link
                            href={iv.action_href}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#183B63] hover:text-[#152F4D] hover:underline"
                          >
                            <span>Inspect</span>
                            <ArrowRightIcon className="h-3 w-3" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
