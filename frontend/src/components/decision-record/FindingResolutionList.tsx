"use client";

import { useState } from "react";
import { ErrorBanner, StatusBadge, type StatusVariant } from "@/components/shared";
import type {
  FindingResponse,
  FindingReviewRequest,
  FindingReviewStatus,
  FindingSeverity,
} from "@/types/api";

interface FindingResolutionListProps {
  unresolvedFindings: FindingResponse[];
  resolvedFindings: FindingResponse[];
  onReviewFinding: (
    findingId: string,
    payload: FindingReviewRequest
  ) => Promise<void>;
}

const SEVERITY_VARIANTS: Record<FindingSeverity, StatusVariant> = {
  high: "critical",
  medium: "warning",
  low: "neutral",
};

const REVIEW_VARIANTS: Record<FindingReviewStatus, StatusVariant> = {
  open: "warning",
  accepted: "ok",
  dismissed: "neutral",
  needs_more_evidence: "teal",
};

function formatCategory(category: string): string {
  return category.replace(/_/g, " ");
}

export function FindingResolutionList({
  unresolvedFindings,
  resolvedFindings,
  onReviewFinding,
}: FindingResolutionListProps) {
  const [activeFindingId, setActiveFindingId] = useState<string | null>(null);
  const [reviewerName, setReviewerName] = useState("HR Lead");
  const [reviewRationale, setReviewRationale] = useState("");
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const allFindings = [...unresolvedFindings, ...resolvedFindings];

  async function handleAction(
    findingId: string,
    status: FindingReviewRequest["review_status"]
  ) {
    setErrorMessage(null);
    if (reviewerName.trim().length < 2) {
      setErrorMessage("Enter a human reviewer name (at least 2 characters).");
      return;
    }
    if (reviewRationale.trim().length < 3) {
      setErrorMessage("Enter a required review rationale (at least 3 characters).");
      return;
    }

    setSubmittingId(findingId);
    try {
      await onReviewFinding(findingId, {
        review_status: status,
        review_rationale: reviewRationale.trim(),
        reviewed_by: reviewerName.trim(),
      });
      setActiveFindingId(null);
      setReviewRationale("");
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to persist finding review."
      );
    } finally {
      setSubmittingId(null);
    }
  }

  return (
    <section
      aria-labelledby="record-findings-heading"
      className="rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08)] transition-all duration-200 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E7E7] pb-3">
        <div>
          <h2
            id="record-findings-heading"
            className="font-sans text-lg font-normal text-[#141414]"
          >
            Linked Findings &amp; Human Review Resolutions
          </h2>
          <p className="mt-0.5 text-xs text-[#7A7A7A]">
            All Stage 1 role findings and Stage 2 interview/comparison findings
            must be accepted or dismissed with a rationale before final sign-off.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge
            variant={unresolvedFindings.length > 0 ? "warning" : "ok"}
            label={`${unresolvedFindings.length} Unresolved`}
            showDot
          />
          <StatusBadge
            variant="navy"
            label={`${resolvedFindings.length} Resolved`}
          />
        </div>
      </div>

      {errorMessage ? (
        <ErrorBanner
          title="Finding Review Error"
          code="VALIDATION_ERROR"
          message={errorMessage}
        />
      ) : null}

      {allFindings.length === 0 ? (
        <div className="rounded-md border border-[#E7E7E7] bg-[#F6F6F6] p-4 text-sm text-[#7A7A7A]">
          No Stage 1 or Stage 2 findings are attached to this record.
        </div>
      ) : (
        <ul className="space-y-3">
          {allFindings.map((finding) => {
            const isEditing = activeFindingId === finding.id;
            const isUnresolved =
              finding.review_status === "open" ||
              finding.review_status === "needs_more_evidence";

            return (
              <li
                key={finding.id}
                className={`rounded-md border p-4 space-y-3 ${
                  isUnresolved
                    ? "border-[#EF6131]/40 bg-[#F6F6F6]"
                    : "border-[#E7E7E7] bg-[#FFFFFF]"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge
                      variant={SEVERITY_VARIANTS[finding.severity]}
                      label={`${finding.severity.toUpperCase()} severity`}
                      showDot
                    />
                    <StatusBadge
                      variant="navy"
                      label={formatCategory(finding.category)}
                    />
                    <StatusBadge
                      variant="neutral"
                      label={finding.stage.replace(/_/g, " ")}
                    />
                    <StatusBadge
                      variant={REVIEW_VARIANTS[finding.review_status]}
                      label={finding.review_status.replace(/_/g, " ")}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMessage(null);
                      setActiveFindingId(isEditing ? null : finding.id);
                      setReviewRationale(finding.review_rationale ?? "");
                    }}
                    className="no-print rounded border border-[#E7E7E7] bg-[#FFFFFF] px-2.5 py-1 text-xs font-medium text-[#141414] hover:border-[#141414] print:hidden"
                  >
                    {isEditing ? "Cancel" : "Record Resolution"}
                  </button>
                </div>

                <blockquote className="rounded border-l-2 border-[#141414] bg-[#FFFFFF] px-3 py-2 text-xs text-[#141414]">
                  &ldquo;{finding.excerpt}&rdquo;
                  <span className="ml-2 font-mono text-[11px] text-[#7A7A7A]">
                    ({finding.source_type} chars {finding.char_start}–
                    {finding.char_end})
                  </span>
                </blockquote>

                <p className="text-sm text-[#141414]">{finding.rationale}</p>

                {finding.paired_evidence && finding.paired_evidence.length > 0 ? (
                  <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                    {finding.paired_evidence.map((ref, idx) => (
                      <div
                        key={`${ref.source_record_id}-${idx}`}
                        className="rounded border border-[#E7E7E7] bg-[#FFFFFF] p-2.5 text-xs"
                      >
                        <p className="font-semibold text-[#141414]">
                          {ref.label}
                        </p>
                        <p className="mt-1 text-[#141414]">
                          &ldquo;{ref.excerpt}&rdquo;
                        </p>
                      </div>
                    ))}
                  </div>
                ) : null}

                {finding.review_rationale ? (
                  <div className="rounded border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-2 text-xs text-[#7A7A7A]">
                    <span className="font-semibold text-[#141414]">
                      Resolution ({finding.reviewed_by ?? "Reviewer"}
                      {finding.reviewed_at
                        ? ` · ${new Date(finding.reviewed_at).toLocaleString()}`
                        : ""}
                      ):
                    </span>{" "}
                    {finding.review_rationale}
                  </div>
                ) : null}

                {isEditing ? (
                  <div className="no-print space-y-3 rounded-md border border-[#E7E7E7] bg-[#FFFFFF] p-3 print:hidden">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label
                          htmlFor={`dr-reviewer-${finding.id}`}
                          className="block text-xs font-medium text-[#7A7A7A]"
                        >
                          Reviewer Name
                        </label>
                        <input
                          id={`dr-reviewer-${finding.id}`}
                          type="text"
                          value={reviewerName}
                          onChange={(e) => setReviewerName(e.target.value)}
                          className="mt-1 w-full rounded border border-[#E7E7E7] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#141414]"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label
                          htmlFor={`dr-rationale-${finding.id}`}
                          className="block text-xs font-medium text-[#7A7A7A]"
                        >
                          Required Reason
                        </label>
                        <input
                          id={`dr-rationale-${finding.id}`}
                          type="text"
                          value={reviewRationale}
                          onChange={(e) => setReviewRationale(e.target.value)}
                          placeholder="State rationale for accepting, dismissing, or requesting more evidence"
                          className="mt-1 w-full rounded border border-[#E7E7E7] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#141414]"
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={submittingId === finding.id}
                        onClick={() =>
                          void handleAction(finding.id, "accepted")
                        }
                        className="rounded border border-[#141414] bg-[#141414] px-3 py-1 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        disabled={submittingId === finding.id}
                        onClick={() =>
                          void handleAction(finding.id, "dismissed")
                        }
                        className="rounded border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-1 text-xs font-medium text-[#141414] hover:border-[#141414] disabled:opacity-50"
                      >
                        Dismiss
                      </button>
                      <button
                        type="button"
                        disabled={submittingId === finding.id}
                        onClick={() =>
                          void handleAction(finding.id, "needs_more_evidence")
                        }
                        className="rounded border border-[#EF6131] bg-[#FFFFFF] px-3 py-1 text-xs font-medium text-[#EF6131] hover:bg-[#EF6131]/10 disabled:opacity-50"
                      >
                        Needs More Evidence
                      </button>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
