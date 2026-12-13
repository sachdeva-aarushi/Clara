"use client";

import Link from "next/link";
import { EmptyState, StatusBadge } from "@/components/shared";
import { ArrowRightIcon } from "@/components/shared/icons";
import type {
  CandidateActivityItem,
  UpcomingInterviewItem,
} from "@/types/api";

interface CandidateAndInterviewsSectionProps {
  candidates: CandidateActivityItem[];
  interviews?: UpcomingInterviewItem[];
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

export function CandidateAndInterviewsSection({
  candidates,
}: CandidateAndInterviewsSectionProps) {
  return (
    <section
      aria-labelledby="candidate-activity-heading"
      className="w-full overflow-hidden rounded-[20px] border border-[#E7E7E7] bg-[#FFFFFF] shadow-[0_12px_30px_-10px_rgba(20,20,20,0.08)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E7E7] bg-[#141414] px-5 py-4 text-white">
        <div>
          <h2 id="candidate-activity-heading" className="text-base font-semibold">
            Candidate Activity
          </h2>
          <p className="mt-0.5 text-xs text-[#D4D4D4]">
            Recent applicants, applied roles, and current evaluation milestones
          </p>
        </div>
        <Link
          href="/evaluation-integrity"
          className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium text-white transition-colors hover:border-[#141414] hover:bg-[#141414]"
        >
          <span>Review Candidates</span>
          <ArrowRightIcon className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="p-5">
        {candidates.length === 0 ? (
          <EmptyState
            title="No candidate activity found"
            description="No candidates match the active filters. Create an interview in Evaluation Integrity to track candidate progress."
            actions={[
              {
                label: "Open Evaluation Integrity",
                href: "/evaluation-integrity",
                variant: "primary",
              },
            ]}
          />
        ) : (
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {candidates.map((cand) => (
              <li
                key={cand.candidate_id}
                className="flex flex-col justify-between rounded-2xl border border-[#E7E7E7] bg-[#F6F6F6] p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#141414] hover:bg-[#FFFFFF] hover:shadow-[0_8px_20px_-8px_rgba(20,20,20,0.12)]"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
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
                    variant="black"
                    label={cand.application_stage}
                  />
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#E7E7E7] pt-2.5 text-xs">
                  <span className="line-clamp-1 text-[#7A7A7A]">
                    {cand.activity_summary}
                  </span>
                  <span className="shrink-0 font-medium text-[#141414]">
                    {formatShortDate(cand.last_activity_at)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
