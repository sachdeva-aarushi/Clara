"use client";

import { useState } from "react";
import {
  ErrorBanner,
  LoadingState,
  StatusBadge,
  type StatusVariant,
} from "@/components/shared";
import { InfoIcon, ScaleIcon } from "@/components/shared/icons";
import { ApiClientError } from "@/lib/api/client";
import type {
  EvaluationComparisonResponse,
  FindingCategory,
  FindingResponse,
  FindingReviewRequest,
  FindingSeverity,
  InterviewDetailResponse,
  PairedEvidenceReference,
} from "@/types/api";

interface ComparisonPanelProps {
  primaryInterview: InterviewDetailResponse;
  secondaryInterview: InterviewDetailResponse;
  comparison: EvaluationComparisonResponse | null;
  selectedFindingId: string | null;
  onSelectFinding: (findingId: string | null) => void;
  onCompare: () => Promise<void>;
  onReviewFinding: (
    findingId: string,
    payload: FindingReviewRequest
  ) => Promise<void>;
}

interface ComparisonErrorState {
  code?: string;
  message: string;
  detail?: string | null;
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

function extractComparisonError(
  err: unknown,
  fallbackMessage: string
): ComparisonErrorState {
  if (err instanceof ApiClientError) {
    let detail: string | null = null;
    if (typeof err.details === "string") {
      detail = err.details;
    } else if (Array.isArray(err.details)) {
      detail = err.details
        .map((item) =>
          typeof item === "object" && item !== null && "msg" in item
            ? String(item.msg)
            : JSON.stringify(item)
        )
        .join(" ");
    }
    return {
      code: err.code,
      message: err.message,
      detail,
    };
  }
  return {
    code: "UNKNOWN_ERROR",
    message: err instanceof Error ? err.message : fallbackMessage,
  };
}

function groupPairedEvidenceByCandidate(
  items: ReadonlyArray<PairedEvidenceReference>,
  primaryCandidateId: string,
  secondaryCandidateId: string,
  primaryName: string,
  secondaryName: string
): Array<{
  candidateId: string;
  candidateName: string;
  references: PairedEvidenceReference[];
}> {
  const primaryRefs = items.filter(
    (item) => item.candidate_id === primaryCandidateId
  );
  const secondaryRefs = items.filter(
    (item) => item.candidate_id === secondaryCandidateId
  );
  const otherRefs = items.filter(
    (item) =>
      item.candidate_id !== primaryCandidateId &&
      item.candidate_id !== secondaryCandidateId
  );

  const groups: Array<{
    candidateId: string;
    candidateName: string;
    references: PairedEvidenceReference[];
  }> = [
    {
      candidateId: primaryCandidateId,
      candidateName: primaryRefs[0]?.candidate_name ?? primaryName,
      references: primaryRefs,
    },
    {
      candidateId: secondaryCandidateId,
      candidateName: secondaryRefs[0]?.candidate_name ?? secondaryName,
      references: secondaryRefs,
    },
  ];

  if (otherRefs.length > 0) {
    groups.push({
      candidateId: otherRefs[0].candidate_id,
      candidateName: otherRefs[0].candidate_name,
      references: otherRefs,
    });
  }

  return groups;
}

export function ComparisonPanel({
  primaryInterview,
  secondaryInterview,
  comparison,
  selectedFindingId,
  onSelectFinding,
  onCompare,
  onReviewFinding,
}: ComparisonPanelProps) {
  const [isComparing, setIsComparing] = useState(false);
  const [compareError, setCompareError] =
    useState<ComparisonErrorState | null>(null);

  const [activeReviewId, setActiveReviewId] = useState<string | null>(null);
  const [reviewerName, setReviewerName] = useState("HR Lead");
  const [reviewRationale, setReviewRationale] = useState("");
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const primaryName = primaryInterview.candidate.display_name;
  const secondaryName = secondaryInterview.candidate.display_name;

  const bothHaveTranscripts =
    Boolean(primaryInterview.verified_transcript?.trim()) &&
    Boolean(secondaryInterview.verified_transcript?.trim());
  const bothHaveEvaluations =
    primaryInterview.evaluations.length > 0 &&
    secondaryInterview.evaluations.length > 0;
  const canCompare = bothHaveTranscripts && bothHaveEvaluations;

  async function handleRunComparison() {
    setCompareError(null);
    setIsComparing(true);
    try {
      await onCompare();
    } catch (err) {
      setCompareError(
        extractComparisonError(
          err,
          "Unable to compare candidate evaluations."
        )
      );
    } finally {
      setIsComparing(false);
    }
  }

  async function submitDecision(
    findingId: string,
    status: FindingReviewRequest["review_status"]
  ) {
    setReviewError(null);
    if (reviewRationale.trim().length < 3) {
      setReviewError(
        "Enter a review rationale of at least 3 characters before saving."
      );
      return;
    }
    if (reviewerName.trim().length < 2) {
      setReviewError("Enter a reviewer name (at least 2 characters).");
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
      aria-labelledby="comparison-panel-heading"
      className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-5 shadow-xs space-y-5"
    >
      {/* Header & Trigger */}
      <div className="flex flex-col gap-3 border-b border-[#CBD5E1] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <ScaleIcon className="h-4 w-4 text-[#183B63]" />
            <h2
              id="comparison-panel-heading"
              className="font-serif text-xl font-normal text-[#0F172A]"
            >
              Cross-Candidate Evaluation Consistency Review
            </h2>
            {comparison ? (
              <StatusBadge
                variant={comparison.discrepancy_count > 0 ? "warning" : "ok"}
                label={`${comparison.discrepancy_count} Potential Inconsistenc${
                  comparison.discrepancy_count === 1 ? "y" : "ies"
                }`}
                showDot
              />
            ) : null}
          </div>
          <p className="text-xs text-[#526987]">
            Compares evaluator comments and rubric scores against verified
            transcript evidence for {primaryName} and {secondaryName}.
          </p>
        </div>

        <button
          type="button"
          disabled={isComparing || !canCompare}
          onClick={() => void handleRunComparison()}
          className="inline-flex shrink-0 items-center justify-center rounded-md border border-[#183B63] bg-[#183B63] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#152F4D] disabled:opacity-50"
        >
          {isComparing
            ? "Comparing Evaluations..."
            : `Compare ${primaryName} & ${secondaryName} Evaluations`}
        </button>
      </div>

      {/* Hard Product Boundary Notice */}
      <div
        role="note"
        className="rounded-md border border-[#183B63]/25 bg-[#F8FAFC] p-3.5"
      >
        <div className="flex items-start gap-2.5">
          <InfoIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#183B63]" />
          <p className="text-xs leading-5 text-[#0F172A]">
            <span className="font-semibold">Human Review Notice:</span>{" "}
            Potential evaluation inconsistencies requiring human review — not
            proof of discrimination. Protected demographic data is excluded from
            candidate evaluation.
          </p>
        </div>
      </div>

      {!canCompare ? (
        <div className="rounded-md border border-[#CBD5E1] bg-[#F8FAFC] p-4 text-xs text-[#526987]">
          {!bothHaveTranscripts
            ? `Load or save verified reference transcripts for both ${primaryName} and ${secondaryName} before running evaluation comparison.`
            : `Both ${primaryName} and ${secondaryName} require human evaluator feedback records before comparison can run.`}
        </div>
      ) : null}

      {isComparing ? (
        <LoadingState
          label="Comparing evaluator feedback against verified transcripts"
          description="Checking for unsupported judgments, subjective labels, and inconsistent characterizations across paired candidate excerpts via Groq."
        />
      ) : null}

      {compareError ? (
        <ErrorBanner
          title={
            compareError.code === "CONFIGURATION_ERROR"
              ? "AI Provider Configuration Required"
              : "Evaluation Comparison Failed"
          }
          code={compareError.code}
          message={compareError.message}
          detail={
            compareError.code === "CONFIGURATION_ERROR"
              ? "Configure GROQ_API_KEY in backend/.env to run cross-candidate evaluation comparison. No fabricated findings are shown."
              : compareError.detail
          }
          onRetry={canCompare ? () => void handleRunComparison() : undefined}
        />
      ) : null}

      {reviewError ? (
        <ErrorBanner
          title="Review Validation"
          code="VALIDATION_ERROR"
          message={reviewError}
        />
      ) : null}

      {!comparison && !isComparing ? (
        <div className="rounded-md border border-[#CBD5E1] bg-[#F8FAFC] p-4 text-xs leading-5 text-[#526987]">
          No cross-candidate evaluation comparison has been run yet. Click{" "}
          <span className="font-medium text-[#0F172A]">
            Compare {primaryName} &amp; {secondaryName} Evaluations
          </span>{" "}
          above to inspect paired evaluator comments and transcript evidence.
        </div>
      ) : null}

      {comparison ? (
        <div className="space-y-5">
          {/* Summary & Aligned Competencies */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="rounded-md border border-[#CBD5E1] bg-[#F8FAFC] p-4 lg:col-span-2 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#526987]">
                  Comparison Summary (Rubric v{comparison.rubric_version})
                </p>
                <code className="font-mono text-[11px] text-[#526987]">
                  {comparison.ai_provider}/{comparison.ai_model}
                </code>
              </div>
              <p className="text-sm leading-6 text-[#0F172A]">
                {comparison.summary}
              </p>
            </div>

            <div className="rounded-md border border-[#CBD5E1] bg-[#F8FAFC] p-4 space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#526987]">
                Aligned Competencies ({comparison.aligned_competencies.length})
              </p>
              {comparison.aligned_competencies.length === 0 ? (
                <p className="text-xs text-[#526987]">
                  No competencies marked as aligned in this comparison.
                </p>
              ) : (
                <ul className="space-y-1">
                  {comparison.aligned_competencies.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2 text-xs text-[#0F172A]"
                    >
                      <span
                        aria-hidden="true"
                        className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-sm bg-[#0F766E]"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Comparison Findings with Paired Source Excerpts */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#0F172A]">
                Potential Evaluation Inconsistencies ({comparison.findings.length})
              </h3>
              <span className="text-xs text-[#526987]">
                Select any finding to highlight evaluator wording in the
                candidate panels above.
              </span>
            </div>

            {comparison.findings.length === 0 ? (
              <div className="rounded-md border border-[#CBD5E1] bg-[#F8FAFC] p-4 text-xs text-[#526987]">
                No unsupported judgments, subjective labels, or inconsistent
                characterizations were flagged in this comparison.
              </div>
            ) : (
              <ul className="space-y-4">
                {comparison.findings.map((finding) => {
                  const isSelected = selectedFindingId === finding.id;
                  const isReviewing = activeReviewId === finding.id;
                  const pairedGroups = groupPairedEvidenceByCandidate(
                    finding.paired_evidence ?? [],
                    primaryInterview.candidate.id,
                    secondaryInterview.candidate.id,
                    primaryName,
                    secondaryName
                  );

                  return (
                    <li
                      key={finding.id}
                      className={`rounded-md border p-4 transition-colors space-y-4 ${
                        isSelected
                          ? "border-[#183B63] bg-[#F8FAFC]"
                          : "border-[#CBD5E1] bg-[#FFFFFF]"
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
                          className="text-xs font-medium text-[#183B63] underline-offset-2 hover:underline"
                        >
                          {isSelected
                            ? "Clear highlight"
                            : "Highlight in candidate cards"}
                        </button>
                      </div>

                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#526987]">
                            Comparison Rationale
                          </p>
                          <p className="mt-1 text-sm leading-6 text-[#0F172A]">
                            {finding.rationale}
                          </p>
                        </div>
                        {finding.suggested_revision ? (
                          <div>
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#0F766E]">
                              Suggested Evidence-Grounded Action
                            </p>
                            <p className="mt-1 text-sm leading-6 text-[#0F172A]">
                              {finding.suggested_revision}
                            </p>
                          </div>
                        ) : null}
                      </div>

                      {/* Paired Source Excerpts Side-by-Side */}
                      {finding.paired_evidence &&
                      finding.paired_evidence.length > 0 ? (
                        <div className="space-y-2">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#526987]">
                            Paired Source Excerpts (Evaluator Feedback vs.
                            Verified Transcript)
                          </p>
                          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                            {pairedGroups.map((group) => (
                              <div
                                key={group.candidateId}
                                className="rounded-md border border-[#CBD5E1] bg-[#F8FAFC] p-3 space-y-2.5"
                              >
                                <p className="text-xs font-semibold text-[#183B63]">
                                  {group.candidateName}
                                </p>
                                {group.references.map((ref, idx) => (
                                  <div
                                    key={`${ref.source_record_id}-${ref.source_type}-${idx}`}
                                    className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-2.5 space-y-1"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                                      <StatusBadge
                                        variant={
                                          ref.source_type === "evaluator_comment"
                                            ? "warning"
                                            : "teal"
                                        }
                                        label={
                                          ref.source_type === "evaluator_comment"
                                            ? "Evaluator Comment"
                                            : "Transcript Excerpt"
                                        }
                                      />
                                      <span className="font-mono text-[11px] text-[#526987]">
                                        chars {ref.char_start}–{ref.char_end}
                                      </span>
                                    </div>
                                    <p className="text-[11px] font-medium text-[#526987]">
                                      {ref.label}
                                      {ref.competency_key
                                        ? ` · ${ref.competency_key}`
                                        : ""}
                                    </p>
                                    <blockquote className="border-l-2 border-[#183B63] pl-2.5 text-xs leading-5 text-[#0F172A]">
                                      &ldquo;{ref.excerpt}&rdquo;
                                    </blockquote>
                                  </div>
                                ))}
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <blockquote className="rounded border-l-2 border-[#B45309] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A]">
                          &ldquo;{finding.excerpt}&rdquo; (chars{" "}
                          {finding.char_start}–{finding.char_end})
                        </blockquote>
                      )}

                      {finding.review_rationale ? (
                        <div className="rounded border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs text-[#526987]">
                          <span className="font-semibold text-[#0F172A]">
                            Reviewer decision ({finding.reviewed_by ?? "Reviewer"}
                            ):
                          </span>{" "}
                          {finding.review_rationale}
                        </div>
                      ) : null}

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#CBD5E1]/70 pt-3">
                        <span className="text-xs text-[#526987]">
                          Source: {finding.source_type} (chars{" "}
                          {finding.char_start}–{finding.char_end})
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setReviewError(null);
                            setActiveReviewId(
                              isReviewing ? null : finding.id
                            );
                            setReviewRationale(finding.review_rationale ?? "");
                          }}
                          className="rounded border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 py-1 text-xs font-medium text-[#183B63] hover:border-[#183B63]"
                        >
                          {isReviewing ? "Cancel Review" : "Review Finding"}
                        </button>
                      </div>

                      {isReviewing ? (
                        <div className="space-y-3 rounded-md border border-[#CBD5E1] bg-[#F8FAFC] p-3">
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <div>
                              <label
                                htmlFor={`cmp-reviewer-${finding.id}`}
                                className="block text-xs font-medium text-[#526987]"
                              >
                                Reviewer
                              </label>
                              <input
                                id={`cmp-reviewer-${finding.id}`}
                                type="text"
                                value={reviewerName}
                                onChange={(e) => setReviewerName(e.target.value)}
                                className="mt-1 w-full rounded border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#0F172A]"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label
                                htmlFor={`cmp-rationale-${finding.id}`}
                                className="block text-xs font-medium text-[#526987]"
                              >
                                Review Rationale (required)
                              </label>
                              <input
                                id={`cmp-rationale-${finding.id}`}
                                type="text"
                                value={reviewRationale}
                                onChange={(e) =>
                                  setReviewRationale(e.target.value)
                                }
                                placeholder="Reason for accepting, dismissing, or requesting more evidence"
                                className="mt-1 w-full rounded border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#0F172A]"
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
                              className="rounded border border-[#059669] bg-[#059669] px-3 py-1 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
                            >
                              Accept
                            </button>
                            <button
                              type="button"
                              disabled={submittingId === finding.id}
                              onClick={() =>
                                void submitDecision(finding.id, "dismissed")
                              }
                              className="rounded border border-[#CBD5E1] bg-[#FFFFFF] px-3 py-1 text-xs font-medium text-[#0F172A] hover:border-[#0F172A] disabled:opacity-50"
                            >
                              Dismiss
                            </button>
                            <button
                              type="button"
                              disabled={submittingId === finding.id}
                              onClick={() =>
                                void submitDecision(
                                  finding.id,
                                  "needs_more_evidence"
                                )
                              }
                              className="rounded border border-[#0F766E] bg-[#FFFFFF] px-3 py-1 text-xs font-medium text-[#0F766E] hover:bg-[#0F766E]/10 disabled:opacity-50"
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
          </div>
        </div>
      ) : null}
    </section>
  );
}
