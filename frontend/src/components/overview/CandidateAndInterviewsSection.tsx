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
    return { variant: "black" as const, label: "Analysed" };
  }
  if (status === "transcribed") {
    return { variant: "ok" as const, label: "Transcript Ready" };
  }
  return { variant: "orange" as const, label: "Scheduled" };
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
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      {/* Candidate Activity */}
      <section
        aria-labelledby="candidate-activity-heading"
        className="flex flex-col justify-between overflow-hidden rounded-[20px] border border-[#E7E7E7] bg-[#FFFFFF] shadow-[0_12px_30px_-10px_rgba(20,20,20,0.08)]"
      >
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E7E7] bg-[#141414] px-5 py-4 text-white">
            <div>
              <h2
                id="candidate-activity-heading"
                className="text-base font-semibold"
              >
                Candidate Activity
              </h2>
              <p className="mt-0.5 text-xs text-[#D4D4D4]">
                Recent applicants, applied roles, and current evaluation milestones
              </p>
            </div>
            <Link
              href="/evaluation-integrity"
              className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium text-white transition-colors hover:border-[#EF6131] hover:bg-[#EF6131]"
            >
              <span>Review Candidates</span>
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="p-5">
            {candidates.length === 0 ? (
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
            ) : (
              <ul className="space-y-3">
                {candidates.map((cand) => (
                  <li
                    key={cand.candidate_id}
                    className="rounded-2xl border border-[#E7E7E7] bg-[#F6F6F6] p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#141414] hover:bg-[#FFFFFF] hover:shadow-[0_8px_20px_-8px_rgba(20,20,20,0.12)]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[#141414]">
                            {cand.display_name}
                          </span>
                          <code className="rounded-md border border-[#E7E7E7] bg-[#FFFFFF] px-1.5 py-0.5 font-mono text-[10px] text-[#7A7A7A]">
                            {cand.candidate_code}
                          </code>
                        </div>
                        <p className="text-xs font-medium text-[#141414]">
                          {cand.applied_position}{" "}
                          <span className="font-normal text-[#7A7A7A]">
                            · {cand.department}
                          </span>
                        </p>
                      </div>

                      <StatusBadge
                        variant={
                          cand.application_stage.includes("Decision")
                            ? "orange"
                            : "black"
                        }
                        label={cand.application_stage}
                        showDot
                      />
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E7E7] pt-2.5 text-xs">
                      <span className="line-clamp-1 text-[#7A7A7A]">
                        {cand.activity_summary}
                      </span>
                      <span className="font-medium text-[#141414]">
                        {formatShortDate(cand.last_activity_at)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="mx-5 mb-5 flex items-center gap-2 rounded-xl border border-[#E7E7E7] bg-[#F6F6F6] px-3.5 py-2.5 text-[11px] text-[#7A7A7A]">
          <ShieldCheckIcon className="h-3.5 w-3.5 shrink-0 text-[#EF6131]" />
          <span>
            Individual demographic attributes are never stored or displayed
            alongside candidate evaluations.
          </span>
        </div>
      </section>

      {/* Upcoming Interviews */}
      <section
        aria-labelledby="upcoming-interviews-heading"
        className="flex flex-col justify-between rounded-[20px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_12px_30px_-10px_rgba(20,20,20,0.08)]"
      >
        <div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E7E7] pb-4">
            <div>
              <h2
                id="upcoming-interviews-heading"
                className="text-base font-semibold text-[#141414]"
              >
                Upcoming Interviews
              </h2>
              <p className="mt-0.5 text-xs text-[#7A7A7A]">
                Structured rubric interviews and evaluator assignments
              </p>
            </div>

            <div className="inline-flex rounded-full border border-[#E7E7E7] bg-[#F6F6F6] p-1 text-xs">
              <button
                type="button"
                onClick={() => setInterviewFilter("all")}
                className={`rounded-full px-3 py-1 font-medium transition-colors ${
                  interviewFilter === "all"
                    ? "bg-[#141414] text-white"
                    : "text-[#7A7A7A] hover:text-[#141414]"
                }`}
              >
                All ({interviews.length})
              </button>
              <button
                type="button"
                onClick={() => setInterviewFilter("scheduled")}
                className={`rounded-full px-3 py-1 font-medium transition-colors ${
                  interviewFilter === "scheduled"
                    ? "bg-[#EF6131] text-white"
                    : "text-[#7A7A7A] hover:text-[#141414]"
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
            <ul className="mt-4 space-y-3">
              {visibleInterviews.map((iv) => {
                const badge = getInterviewStatusBadge(iv.status);
                const isScheduled = iv.status === "scheduled";
                return (
                  <li
                    key={iv.interview_id}
                    className={`rounded-2xl border p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-8px_rgba(20,20,20,0.12)] ${
                      isScheduled
                        ? "border-[#EF6131]/45 bg-[#FFF5F2]"
                        : "border-[#E7E7E7] bg-[#F6F6F6] hover:bg-[#FFFFFF]"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[#141414]">
                            {iv.candidate_name}
                          </span>
                          <StatusBadge
                            variant={badge.variant}
                            label={badge.label}
                            showDot
                          />
                        </div>
                        <p className="mt-0.5 text-xs text-[#7A7A7A]">
                          {iv.position} · {iv.department}
                        </p>
                      </div>

                      <Link
                        href={iv.action_href}
                        className="inline-flex items-center gap-1 rounded-full bg-[#141414] px-3 py-1.5 text-[11px] font-medium text-white transition-colors hover:bg-[#EF6131]"
                      >
                        <span>Inspect</span>
                        <ArrowRightIcon className="h-3 w-3" />
                      </Link>
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-2 border-t border-[#E7E7E7] pt-2.5 text-xs sm:grid-cols-2">
                      <div>
                        <span className="text-[10px] font-semibold text-[#7A7A7A] uppercase">
                          Interviewer
                        </span>
                        <p className="font-medium text-[#141414]">
                          {iv.interviewer}
                        </p>
                      </div>
                      <div className="sm:text-right">
                        <span className="text-[10px] font-semibold text-[#7A7A7A] uppercase">
                          Schedule
                        </span>
                        <p className="font-medium text-[#141414]">
                          {iv.scheduled_date} · {iv.scheduled_time}
                        </p>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
