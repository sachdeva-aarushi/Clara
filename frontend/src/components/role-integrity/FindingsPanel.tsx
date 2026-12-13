"use client";

import { useState } from "react";
import { ErrorBanner, StatusBadge, type StatusVariant } from "@/components/shared";
import type {
  FindingCategory,
  FindingResponse,
  FindingReviewRequest,
  FindingSeverity,
} from "@/types/api";

interface FindingsPanelProps {
  findings: FindingResponse[];
  selectedFindingId: string | null;
  onSelectFinding: (findingId: string | null) => void;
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

const CATEGORY_LABELS: Record<FindingCategory, string> = {
  vague: "Vague Wording",
  duplicated: "Duplicated Criterion",
  inflated: "Inflated Requirement",
  weakly_justified: "Weakly Justified",
  unsupported_judgment: "Unsupported Judgment",
  subjective_label: "Subjective Label",
  inconsistent_characterization: "Inconsistent Characterization",
  missing_evidence: "Missing Evidence",
};

const REVIEW_VARIANTS: Record<FindingResponse["review_status"], StatusVariant> = {
  open: "warning",
  accepted: "ok",
  dismissed: "neutral",
  needs_more_evidence: "teal",
};

export function FindingsPanel({
  findings,
  selectedFindingId,
  onSelectFinding,
  onReviewFinding,
}: FindingsPanelProps) {
  const [activeReviewId, setActiveReviewId] = useState<string | null>(null);
  const [reviewRationale, setReviewRationale] = useState("");
  const [reviewerName, setReviewerName] = useState("HR Lead");
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);

  async function submitDecision(
    findingId: string,
    status: FindingReviewRequest["review_status"]
  ) {
    setReviewError(null);
    if (reviewRationale.trim().length < 3) {
      setReviewError("Enter a short review rationale (at least 3 characters).");
      return;
    }
    if (reviewerName.trim().length < 2) {
      setReviewError("Enter a reviewer name.");
      return;
    }

    setSubmittingId(findingId);
    try {
      await onReviewFinding(findingId, {
        review_status: status,
        review_rationale: reviewRationale.trim(),
        reviewed_by: reviewerName.trim(),
      });
      setActiveReviewId(null);
      setReviewRationale("");
    } catch (err) {
      setReviewError(
        err instanceof Error ? err.message : "Failed to save finding review."
      );
    } finally {
      setSubmittingId(null);
    }
  }

