"use client";

import { useState } from "react";
import { openTalkToClara } from "@/components/layout/TalkToClaraWidget";
import { StatusBadge } from "@/components/shared";
import {
  AlertTriangleIcon,
  FileTextIcon,
  ShieldCheckIcon,
} from "@/components/shared/icons";
import type {
  DecisionRecordDetailResponse,
  DecisionRecordDraftUpdateRequest,
  DecisionRecordSignOffRequest,
  FindingReviewRequest,
} from "@/types/api";
import { DecisionSignOffPanel } from "./DecisionSignOffPanel";
import { FindingResolutionList } from "./FindingResolutionList";

interface DecisionRecordViewProps {
  record: DecisionRecordDetailResponse;
  isSigningOff: boolean;
  signOffError: { code?: string; message: string; detail?: string | null } | null;
  onReviewFinding: (
    findingId: string,
    payload: FindingReviewRequest
  ) => Promise<void>;
  onSaveDraft?: (payload: DecisionRecordDraftUpdateRequest) => Promise<void>;
  onSignOff: (payload: DecisionRecordSignOffRequest) => Promise<void>;
}

function downloadBlob(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function buildMarkdownExport(record: DecisionRecordDetailResponse): string {
  const snap = record.compiled_snapshot;
  const lines = [
    `# Clara Decision Record — ${snap.candidate_name} (${snap.candidate_code})`,
    "",
    "**Disclosure:** Synthetic demo data (Northstar Technologies). Clara compiles evidence for human review and does not select, reject, rank, or recommend candidates.",
    "",
    `- **Record ID:** ${record.id}`,
    `- **Status:** ${record.status} (Record v${record.record_version})`,
    `- **Role:** ${snap.role_title} (${snap.role_family}, ${snap.seniority}, Rubric v${snap.rubric_version}, Role Status: ${snap.role_status})`,
    `- **Candidate Explanation Unlocked:** ${record.candidate_explanation_unlocked ? "Yes" : "No"}`,
    "",
    "## Executive Rationale Summary",
    record.rationale_draft.executive_summary,
    "",
    "## Evidence Gaps Note",
    record.rationale_draft.evidence_gaps_note,
    "",
    "## Human-Entered Rubric Scores",
    ...snap.evaluation_scores.map(
      (s) => `- **${s.competency_name}:** ${s.score}/4${s.notes ? ` — ${s.notes}` : ""}`
    ),
    "",
    "## Competency Assessments (Source-Grounded)",
    ...record.rationale_draft.competency_assessments.map(
      (a) =>
        `- **${a.competency_name}** (${a.source_type}): ${a.evidence_summary} | Excerpt: "${a.source_excerpt}"`
    ),
    "",
    "## Candidate-Facing Explanation",
    record.candidate_explanation_unlocked
      ? record.candidate_facing_summary
      : "[Locked until human reviewer approves this decision record and unlocks candidate explanation]",
  ];
  return lines.join("\n");
}

export function DecisionRecordView({
  record,
  isSigningOff,
  signOffError,
  onReviewFinding,
  onSaveDraft,
  onSignOff,
}: DecisionRecordViewProps) {
  const snap = record.compiled_snapshot;
  const [showAssessments, setShowAssessments] = useState(false);
  const [showCompiledInputs, setShowCompiledInputs] = useState(false);
  const workflowStateLabel = (record.workflow_state ?? record.status)
    .replace(/_/g, " ")
    .toUpperCase();

  return (
    <div className="space-y-6">
      {/* Prominent Solid Black Enterprise Audit Document Header */}
      <div className="overflow-hidden rounded-[20px] border border-[#141414] bg-[#FFFFFF] shadow-[0_14px_34px_-12px_rgba(20,20,20,0.16)]">
        <div className="bg-[#141414] p-6 text-white">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge
                  variant={
                    record.status === "approved"
                      ? "ok"
                      : record.status === "changes_requested"
                        ? "critical"
                        : "orange"
                  }
                  label={workflowStateLabel}
                  showDot
                />
                {record.final_decision ? (
                  <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-xs font-medium text-white">
                    {record.final_decision}
                  </span>
                ) : null}
                <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-xs font-medium text-white">
                  Record v{record.record_version}
                </span>
                <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-xs font-medium text-white">
                  Rubric v{record.rubric_version}
                </span>
                <span className="rounded-full border border-white/15 px-2.5 py-0.5 text-xs text-[#D4D4D4]">
                  Synthetic demo data
                </span>
              </div>

              <h2 className="text-2xl font-semibold tracking-tight text-white">
                {snap.candidate_name}{" "}
                <span className="font-normal text-[#A3A3A3]">
                  ({snap.candidate_code})
                </span>{" "}
                — {snap.role_title}
              </h2>
              <p className="text-xs text-[#D4D4D4]">
                {snap.role_family} · {snap.seniority} · Role Status:{" "}
                {snap.role_status.replace(/_/g, " ")}
              </p>
            </div>

            <div className="no-print flex flex-wrap items-center gap-2 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#141414] px-4 py-2 text-xs font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-white hover:text-[#141414]"
              >
                <FileTextIcon className="h-3.5 w-3.5" />
                <span>Print / Save PDF</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadBlob(
                    `decision-record-${snap.candidate_code.toLowerCase()}.md`,
                    buildMarkdownExport(record),
                    "text/markdown;charset=utf-8"
                  )
                }
                className="rounded-full border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-white/20"
              >
                Export Markdown
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadBlob(
                    `decision-record-${snap.candidate_code.toLowerCase()}.json`,
                    JSON.stringify(
                      record.candidate_explanation_unlocked
                        ? record
                        : {
                            ...record,
                            candidate_facing_summary:
                              "[Locked until human reviewer approves this decision record]",
                          },
                      null,
                      2
                    ),
                    "application/json;charset=utf-8"
                  )
                }
                className="rounded-full border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-white/20"
              >
                Export JSON
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-start gap-2.5 bg-[#F6F6F6] px-6 py-3.5 text-xs text-[#7A7A7A]">
          <ShieldCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#141414]" />
          <p>
            <span className="font-semibold text-[#141414]">
              Human-Only Hiring Authority:
            </span>{" "}
            Clara compiles evidence and reviewer resolutions for transparency. It
            does not select, reject, rank, or recommend candidates.
          </p>
        </div>
      </div>

      {/* Incomplete-Record / Missing-Evidence Alert Strip */}
      {!record.is_complete ? (
        <section
          aria-label="Completeness and Blocking Items"
          className="rounded-[18px] border border-[#141414]/50 border-l-4 border-l-[#141414] bg-[#F6F6F6] p-5 shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08)] space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[#141414]">
              <AlertTriangleIcon className="h-4 w-4 shrink-0" />
              <h3 className="text-sm font-semibold">
                Incomplete Record — Human Approval Blocked Until Resolved
              </h3>
            </div>
            <StatusBadge variant="critical" label="Action Required" />
          </div>
          <ul className="list-disc space-y-1 pl-5 text-xs leading-5 text-[#141414]">
            {record.blocking_reasons.map((reason, idx) => (
              <li key={idx}>{reason}</li>
            ))}
          </ul>
          {record.missing_evidence.length > 0 ? (
            <div className="grid grid-cols-1 gap-3 pt-1 md:grid-cols-2">
              {record.missing_evidence.map((item) => (
                <div
                  key={item.code}
                  className="rounded-xl border border-[#141414]/30 bg-[#FFFFFF] p-3 text-xs"
                >
                  <p className="font-semibold text-[#141414]">
                    Missing ({item.source}): {item.code}
                  </p>
                  <p className="mt-0.5 text-[#7A7A7A]">{item.message}</p>
                </div>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      {/* AI-Generated Evidence-Grounded Rationale */}
      <section
        aria-labelledby="rationale-draft-heading"
        className="overflow-hidden rounded-[20px] border border-[#E7E7E7] bg-[#FFFFFF] shadow-[0_12px_30px_-10px_rgba(20,20,20,0.08)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E7E7] bg-[#141414] px-6 py-4 text-white">
          <div>
            <h2
              id="rationale-draft-heading"
              className="text-base font-semibold"
            >
              AI-Generated Evidence-Grounded Rationale Draft
            </h2>
            <p className="mt-0.5 text-xs text-[#D4D4D4]">
              Compiled strictly from persisted role, transcript, and evaluation inputs
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                openTalkToClara({
                  question: `Summarize the evidence and any open findings blocking sign-off for ${snap.candidate_name} (${snap.role_title}).`,
                  autoSend: true,
                })
              }
              className="rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[11px] font-semibold text-white transition-colors hover:border-[#141414] hover:bg-[#141414]"
            >
              Ask Clara
            </button>
            <StatusBadge
              variant={record.candidate_explanation_unlocked ? "ok" : "orange"}
              label={
                record.candidate_explanation_unlocked
                  ? "Candidate Explanation Unlocked"
                  : "Candidate Explanation Locked"
              }
              showDot
            />
          </div>
        </div>

        <div className="space-y-5 p-6">
          <div className="rounded-2xl border border-[#E7E7E7] bg-[#F6F6F6] p-4 space-y-1.5">
            <p className="text-[11px] font-semibold tracking-wider text-[#7A7A7A] uppercase">
              Executive Summary
            </p>
            <p className="text-sm leading-6 text-[#141414]">
              {record.rationale_draft.executive_summary}
            </p>
          </div>

          {/* Visual Competency Score Summary */}
          {snap.evaluation_scores.length > 0 ? (
            <div className="rounded-2xl border border-[#E7E7E7] bg-[#FFFFFF] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold tracking-wider text-[#7A7A7A] uppercase">
                  Visual Competency Score Summary ({snap.evaluator_name ?? "Evaluator"})
                </p>
                <span className="text-[11px] font-medium text-[#7A7A7A]">
                  Rubric Scale 0–4
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {snap.evaluation_scores.map((s) => (
                  <div
                    key={s.competency_key}
                    className="rounded-xl border border-[#E7E7E7] bg-[#F6F6F6] p-2.5"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-[#141414]">
                      <span className="truncate pr-2">{s.competency_name}</span>
                      <span
                        className={
                          s.score <= 2 ? "text-[#141414]" : "text-[#141414]"
                        }
                      >
                        {s.score}/4
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E7E7E7]">
                      <div
                        className={`h-full rounded-full ${
                          s.score <= 2 ? "bg-[#141414]" : "bg-[#141414]"
                        }`}
                        style={{ width: `${(s.score / 4) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[11px] font-semibold tracking-wider text-[#7A7A7A] uppercase">
                Competency-by-Competency Grounded Assessments (
                {record.rationale_draft.competency_assessments.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowAssessments((prev) => !prev)}
                className="rounded-full border border-[#E7E7E7] bg-[#F6F6F6] px-3 py-1 text-[11px] font-semibold text-[#141414] hover:border-[#141414]"
              >
                {showAssessments ? "Hide Assessments" : "Expand Evidence Assessments"}
              </button>
            </div>
            {showAssessments ? (
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {record.rationale_draft.competency_assessments.map((item, idx) => (
                <div
                  key={`${item.competency_key}-${idx}`}
                  className="rounded-2xl border border-[#E7E7E7] bg-[#FFFFFF] p-4 shadow-[0_6px_18px_-8px_rgba(20,20,20,0.06)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#141414] space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-[#141414]">
                        {item.competency_name}
                      </span>
                      {item.rubric_score !== null ? (
                        <StatusBadge
                          variant={item.rubric_score <= 2 ? "orange" : "black"}
                          label={`Score ${item.rubric_score}/4`}
                        />
                      ) : null}
                    </div>
                    <StatusBadge
                      variant={
                        item.source_type === "missing" ? "warning" : "neutral"
                      }
                      label={
                        item.source_type === "missing"
                          ? "Missing Evidence"
                          : item.source_type.replace(/_/g, " ")
                      }
                    />
                  </div>
                  <p className="text-xs leading-5 text-[#141414]">
                    {item.evidence_summary}
                  </p>
                  <p className="rounded-xl border-l-2 border-[#141414] bg-[#F6F6F6] px-3 py-2 font-mono text-[11px] text-[#7A7A7A]">
                    {item.source_type === "missing"
                      ? "No stored source excerpt available."
                      : `"${item.source_excerpt}" (chars ${item.char_start ?? 0}–${item.char_end ?? 0})`}
                  </p>
                </div>
              ))}
              </div>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-[#E7E7E7] bg-[#F6F6F6] p-4 space-y-1.5">
              <p className="text-[11px] font-semibold tracking-wider text-[#7A7A7A] uppercase">
                Evidence Gaps &amp; Follow-Up Note
              </p>
              <p className="text-xs leading-5 text-[#141414]">
                {record.rationale_draft.evidence_gaps_note}
              </p>
            </div>

            <div className="rounded-2xl border border-[#141414]/20 bg-[#FFFFFF] p-4 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-semibold tracking-wider text-[#141414] uppercase">
                  Candidate-Facing Explanation Draft
                </p>
                <span className="text-[11px] font-medium text-[#141414]">
                  {record.candidate_explanation_unlocked
                    ? "Approved for sharing"
                    : "Requires human approval before sharing"}
                </span>
              </div>
              <p className="text-xs leading-5 text-[#141414]">
                {record.candidate_facing_summary}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Collapsible Human-Entered Evaluations, Role Criteria & Transcript Evidence */}
      <section
        aria-labelledby="compiled-inputs-heading"
        className="rounded-[20px] border border-[#E7E7E7] bg-[#FFFFFF] p-6 shadow-[0_12px_30px_-10px_rgba(20,20,20,0.08)] space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2
              id="compiled-inputs-heading"
              className="text-base font-semibold text-[#141414]"
            >
              Approved Rubric, Human Scores &amp; Transcript Evidence
            </h2>
            <p className="mt-0.5 text-xs text-[#7A7A7A]">
              Rubric v{snap.rubric_version} · {snap.evaluation_scores.length} scores · {snap.extracted_evidence.length} transcript evidence items
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCompiledInputs((prev) => !prev)}
            className="rounded-full border border-[#E7E7E7] bg-[#F6F6F6] px-3.5 py-1.5 text-xs font-semibold text-[#141414] hover:border-[#141414]"
          >
            {showCompiledInputs
              ? "Hide Compiled Inputs"
              : "Expand Role Brief & Transcript Evidence"}
          </button>
        </div>

        {showCompiledInputs ? (
          <>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="space-y-2 rounded-2xl border border-[#E7E7E7] bg-[#F6F6F6] p-4">
            <p className="text-[11px] font-semibold tracking-wider text-[#141414] uppercase">
              Approved Role Brief (Rubric v{snap.rubric_version})
            </p>
            <p className="whitespace-pre-wrap text-xs leading-5 text-[#141414]">
              {snap.role_revised_description}
            </p>
          </div>

          <div className="space-y-3 rounded-2xl border border-[#E7E7E7] bg-[#F6F6F6] p-4">
            <p className="text-[11px] font-semibold tracking-wider text-[#141414] uppercase">
              Human Evaluation Scores &amp; Comments (
              {snap.evaluator_name ?? "No Evaluator"})
            </p>
            {snap.evaluation_scores.length === 0 ? (
              <p className="text-xs text-[#141414]">
                No human-entered evaluation scores stored.
              </p>
            ) : (
              <ul className="space-y-2 text-xs">
                {snap.evaluation_scores.map((score) => (
                  <li
                    key={score.competency_key}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-2"
                  >
                    <span className="font-medium text-[#141414]">
                      {score.competency_name}
                    </span>
                    <StatusBadge
                      variant={score.score <= 2 ? "orange" : "black"}
                      label={`${score.score} / 4`}
                    />
                  </li>
                ))}
              </ul>
            )}
            {snap.evaluation_comments ? (
              <p className="rounded-xl border border-[#E7E7E7] bg-[#FFFFFF] p-3 text-xs leading-5 text-[#141414]">
                {snap.evaluation_comments}
              </p>
            ) : null}
          </div>
        </div>

        <div className="space-y-2.5">
          <h3 className="text-[11px] font-semibold tracking-wider text-[#7A7A7A] uppercase">
            Verified Transcript Evidence ({snap.extracted_evidence.length})
          </h3>
          {snap.extracted_evidence.length === 0 ? (
            <p className="rounded-2xl border border-[#E7E7E7] bg-[#F6F6F6] p-4 text-xs text-[#141414]">
              No transcript-to-competency evidence extracted yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {snap.extracted_evidence.map((ev, idx) => (
                <div
                  key={`${ev.competency_key}-${idx}`}
                  className="rounded-2xl border border-[#E7E7E7] bg-[#F6F6F6] p-3.5 text-xs space-y-1.5"
                >
                  <p className="font-semibold text-[#141414]">
                    Q{ev.question_index} · {ev.competency_name}
                  </p>
                  <p className="text-[#141414]">{ev.summary}</p>
                  <p className="font-mono text-[11px] text-[#7A7A7A]">
                    &ldquo;{ev.excerpt}&rdquo; ({ev.char_start}–{ev.char_end})
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
          </>
        ) : null}
      </section>

      <FindingResolutionList
        unresolvedFindings={record.unresolved_findings}
        resolvedFindings={record.resolved_findings}
        onReviewFinding={onReviewFinding}
      />

      <DecisionSignOffPanel
        key={`${record.id}:${record.record_version}:${record.status}:${record.updated_at}`}
        record={record}
        isSigningOff={isSigningOff}
        signOffError={signOffError}
        onSaveDraft={onSaveDraft}
        onSignOff={onSignOff}
      />
    </div>
  );
}
