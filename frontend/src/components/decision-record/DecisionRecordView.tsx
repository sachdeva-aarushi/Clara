"use client";

import { StatusBadge } from "@/components/shared";
import { AlertTriangleIcon, FileTextIcon, ShieldCheckIcon } from "@/components/shared/icons";
import type {
  DecisionRecordDetailResponse,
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
    record.candidate_facing_summary,
  ];
  return lines.join("\n");
}

export function DecisionRecordView({
  record,
  isSigningOff,
  signOffError,
  onReviewFinding,
  onSignOff,
}: DecisionRecordViewProps) {
  const snap = record.compiled_snapshot;

  return (
    <div className="space-y-6">
      <div className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge variant="teal" label="Synthetic demo data" showDot />
              <StatusBadge variant="navy" label={`Record v${record.record_version}`} />
              <StatusBadge variant="navy" label={`Rubric v${record.rubric_version}`} />
              <StatusBadge
                variant={
                  record.status === "approved"
                    ? "ok"
                    : record.status === "changes_requested"
                    ? "critical"
                    : "warning"
                }
                label={record.status.replace(/_/g, " ")}
                showDot
              />
            </div>
            <h2 className="font-serif text-xl font-normal text-[#0F172A]">
              {snap.candidate_name} ({snap.candidate_code}) — {snap.role_title}
            </h2>
            <p className="text-xs text-[#526987]">
              {snap.role_family} · {snap.seniority} · Role Status:{" "}
              {snap.role_status.replace(/_/g, " ")} · Generated via{" "}
              <code className="font-mono">
                {record.ai_provider}/{record.ai_model}
              </code>
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#183B63] bg-[#183B63] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#152F4D]"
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
              className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:border-[#183B63]"
            >
              Export Markdown
            </button>
            <button
              type="button"
              onClick={() =>
                downloadBlob(
                  `decision-record-${snap.candidate_code.toLowerCase()}.json`,
                  JSON.stringify(record, null, 2),
                  "application/json;charset=utf-8"
                )
              }
              className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:border-[#183B63]"
            >
              Export JSON
            </button>
          </div>
        </div>

        <div className="flex items-start gap-2.5 rounded border border-[#CBD5E1] bg-[#F8FAFC] p-3 text-xs text-[#526987]">
          <ShieldCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#183B63]" />
          <p>
            <span className="font-semibold text-[#0F172A]">
              Non-Selection Assurance Boundary:
            </span>{" "}
            Clara compiles evidence and reviewer resolutions for transparency. It
            does not select, reject, rank, or recommend candidates.
          </p>
        </div>
      </div>

      {!record.is_complete ? (
        <section
          aria-label="Completeness and Blocking Items"
          className="rounded-md border border-[#B45309]/40 bg-[#FFFFFF] p-5 shadow-xs space-y-3"
        >
          <div className="flex items-center gap-2 text-[#B45309]">
            <AlertTriangleIcon className="h-4 w-4 shrink-0" />
            <h3 className="text-sm font-semibold">
              Incomplete Record — Human Approval Blocked
            </h3>
          </div>
          <ul className="list-disc space-y-1 pl-5 text-sm text-[#0F172A]">
            {record.blocking_reasons.map((reason, idx) => (
              <li key={idx}>{reason}</li>
            ))}
          </ul>
          {record.missing_evidence.length > 0 ? (
            <div className="grid grid-cols-1 gap-2 pt-1 md:grid-cols-2">
              {record.missing_evidence.map((item) => (
                <div
                  key={item.code}
                  className="rounded border border-[#CBD5E1] bg-[#F8FAFC] p-2.5 text-xs"
                >
                  <p className="font-semibold text-[#0F172A]">
                    Missing ({item.source}): {item.code}
                  </p>
                  <p className="mt-0.5 text-[#526987]">{item.message}</p>
                </div>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      <section
        aria-labelledby="rationale-draft-heading"
        className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-5 shadow-xs space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#CBD5E1] pb-3">
          <div>
            <h2
              id="rationale-draft-heading"
              className="font-serif text-lg font-normal text-[#0F172A]"
            >
              Evidence-Grounded Rationale Draft
            </h2>
            <p className="mt-0.5 text-xs text-[#526987]">
              Generated strictly from persisted role, transcript, and evaluation
              inputs. Every competency claim cites a stored source or is marked
              missing.
            </p>
          </div>
          <StatusBadge
            variant={
              record.candidate_explanation_unlocked ? "ok" : "warning"
            }
            label={
              record.candidate_explanation_unlocked
                ? "Candidate Explanation Unlocked"
                : "Candidate Explanation Locked"
            }
            showDot
          />
        </div>

        <div className="rounded border border-[#CBD5E1] bg-[#F8FAFC] p-4 space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#526987]">
            Executive Summary
          </p>
          <p className="text-sm leading-6 text-[#0F172A]">
            {record.rationale_draft.executive_summary}
          </p>
        </div>

        <div className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[#526987]">
            Competency-by-Competency Grounded Assessments (
            {record.rationale_draft.competency_assessments.length})
          </h3>
          {record.rationale_draft.competency_assessments.map((item, idx) => (
            <div
              key={`${item.competency_key}-${idx}`}
              className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-3.5 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-[#0F172A]">
                    {item.competency_name}
                  </span>
                  {item.rubric_score !== null ? (
                    <StatusBadge
                      variant="navy"
                      label={`Score ${item.rubric_score}/4`}
                    />
                  ) : null}
                </div>
                <StatusBadge
                  variant={item.source_type === "missing" ? "warning" : "teal"}
                  label={
                    item.source_type === "missing"
                      ? "Missing Evidence"
                      : item.source_type.replace(/_/g, " ")
                  }
                />
              </div>
              <p className="text-sm text-[#0F172A]">{item.evidence_summary}</p>
              <p className="rounded border-l-2 border-[#0F766E] bg-[#F8FAFC] px-3 py-1.5 font-mono text-xs text-[#526987]">
                {item.source_type === "missing"
                  ? "No stored source excerpt available."
                  : `"${item.source_excerpt}" (chars ${item.char_start ?? 0}–${item.char_end ?? 0})`}
              </p>
            </div>
          ))}
        </div>

        <div className="rounded border border-[#CBD5E1] bg-[#F8FAFC] p-4 space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#526987]">
            Evidence Gaps &amp; Follow-Up Note
          </p>
          <p className="text-sm text-[#0F172A]">
            {record.rationale_draft.evidence_gaps_note}
          </p>
        </div>

        <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#183B63]">
              Candidate-Facing Explanation Draft
            </p>
            <span className="text-xs text-[#526987]">
              {record.candidate_explanation_unlocked
                ? "Approved for sharing"
                : "Requires human approval before sharing"}
            </span>
          </div>
          <p className="text-sm leading-6 text-[#0F172A]">
            {record.candidate_facing_summary}
          </p>
        </div>
      </section>

      <section
        aria-labelledby="compiled-inputs-heading"
        className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-5 shadow-xs space-y-5"
      >
        <div className="border-b border-[#CBD5E1] pb-3">
          <h2
            id="compiled-inputs-heading"
            className="font-serif text-lg font-normal text-[#0F172A]"
          >
            Compiled Role, Rubric, Scores &amp; Transcript Evidence
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="space-y-2 rounded border border-[#CBD5E1] bg-[#F8FAFC] p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#526987]">
              Role Criteria &amp; Approved Brief (Rubric v{snap.rubric_version})
            </p>
            <p className="whitespace-pre-wrap text-xs leading-5 text-[#0F172A]">
              {snap.role_revised_description}
            </p>
          </div>

          <div className="space-y-3 rounded border border-[#CBD5E1] bg-[#F8FAFC] p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#526987]">
              Human Evaluation Scores &amp; Comments (
              {snap.evaluator_name ?? "No Evaluator"})
            </p>
            {snap.evaluation_scores.length === 0 ? (
              <p className="text-xs text-[#B45309]">
                No human-entered evaluation scores stored.
              </p>
            ) : (
              <ul className="space-y-1.5 text-xs">
                {snap.evaluation_scores.map((score) => (
                  <li
                    key={score.competency_key}
                    className="flex items-center justify-between gap-2 rounded border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 py-1.5"
                  >
                    <span className="font-medium text-[#0F172A]">
                      {score.competency_name}
                    </span>
                    <span className="font-mono font-semibold text-[#183B63]">
                      {score.score}/4
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {snap.evaluation_comments ? (
              <p className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-2.5 text-xs leading-5 text-[#0F172A]">
                {snap.evaluation_comments}
              </p>
            ) : null}
          </div>
        </div>

        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[#526987]">
            Verified Transcript Evidence ({snap.extracted_evidence.length})
          </h3>
          {snap.extracted_evidence.length === 0 ? (
            <p className="rounded border border-[#CBD5E1] bg-[#F8FAFC] p-3 text-xs text-[#B45309]">
              No transcript-to-competency evidence extracted yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {snap.extracted_evidence.map((ev, idx) => (
                <div
                  key={`${ev.competency_key}-${idx}`}
                  className="rounded border border-[#CBD5E1] bg-[#F8FAFC] p-3 text-xs space-y-1"
                >
                  <p className="font-semibold text-[#183B63]">
                    Q{ev.question_index} · {ev.competency_name}
                  </p>
                  <p className="text-[#0F172A]">{ev.summary}</p>
                  <p className="font-mono text-[11px] text-[#526987]">
                    &ldquo;{ev.excerpt}&rdquo; ({ev.char_start}–{ev.char_end})
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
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
        onSignOff={onSignOff}
      />
    </div>
  );
}
