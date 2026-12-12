"use client";

import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { openTalkToClara } from "@/components/layout/TalkToClaraWidget";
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
  const [expandedFindingIds, setExpandedFindingIds] = useState<string[]>([]);

  function toggleFindingExpand(id: string) {
    setExpandedFindingIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  const primaryScores = primaryInterview.evaluations[0]?.scores ?? [];
  const secondaryScores = secondaryInterview.evaluations[0]?.scores ?? [];
  const scoreChartData = primaryScores.map((entry) => {
    const sec = secondaryScores.find(
      (s) => s.competency_key === entry.competency_key
    );
    return {
      competency: entry.competency_name.split("&")[0].trim(),
      [primaryInterview.candidate.display_name]: entry.score,
      [secondaryInterview.candidate.display_name]: sec?.score ?? 0,
    };
  });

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
      className="rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08)] transition-all duration-200 space-y-5"
    >
      {/* Header & Trigger */}
      <div className="flex flex-col gap-3 border-b border-[#E7E7E7] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <ScaleIcon className="h-4 w-4 text-[#141414]" />
            <h2
              id="comparison-panel-heading"
              className="font-sans text-xl font-normal text-[#141414]"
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
          <p className="text-xs text-[#7A7A7A]">
            Compares evaluator comments and rubric scores against verified
            transcript evidence for {primaryName} and {secondaryName}.
          </p>
        </div>

        <button
          type="button"
          disabled={isComparing || !canCompare}
          onClick={() => void handleRunComparison()}
          className="inline-flex shrink-0 items-center justify-center rounded-md border border-[#141414] bg-[#141414] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#141414] disabled:opacity-50"
        >
          {isComparing
            ? "Comparing Evaluations..."
            : `Compare ${primaryName} & ${secondaryName} Evaluations`}
        </button>
      </div>

      {/* Hard Product Boundary Notice */}
      <div
        role="note"
        className="rounded-md border border-[#141414]/25 bg-[#F6F6F6] p-3.5"
      >
        <div className="flex items-start gap-2.5">
          <InfoIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#141414]" />
          <p className="text-xs leading-5 text-[#141414]">
            <span className="font-semibold">Human Review Notice:</span>{" "}
            Potential evaluation inconsistencies requiring human review — not
            proof of discrimination. Protected demographic data is excluded from
            candidate evaluation.
          </p>
        </div>
      </div>

      {!canCompare ? (
        <div className="rounded-md border border-[#E7E7E7] bg-[#F6F6F6] p-4 text-xs text-[#7A7A7A]">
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
        <div className="rounded-md border border-[#E7E7E7] bg-[#F6F6F6] p-4 text-xs leading-5 text-[#7A7A7A]">
          No cross-candidate evaluation comparison has been run yet. Click{" "}
          <span className="font-medium text-[#141414]">
            Compare {primaryName} &amp; {secondaryName} Evaluations
          </span>{" "}
          above to inspect paired evaluator comments and transcript evidence.
        </div>
      ) : null}

      {comparison ? (
        <div className="space-y-5">
          {/* Visual Interview Analytics */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="rounded-2xl border border-[#E7E7E7] bg-[#FFFFFF] p-4 lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A7A7A]">
                    Competency Score Comparison (Rubric v{comparison.rubric_version})
                  </p>
                  <p className="mt-0.5 text-xs text-[#7A7A7A]">
                    {primaryName} ({primaryInterview.extracted_evidence.length} evidence items) vs.{" "}
                    {secondaryName} ({secondaryInterview.extracted_evidence.length} evidence items)
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-semibold">
                  <span className="inline-flex items-center gap-1.5 text-[#141414]">
                    <span className="h-2.5 w-2.5 rounded-sm bg-[#141414]" />
                    {primaryName}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[#EF6131]">
                    <span className="h-2.5 w-2.5 rounded-sm bg-[#EF6131]" />
                    {secondaryName}
                  </span>
                </div>
              </div>

              {scoreChartData.length > 0 ? (
                <div className="mt-3 h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={scoreChartData}
                      margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E7E7E7" />
                      <XAxis
                        dataKey="competency"
                        tick={{ fontSize: 10, fill: "#7A7A7A" }}
                        axisLine={{ stroke: "#E7E7E7" }}
                        tickLine={false}
                      />
                      <YAxis
                        domain={[0, 4]}
                        ticks={[0, 1, 2, 3, 4]}
                        tick={{ fontSize: 10, fill: "#7A7A7A" }}
                        axisLine={{ stroke: "#E7E7E7" }}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          borderRadius: 12,
                          border: "1px solid #E7E7E7",
                          fontSize: 12,
                        }}
                      />
                      <Bar
                        dataKey={primaryName}
                        fill="#141414"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey={secondaryName}
                        fill="#EF6131"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="mt-3 text-xs text-[#7A7A7A]">
                  {comparison.summary}
                </p>
              )}
            </div>

            <div className="flex flex-col justify-between rounded-2xl border border-[#141414] bg-[#141414] p-4 text-white">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#EF6131]">
                  Visual Review Summary
                </p>
                <p className="mt-2 text-2xl font-bold">
                  {comparison.findings.length} Flagged
                </p>
                <p className="mt-1 text-xs text-white/80">
                  {comparison.aligned_competencies.length} aligned competencies ·{" "}
                  {
                    comparison.findings.filter(
                      (f) => f.review_status === "open"
                    ).length
                  }{" "}
                  open for human review
                </p>
                <p className="mt-3 line-clamp-3 text-xs leading-5 text-white/85">
                  {comparison.summary}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  openTalkToClara({
                    question: `Explain the evaluation inconsistencies flagged between ${primaryName} and ${secondaryName} and what evidence supports them.`,
                    autoSend: true,
                  })
                }
                className="mt-4 w-full rounded-full bg-[#EF6131] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-white hover:text-[#141414]"
              >
                Ask Clara to Explain
              </button>
            </div>
          </div>

          {/* Comparison Findings with Paired Source Excerpts */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#141414]">
                Potential Evaluation Inconsistencies ({comparison.findings.length})
              </h3>
              <span className="text-xs text-[#7A7A7A]">
                Select any finding to highlight evaluator wording in the
                candidate panels above.
              </span>
            </div>

            {comparison.findings.length === 0 ? (
              <div className="rounded-md border border-[#E7E7E7] bg-[#F6F6F6] p-4 text-xs text-[#7A7A7A]">
                No unsupported judgments, subjective labels, or inconsistent
                characterizations were flagged in this comparison.
              </div>
            ) : (
              <ul className="space-y-4">
                {comparison.findings.map((finding) => {
                  const isSelected = selectedFindingId === finding.id;
                  const isReviewing = activeReviewId === finding.id;
                  const isExpanded = expandedFindingIds.includes(finding.id) || isSelected || isReviewing;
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
                      className={`rounded-2xl border p-4 transition-all space-y-3 ${
                        isSelected
                          ? "border-[#141414] bg-[#F6F6F6]"
                          : "border-[#E7E7E7] bg-[#FFFFFF] hover:border-[#141414]/40"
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
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => toggleFindingExpand(finding.id)}
                            className="rounded-full border border-[#E7E7E7] bg-[#F6F6F6] px-3 py-1 text-[11px] font-semibold text-[#141414] transition-colors hover:border-[#141414]"
                          >
                            {isExpanded ? "Hide Details" : "Expand Evidence"}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onSelectFinding(isSelected ? null : finding.id)
                            }
                            className="text-xs font-medium text-[#EF6131] underline-offset-2 hover:underline"
                          >
                            {isSelected
                              ? "Clear highlight"
                              : "Highlight in cards"}
                          </button>
                        </div>
                      </div>

                      {!isExpanded ? (
                        <p className="line-clamp-2 text-xs leading-5 text-[#141414]">
                          {finding.rationale}
                        </p>
                      ) : (
                        <>

                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A7A7A]">
                            Comparison Rationale
                          </p>
                          <p className="mt-1 text-sm leading-6 text-[#141414]">
                            {finding.rationale}
                          </p>
                        </div>
                        {finding.suggested_revision ? (
                          <div>
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#EF6131]">
                              Suggested Evidence-Grounded Action
                            </p>
                            <p className="mt-1 text-sm leading-6 text-[#141414]">
                              {finding.suggested_revision}
                            </p>
                          </div>
                        ) : null}
                      </div>

                      {/* Paired Source Excerpts Side-by-Side */}
                      {finding.paired_evidence &&
                      finding.paired_evidence.length > 0 ? (
                        <div className="space-y-2">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A7A7A]">
                            Paired Source Excerpts (Evaluator Feedback vs.
                            Verified Transcript)
                          </p>
                          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                            {pairedGroups.map((group) => (
                              <div
                                key={group.candidateId}
                                className="rounded-md border border-[#E7E7E7] bg-[#F6F6F6] p-3 space-y-2.5"
                              >
                                <p className="text-xs font-semibold text-[#141414]">
                                  {group.candidateName}
                                </p>
                                {group.references.map((ref, idx) => (
                                  <div
                                    key={`${ref.source_record_id}-${ref.source_type}-${idx}`}
                                    className="rounded border border-[#E7E7E7] bg-[#FFFFFF] p-2.5 space-y-1"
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
                                      <span className="font-mono text-[11px] text-[#7A7A7A]">
                                        chars {ref.char_start}–{ref.char_end}
                                      </span>
                                    </div>
                                    <p className="text-[11px] font-medium text-[#7A7A7A]">
                                      {ref.label}
                                      {ref.competency_key
                                        ? ` · ${ref.competency_key}`
                                        : ""}
                                    </p>
                                    <blockquote className="border-l-2 border-[#141414] pl-2.5 text-xs leading-5 text-[#141414]">
                                      &ldquo;{ref.excerpt}&rdquo;
                                    </blockquote>
                                  </div>
                                ))}
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <blockquote className="rounded border-l-2 border-[#EF6131] bg-[#F6F6F6] px-3 py-2 text-xs text-[#141414]">
                          &ldquo;{finding.excerpt}&rdquo; (chars{" "}
                          {finding.char_start}–{finding.char_end})
                        </blockquote>
                      )}

                      {finding.review_rationale ? (
                        <div className="rounded border border-[#E7E7E7] bg-[#F6F6F6] px-3 py-2 text-xs text-[#7A7A7A]">
                          <span className="font-semibold text-[#141414]">
                            Reviewer decision ({finding.reviewed_by ?? "Reviewer"}
                            ):
                          </span>{" "}
                          {finding.review_rationale}
                        </div>
                      ) : null}

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E7E7]/70 pt-3">
                        <span className="text-xs text-[#7A7A7A]">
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
                          className="rounded border border-[#E7E7E7] bg-[#FFFFFF] px-2.5 py-1 text-xs font-medium text-[#141414] hover:border-[#141414]"
                        >
                          {isReviewing ? "Cancel Review" : "Review Finding"}
                        </button>
                      </div>

                      {isReviewing ? (
                        <div className="space-y-3 rounded-md border border-[#E7E7E7] bg-[#F6F6F6] p-3">
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <div>
                              <label
                                htmlFor={`cmp-reviewer-${finding.id}`}
                                className="block text-xs font-medium text-[#7A7A7A]"
                              >
                                Reviewer
                              </label>
                              <input
                                id={`cmp-reviewer-${finding.id}`}
                                type="text"
                                value={reviewerName}
                                onChange={(e) => setReviewerName(e.target.value)}
                                className="mt-1 w-full rounded border border-[#E7E7E7] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#141414]"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label
                                htmlFor={`cmp-rationale-${finding.id}`}
                                className="block text-xs font-medium text-[#7A7A7A]"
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
                                void submitDecision(
                                  finding.id,
                                  "needs_more_evidence"
                                )
                              }
                              className="rounded border border-[#EF6131] bg-[#FFFFFF] px-3 py-1 text-xs font-medium text-[#EF6131] hover:bg-[#EF6131]/10 disabled:opacity-50"
                            >
                              Needs More Evidence
                            </button>
                          </div>
                        </div>
                      ) : null}
                        </>
                      )}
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
