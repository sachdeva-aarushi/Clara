"use client";

import { useState } from "react";
import { StatusBadge } from "@/components/shared";
import { RefreshCwIcon, ShieldCheckIcon } from "@/components/shared/icons";
import { getRoleExportUrl } from "@/lib/api/client";
import type {
  FindingCategory,
  FindingResponse,
  FindingReviewRequest,
  RoleApproveRequest,
  RoleDetailResponse,
  RoleDraftSaveRequest,
} from "@/types/api";

interface RoleImprovementStudioProps {
  role: RoleDetailResponse;
  isSavingDraft: boolean;
  isRegenerating: boolean;
  isApproving: boolean;
  onSaveDraft: (payload: RoleDraftSaveRequest) => Promise<void>;
  onRegenerate: () => Promise<void>;
  onApprove: (payload: RoleApproveRequest) => Promise<void>;
  onReviewFinding: (
    findingId: string,
    payload: FindingReviewRequest
  ) => Promise<void>;
}

type StudioTab = "findings" | "requirements" | "rubric" | "history";

function buildContextualGuidance(finding: FindingResponse): {
  barrierType: string;
  disproportionateImpact: string;
  requiredReview: string;
} {
  const category: FindingCategory = finding.category;
  if (category === "inflated" || category === "weakly_justified") {
    return {
      barrierType:
        "Unnecessary access barrier: sets credential, tenure, or background thresholds that may exceed actual day-to-day job duties.",
      disproportionateImpact:
        "Where non-essential tenure or pedigree gates are enforced, qualified women and candidates from underrepresented or non-traditional backgrounds are screened out at higher rates despite equivalent capability. This flags a potential fairness risk requiring validation rather than proof of unlawful discrimination.",
      requiredReview:
        "Hiring manager should confirm whether this requirement is strictly essential for L5/role performance or move/reframe it around observable skills.",
    };
  }
  if (category === "vague") {
    return {
      barrierType:
        "Subjective evaluation standard: relies on ambiguous traits without observable rubric anchors.",
      disproportionateImpact:
        "Unstructured traits (such as 'confident' or 'aggressive' cultural fit language) invite inconsistent interpretation across interviewers and have been shown to penalize women and underrepresented candidates differently for identical behaviors. Requires structured rubric criteria rather than assuming bias.",
      requiredReview:
        "Replace subjective phrasing with specific observable behaviors and align interview questions to the approved competency rubric.",
    };
  }
  if (category === "duplicated") {
    return {
      barrierType:
        "Redundant requirement weighting: repeats the same criterion multiple times across sections.",
      disproportionateImpact:
        "Repeated criteria can over-weight a single preference during screening and obscure core competencies for applicants reviewing the brief.",
      requiredReview:
        "Consolidate duplicate statements into one clear, measurable essential or preferred requirement.",
    };
  }
  return {
    barrierType:
      "Potential criteria inconsistency or clarity risk requiring structured rubric alignment.",
    disproportionateImpact:
      "Ambiguous or uncalibrated criteria reduce inter-rater reliability across diverse candidate pools and should be verified against job-related competencies.",
    requiredReview:
      "Confirm job-relatedness with the hiring lead and verify rubric anchors before publishing.",
  };
}