  return (
    <section
      aria-labelledby="findings-heading"
      className="rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08)] transition-all duration-200 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E7E7] pb-3">
        <div>
          <h2
            id="findings-heading"
            className="font-sans text-lg font-normal text-[#141414]"
          >
            Evidence-Linked Audit Findings
          </h2>
          <p className="mt-0.5 text-xs text-[#7A7A7A]">
            Select any finding to highlight its verbatim span in the original job
            description.
          </p>
        </div>
        <StatusBadge
          variant={findings.length > 0 ? "navy" : "ok"}
          label={`${findings.length} Finding${findings.length === 1 ? "" : "s"}`}
        />
      </div>

      {reviewError ? (
        <ErrorBanner
          title="Review Validation"
          code="VALIDATION_ERROR"
          message={reviewError}
        />
      ) : null}

      {findings.length === 0 ? (
        <div className="rounded-md border border-[#E7E7E7] bg-[#F6F6F6] p-4 text-sm text-[#7A7A7A]">
          No vague, duplicated, inflated, or weakly justified requirements were
          flagged for this job description.
        </div>
      ) : (
        <ul className="space-y-3">
          {findings.map((finding) => {
            const isSelected = selectedFindingId === finding.id;
            const isReviewing = activeReviewId === finding.id;

            return (
              <li
                key={finding.id}
                className={`rounded-md border p-4 transition-colors ${
                  isSelected
                    ? "border-[#141414] bg-[#F6F6F6]"
                    : "border-[#E7E7E7] bg-[#FFFFFF]"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge
                      variant={SEVERITY_VARIANTS[finding.severity]}
                      label={`${finding.severity.toUpperCase()} severity`}
                      showDot
                    />
                    <StatusBadge
                      variant="navy"
                      label={CATEGORY_LABELS[finding.category]}
                    />
                    <StatusBadge
                      variant={REVIEW_VARIANTS[finding.review_status]}
                      label={finding.review_status.replace(/_/g, " ")}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onSelectFinding(isSelected ? null : finding.id)
                    }
                    className="text-xs font-medium text-[#141414] underline-offset-2 hover:underline"
                  >
                    {isSelected
                      ? "Clear span highlight"
                      : `Highlight span (chars ${finding.char_start}–${finding.char_end})`}
                  </button>
                </div>

                <blockquote className="mt-3 rounded border-l-2 border-[#141414] bg-[#F6F6F6] px-3 py-2 text-sm text-[#141414]">
                  &ldquo;{finding.excerpt}&rdquo;
                </blockquote>

                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#7A7A7A]">
                      Audit Rationale
                    </p>
                    <p className="mt-1 text-sm text-[#141414]">
                      {finding.rationale}
                    </p>
                  </div>
                  {finding.suggested_revision ? (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-[#141414]">
                        Suggested Observable Wording
                      </p>
                      <p className="mt-1 text-sm text-[#141414]">
                        {finding.suggested_revision}
                      </p>
                    </div>
                  ) : null}
                </div>

                {finding.review_rationale ? (
                  <div className="mt-3 rounded border border-[#E7E7E7] bg-[#F6F6F6] px-3 py-2 text-xs text-[#7A7A7A]">
                    <span className="font-semibold text-[#141414]">
                      Reviewer note ({finding.reviewed_by ?? "Reviewer"}):
                    </span>{" "}
                    {finding.review_rationale}
                  </div>
                ) : null}

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E7E7]/70 pt-3">
                  <span className="text-xs text-[#7A7A7A]">
                    Source: {finding.source_type} ({finding.char_start}–
                    {finding.char_end})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setReviewError(null);
                      setActiveReviewId(isReviewing ? null : finding.id);
                      setReviewRationale(finding.review_rationale ?? "");
                    }}
                    className="rounded border border-[#E7E7E7] bg-[#FFFFFF] px-2.5 py-1 text-xs font-medium text-[#141414] hover:border-[#141414]"
                  >
                    {isReviewing ? "Cancel Review" : "Review Finding"}
                  </button>
                </div>

                {isReviewing ? (
                  <div className="mt-3 space-y-3 rounded-md border border-[#E7E7E7] bg-[#F6F6F6] p-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label
                          htmlFor={`reviewer-${finding.id}`}
                          className="block text-xs font-medium text-[#7A7A7A]"
                        >
                          Reviewer
                        </label>
                        <input
                          id={`reviewer-${finding.id}`}
                          type="text"
                          value={reviewerName}
                          onChange={(e) => setReviewerName(e.target.value)}
                          className="mt-1 w-full rounded border border-[#E7E7E7] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#141414]"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label
                          htmlFor={`rationale-${finding.id}`}
                          className="block text-xs font-medium text-[#7A7A7A]"
                        >
                          Review Rationale (required)
                        </label>
                        <input
                          id={`rationale-${finding.id}`}
                          type="text"
                          value={reviewRationale}
                          onChange={(e) => setReviewRationale(e.target.value)}
                          placeholder="Reason for accepting, dismissing, or requesting evidence"
                          className="mt-1 w-full rounded border border-[#E7E7E7] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#141414]"
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={submittingId === finding.id}
                        onClick={() =>
                          void submitDecision(finding.id, "accepted")
                        }
                        className="rounded border border-[#141414] bg-[#141414] px-3 py-1 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        disabled={submittingId === finding.id}
                        onClick={() =>
                          void submitDecision(finding.id, "dismissed")
                        }
                        className="rounded border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-1 text-xs font-medium text-[#141414] hover:border-[#141414] disabled:opacity-50"
                      >
                        Dismiss
                      </button>
                      <button
                        type="button"
                        disabled={submittingId === finding.id}
                        onClick={() =>
                          void submitDecision(finding.id, "needs_more_evidence")
                        }
                        className="rounded border border-[#141414] bg-[#FFFFFF] px-3 py-1 text-xs font-medium text-[#141414] hover:bg-[#141414]/10 disabled:opacity-50"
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