export function RoleImprovementStudio({
  role,
  isSavingDraft,
  isRegenerating,
  isApproving,
  onSaveDraft,
  onRegenerate,
  onApprove,
  onReviewFinding,
}: RoleImprovementStudioProps) {
  const [editedRevised, setEditedRevised] = useState(role.revised_description);
  const [activeTab, setActiveTab] = useState<StudioTab>("findings");
  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(
    role.findings[0]?.id ?? null
  );
  const [reviewerName, setReviewerName] = useState("Priya Nair");
  const [approvalNotes, setApprovalNotes] = useState("");
  const [showApproveBox, setShowApproveBox] = useState(false);
  const [showFullEditor, setShowFullEditor] = useState(false);
  const [editingInsightId, setEditingInsightId] = useState<string | null>(null);
  const [insightDraftText, setInsightDraftText] = useState("");
  const [busyFindingId, setBusyFindingId] = useState<string | null>(null);

  const selectedFinding: FindingResponse | null =
    role.findings.find((f) => f.id === selectedFindingId) ??
    role.findings[0] ??
    null;

  async function handleFindingAction(
    finding: FindingResponse,
    status: "accepted" | "dismissed"
  ) {
    setBusyFindingId(finding.id);
    try {
      await onReviewFinding(finding.id, {
        review_status: status,
        review_rationale:
          status === "accepted"
            ? `Accepted Clara recommendation: ${finding.suggested_revision ?? finding.rationale}`
            : "Reviewed and retained original phrasing with hiring manager confirmation.",
        reviewed_by: reviewerName.trim() || "HR Reviewer",
      });
    } finally {
      setBusyFindingId(null);
    }
  }

  function renderHighlightedOriginal() {
    if (!selectedFinding) {
      return (
        <pre className="whitespace-pre-wrap font-sans text-xs leading-6 text-[#141414]">
          {role.original_description}
        </pre>
      );
    }
    const { char_start, char_end } = selectedFinding;
    const text = role.original_description;
    if (char_start < 0 || char_end <= char_start || char_end > text.length) {
      return (
        <pre className="whitespace-pre-wrap font-sans text-xs leading-6 text-[#141414]">
          {text}
        </pre>
      );
    }
    return (
      <pre className="whitespace-pre-wrap font-sans text-xs leading-6 text-[#141414]">
        {text.slice(0, char_start)}
        <mark className="rounded bg-[#141414]/20 px-1 py-0.5 font-semibold text-[#141414] ring-1 ring-[#141414]">
          {text.slice(char_start, char_end)}
        </mark>
        {text.slice(char_end)}
      </pre>
    );
  }

  const guidance = selectedFinding
    ? buildContextualGuidance(selectedFinding)
    : null;

  return (
    <section
      aria-label="JD Improvement Workspace"
      className="space-y-6 rounded-[20px] border border-[#E7E7E7] bg-[#FFFFFF] p-6 shadow-[0_14px_34px_-12px_rgba(20,20,20,0.10)]"
    >
      {/* Document Studio Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E7E7E7] pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-semibold text-[#141414]">
              {role.title}
            </h2>
            <StatusBadge
              variant={role.status === "approved" ? "black" : "orange"}
              label={role.status === "approved" ? "Approved" : "Needs Review"}
              showDot
            />
            <StatusBadge variant="neutral" label={`Rubric v${role.rubric_version}`} />
            <StatusBadge variant="neutral" label="Synthetic demo data" />
          </div>
          <p className="mt-1 text-xs text-[#7A7A7A]">
            {role.role_family} · {role.seniority} · {role.finding_count} findings (
            {role.open_finding_count} open)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void onRegenerate()}
            disabled={isRegenerating || isSavingDraft || isApproving}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E7E7E7] bg-[#F6F6F6] px-4 py-2 text-xs font-medium text-[#141414] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#141414] disabled:opacity-60"
          >
            <RefreshCwIcon
              className={`h-3.5 w-3.5 ${isRegenerating ? "animate-spin" : ""}`}
            />
            <span>{isRegenerating ? "Regenerating..." : "Regenerate"}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              void onSaveDraft({
                revised_description: editedRevised,
                saved_by: reviewerName.trim() || "HR Reviewer",
                notes: approvalNotes.trim() || null,
              })
            }
            disabled={isSavingDraft || isRegenerating || isApproving}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#141414] bg-[#FFFFFF] px-4 py-2 text-xs font-medium text-[#141414] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#F6F6F6] disabled:opacity-60"
          >
            <span>{isSavingDraft ? "Saving..." : "Save Draft"}</span>
          </button>

          <a
            href={getRoleExportUrl(role.id, "pdf")}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E7E7E7] bg-[#FFFFFF] px-3.5 py-2 text-xs font-medium text-[#141414] hover:border-[#141414]"
          >
            Download PDF
          </a>
          <a
            href={getRoleExportUrl(role.id, "docx")}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E7E7E7] bg-[#FFFFFF] px-3.5 py-2 text-xs font-medium text-[#141414] hover:border-[#141414]"
          >
            Download DOCX
          </a>
          <button
            type="button"
            onClick={() => setShowApproveBox((prev) => !prev)}
            disabled={isApproving || isRegenerating}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#141414] px-4 py-2 text-xs font-medium text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#141414] disabled:opacity-60"
          >
            <ShieldCheckIcon className="h-3.5 w-3.5" />
            <span>Approve Final Version</span>
          </button>
        </div>
      </div>

      {/* Inline Approval Panel */}
      {showApproveBox ? (
        <div className="rounded-2xl border border-[#141414] bg-[#F6F6F6] p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#141414] uppercase">
                Reviewer Name
              </label>
              <input
                type="text"
                value={reviewerName}
                onChange={(e) => setReviewerName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-2 text-xs text-[#141414] focus:border-[#141414] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-[#141414] uppercase">
                Approval Notes (Optional)
              </label>
              <input
                type="text"
                value={approvalNotes}
                onChange={(e) => setApprovalNotes(e.target.value)}
                placeholder="Confirm rubric alignment and inclusive criteria..."
                className="mt-1 w-full rounded-xl border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-2 text-xs text-[#141414] focus:border-[#141414] focus:outline-none"
              />
            </div>
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowApproveBox(false)}
              className="rounded-full border border-[#E7E7E7] bg-[#FFFFFF] px-3.5 py-1.5 text-xs font-medium text-[#7A7A7A]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() =>
                void onApprove({
                  revised_description: editedRevised,
                  rubric: role.rubric,
                  reviewer_name: reviewerName.trim() || "HR Reviewer",
                  approval_notes: approvalNotes.trim() || null,
                }).then(() => setShowApproveBox(false))
              }
              disabled={isApproving}
              className="rounded-full bg-[#141414] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#141414] disabled:opacity-60"
            >
              {isApproving ? "Approving..." : "Confirm & Lock Rubric"}
            </button>
          </div>
        </div>
      ) : null}

      {/* Concise Visual Clara Insight Cards (Replacing large full-JD text walls) */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#141414]">
              Clara Insight Cards ({role.findings.length})
            </h3>
            <p className="text-xs text-[#7A7A7A]">
              Accept, reject, or edit individual wording changes before approving or exporting
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowFullEditor((prev) => !prev)}
            className="rounded-full border border-[#E7E7E7] bg-[#F6F6F6] px-3.5 py-1.5 text-xs font-semibold text-[#141414] hover:border-[#141414]"
          >
            {showFullEditor ? "Hide Full JD Document" : "Open Full JD Editor"}
          </button>
        </div>

        {role.findings.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {role.findings.map((finding) => {
              const info = buildContextualGuidance(finding);
              const isEditingThis = editingInsightId === finding.id;
              return (
                <article
                  key={finding.id}
                  className="flex flex-col justify-between rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-4 shadow-[0_8px_22px_-8px_rgba(20,20,20,0.08)]"
                >
                  <div className="space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E7E7] pb-2">
                      <span className="font-bold capitalize text-[#141414]">
                        {finding.category.replaceAll("_", " ")}
                      </span>
                      <StatusBadge
                        variant={
                          finding.review_status === "accepted"
                            ? "black"
                            : "neutral"
                        }
                        label={finding.review_status.replaceAll("_", " ")}
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div className="rounded-xl border border-[#E7E7E7] bg-[#F6F6F6] p-2.5">
                        <p className="text-[10px] font-semibold uppercase text-[#7A7A7A]">
                          Original Excerpt
                        </p>
                        <p className="mt-1 italic text-[#141414]">
                          &ldquo;{finding.excerpt}&rdquo;
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#141414]/25 bg-[#FFFFFF] p-2.5">
                        <p className="text-[10px] font-semibold uppercase text-[#141414]">
                          Suggested Replacement
                        </p>
                        {isEditingThis ? (
                          <textarea
                            rows={2}
                            value={insightDraftText}
                            onChange={(e) => setInsightDraftText(e.target.value)}
                            className="mt-1 w-full rounded border border-[#141414] p-1.5 text-xs text-[#141414]"
                          />
                        ) : (
                          <p className="mt-1 font-medium text-[#141414]">
                            {finding.suggested_revision ?? "Remove or reframe around observable skills."}
                          </p>
                        )}
                      </div>
                    </div>

                    <p className="text-[#141414]">
                      <span className="font-semibold">Why Clara changed it: </span>
                      {finding.rationale}
                    </p>
                    <p className="text-[#7A7A7A]">
                      <span className="font-semibold text-[#141414]">Fairness implication: </span>
                      {info.barrierType}
                    </p>
                    <p className="text-[11px] font-medium text-[#7A7A7A]">
                      Competency:{" "}
                      {role.rubric?.criteria[0]?.competency_name ?? role.role_family}
                    </p>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#E7E7E7] pt-3">
                    <button
                      type="button"
                      disabled={busyFindingId === finding.id}
                      onClick={() => {
                        if (finding.suggested_revision) {
                          setEditedRevised((prev) =>
                            prev.replace(
                              finding.excerpt,
                              isEditingThis && insightDraftText.trim()
                                ? insightDraftText.trim()
                                : finding.suggested_revision!
                            )
                          );
                        }
                        setEditingInsightId(null);
                        void handleFindingAction(finding, "accepted");
                      }}
                      className="rounded-full bg-[#141414] px-3 py-1 text-[11px] font-semibold text-white disabled:opacity-50"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      disabled={busyFindingId === finding.id}
                      onClick={() => void handleFindingAction(finding, "dismissed")}
                      className="rounded-full border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-1 text-[11px] font-semibold text-[#141414] hover:border-[#141414] disabled:opacity-50"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (isEditingThis) {
                          setEditingInsightId(null);
                        } else {
                          setInsightDraftText(
                            finding.suggested_revision ?? finding.excerpt
                          );
                          setEditingInsightId(finding.id);
                        }
                      }}
                      className="rounded-full border border-[#E7E7E7] bg-[#F6F6F6] px-3 py-1 text-[11px] font-semibold text-[#141414] hover:border-[#141414]"
                    >
                      {isEditingThis ? "Done" : "Edit"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : null}

        {showFullEditor ? (
          <div className="grid grid-cols-1 gap-5 pt-2 lg:grid-cols-2">
            <div className="overflow-hidden rounded-[18px] border border-[#E7E7E7] bg-[#F6F6F6]">
              <div className="bg-[#141414] px-4 py-3 text-xs font-semibold text-white">
                Original Job Description (Preserved)
              </div>
              <div className="max-h-72 overflow-y-auto p-4">
                {renderHighlightedOriginal()}
              </div>
            </div>

            <div className="overflow-hidden rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF]">
              <div className="border-b border-[#E7E7E7] bg-[#F6F6F6] px-4 py-3 text-xs font-semibold text-[#141414]">
                Improved Job Description (Editable)
              </div>
              <div className="p-4">
                <textarea
                  value={editedRevised}
                  onChange={(e) => setEditedRevised(e.target.value)}
                  rows={12}
                  aria-label="Improved job description editor"
                  className="w-full rounded-xl border border-[#E7E7E7] bg-[#F6F6F6] p-3 text-xs leading-6 text-[#141414] focus:border-[#141414] focus:bg-[#FFFFFF] focus:outline-none"
                />
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Clara's Audit & Contextual Explanation Tabs */}
      <div className="space-y-4">
        <div className="flex flex-wrap gap-1.5 border-b border-[#E7E7E7] pb-2.5">
          {(
            [
              ["findings", `Clara's Explanations (${role.findings.length})`],
              [
                "requirements",
                `Requirements (${role.extracted_data.requirements.length})`,
              ],
              ["rubric", `Competencies & Rubric (${role.competencies.length})`],
              ["history", `Version & Audit History (${role.audit_events.length})`],
            ] as const
          ).map(([tabKey, label]) => (
            <button
              key={tabKey}
              type="button"
              onClick={() => setActiveTab(tabKey)}
              className={`rounded-full px-4 py-1.5 text-xs font-medium transition-colors ${
                activeTab === tabKey
                  ? "bg-[#141414] text-white"
                  : "bg-[#F6F6F6] text-[#7A7A7A] hover:text-[#141414]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {activeTab === "findings" ? (
          role.findings.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-[#E7E7E7] bg-[#F6F6F6] p-6 text-center text-xs text-[#7A7A7A]">
              No criteria integrity findings flagged for this role.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <ul className="space-y-2.5 lg:col-span-5">
                {role.findings.map((finding) => {
                  const isActive = selectedFinding?.id === finding.id;
                  return (
                    <li key={finding.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedFindingId(finding.id)}
                        className={`w-full rounded-2xl border p-4 text-left transition-all duration-200 hover:-translate-y-0.5 ${
                          isActive
                            ? "border-[#141414] bg-[#FFFFFF] shadow-[0_10px_24px_-8px_rgba(20,20,20,0.14)]"
                            : "border-[#E7E7E7] bg-[#F6F6F6] hover:border-[#141414] hover:bg-[#FFFFFF]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wide text-[#7A7A7A]">
                            {finding.severity}
                          </span>
                          <span className="text-[11px] font-medium text-[#7A7A7A] capitalize">
                            {finding.review_status.replaceAll("_", " ")}
                          </span>
                        </div>
                        <p className="mt-2 line-clamp-2 text-xs font-semibold text-[#141414]">
                          &ldquo;{finding.excerpt}&rdquo;
                        </p>
                        <p className="mt-1 text-[11px] text-[#7A7A7A] capitalize">
                          {finding.category.replaceAll("_", " ")}
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>

              {selectedFinding && guidance ? (
                <div className="overflow-hidden rounded-[18px] border border-[#141414] bg-[#FFFFFF] shadow-[0_12px_30px_-10px_rgba(20,20,20,0.12)] lg:col-span-7">
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-[#141414] px-5 py-3.5 text-white">
                    <span className="text-xs font-semibold tracking-wide uppercase">
                      Clara&apos;s Contextual Fairness &amp; Integrity Explanation
                    </span>
                    <span className="rounded-full bg-[#141414] px-2.5 py-0.5 text-[10px] font-semibold text-white">
                      Span chars {selectedFinding.char_start}–{selectedFinding.char_end}
                    </span>
                  </div>

                  <div className="space-y-4 p-5 text-xs">
                    {/* 1. Flagged wording */}
                    <div className="rounded-xl border border-[#141414]/35 bg-[#F6F6F6] p-3.5">
                      <p className="text-[10px] font-semibold tracking-wider text-[#141414] uppercase">
                        1. Flagged Wording or Requirement
                      </p>
                      <blockquote className="mt-1 font-medium italic text-[#141414]">
                        &ldquo;{selectedFinding.excerpt}&rdquo;
                      </blockquote>
                    </div>

                    {/* 2. Integrity concern + 3. Barrier/Subjective */}
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      <div className="rounded-xl border border-[#E7E7E7] bg-[#F6F6F6] p-3.5">
                        <p className="text-[10px] font-semibold tracking-wider text-[#141414] uppercase">
                          2. Why It Creates an Integrity Concern
                        </p>
                        <p className="mt-1.5 leading-5 text-[#7A7A7A]">
                          {selectedFinding.rationale}
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#E7E7E7] bg-[#F6F6F6] p-3.5">
                        <p className="text-[10px] font-semibold tracking-wider text-[#141414] uppercase">
                          3. Barrier / Subjective Standard Risk
                        </p>
                        <p className="mt-1.5 leading-5 text-[#7A7A7A]">
                          {guidance.barrierType}
                        </p>
                      </div>
                    </div>

                    {/* 4. Disproportionate impact */}
                    <div className="rounded-xl border border-[#E7E7E7] bg-[#FFFFFF] p-3.5">
                      <p className="text-[10px] font-semibold tracking-wider text-[#141414] uppercase">
                        4. Potential Disproportionate Impact (Risk Assessment)
                      </p>
                      <p className="mt-1.5 leading-5 text-[#7A7A7A]">
                        {guidance.disproportionateImpact}
                      </p>
                    </div>

                    {/* 5. Recommended improvement + 6. Required evidence */}
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      <div className="rounded-xl border border-[#141414]/30 bg-[#FFFFFF] p-3.5">
                        <p className="text-[10px] font-semibold tracking-wider text-[#141414] uppercase">
                          5. Recommended Improvement
                        </p>
                        <p className="mt-1.5 leading-5 font-medium text-[#141414]">
                          {selectedFinding.suggested_revision ??
                            "Replace with measurable, job-related competency criteria."}
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#E7E7E7] bg-[#F6F6F6] p-3.5">
                        <p className="text-[10px] font-semibold tracking-wider text-[#141414] uppercase">
                          6. Evidence &amp; Review Needed
                        </p>
                        <p className="mt-1.5 leading-5 text-[#7A7A7A]">
                          {guidance.requiredReview}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 border-t border-[#E7E7E7] pt-3">
                      <button
                        type="button"
                        onClick={() =>
                          void handleFindingAction(selectedFinding, "accepted")
                        }
                        disabled={busyFindingId === selectedFinding.id}
                        className="rounded-full bg-[#141414] px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#141414] disabled:opacity-60"
                      >
                        Accept Suggestion
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleFindingAction(selectedFinding, "dismissed")
                        }
                        disabled={busyFindingId === selectedFinding.id}
                        className="rounded-full border border-[#E7E7E7] bg-[#FFFFFF] px-4 py-1.5 text-xs font-medium text-[#141414] hover:border-[#141414] disabled:opacity-60"
                      >
                        Reject Suggestion
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          )
        ) : null}

        {activeTab === "requirements" ? (
          <div className="overflow-x-auto rounded-2xl border border-[#E7E7E7]">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E7E7E7] bg-[#F6F6F6] text-[11px] font-semibold text-[#7A7A7A] uppercase">
                  <th className="px-4 py-2.5">Requirement</th>
                  <th className="px-4 py-2.5">Classification</th>
                  <th className="px-4 py-2.5">Justification &amp; Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E7E7]">
                {role.extracted_data.requirements.map((req, idx) => (
                  <tr key={`${req.text}-${idx}`} className="hover:bg-[#F6F6F6]/60">
                    <td className="px-4 py-3 font-medium text-[#141414]">
                      {req.text}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        variant={
                          req.classification === "essential" ? "black" : "neutral"
                        }
                        label={req.classification}
                      />
                    </td>
                    <td className="px-4 py-3 text-[#7A7A7A]">
                      <div>{req.justification_note}</div>
                      <div className="mt-1 text-[11px] italic">
                        &ldquo;{req.excerpt}&rdquo;
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {activeTab === "rubric" ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {role.rubric.criteria.map((crit) => (
              <div
                key={crit.competency_key}
                className="rounded-2xl border border-[#E7E7E7] bg-[#F6F6F6] p-4 transition-all duration-200 hover:border-[#141414] hover:bg-[#FFFFFF]"
              >
                <h4 className="text-xs font-semibold text-[#141414]">
                  {crit.competency_name}
                </h4>
                <p className="mt-1 text-xs text-[#7A7A7A]">
                  {crit.question_prompt}
                </p>
                <div className="mt-3 space-y-1 text-[11px] text-[#141414]">
                  <p>
                    <span className="font-semibold">Meets Bar (3):</span>{" "}
                    {crit.scoring_anchors.level_3_meets_bar}
                  </p>
                  <p>
                    <span className="font-semibold text-[#141414]">
                      Exceeds Bar (4):
                    </span>{" "}
                    {crit.scoring_anchors.level_4_exceeds_bar}
                  </p>
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {activeTab === "history" ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {role.audit_events.map((ev, idx) => {
              const isApproved = ev.action === "approved";
              const isRegen = ev.action === "regenerated";
              return (
                <div
                  key={ev.id}
                  className={`rounded-2xl border p-4 transition-all duration-200 hover:-translate-y-0.5 ${
                    isApproved
                      ? "border-[#141414] bg-[#141414] text-white"
                      : isRegen
                        ? "border-[#141414]/50 bg-[#F6F6F6] text-[#141414]"
                        : "border-[#E7E7E7] bg-[#F6F6F6] text-[#141414]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge
                      variant={
                        isApproved ? "orange" : isRegen ? "critical" : "black"
                      }
                      label={`Event #${idx + 1} · ${ev.action.replaceAll("_", " ")}`}
                    />
                    <span
                      className={`text-[11px] ${
                        isApproved ? "text-[#D4D4D4]" : "text-[#7A7A7A]"
                      }`}
                    >
                      {new Date(ev.created_at).toLocaleString()}
                    </span>
                  </div>
                  <p
                    className={`mt-2 text-xs font-medium ${
                      isApproved ? "text-white" : "text-[#141414]"
                    }`}
                  >
                    Recorded by {ev.actor}
                  </p>
                </div>
              );
            })}
          </div>
        ) : null}
      </div>
    </section>
  );
}
