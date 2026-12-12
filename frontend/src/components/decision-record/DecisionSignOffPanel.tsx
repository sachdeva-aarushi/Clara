"use client";

import { useState, type FormEvent } from "react";
import { ErrorBanner, StatusBadge } from "@/components/shared";
import { CheckCircleIcon } from "@/components/shared/icons";
import type {
  AuditEventResponse,
  DecisionRecordDetailResponse,
  DecisionRecordSignOffRequest,
} from "@/types/api";

interface DecisionSignOffPanelProps {
  record: DecisionRecordDetailResponse;
  isSigningOff: boolean;
  signOffError: { code?: string; message: string; detail?: string | null } | null;
  onSignOff: (payload: DecisionRecordSignOffRequest) => Promise<void>;
}

export function DecisionSignOffPanel({
  record,
  isSigningOff,
  signOffError,
  onSignOff,
}: DecisionSignOffPanelProps) {
  const [reviewerName, setReviewerName] = useState(
    record.reviewed_by ?? "HR Lead"
  );
  const [reviewNotes, setReviewNotes] = useState(record.review_notes ?? "");
  const [executiveSummary, setExecutiveSummary] = useState(
    record.rationale_draft.executive_summary
  );
  const [evidenceGapsNote, setEvidenceGapsNote] = useState(
    record.rationale_draft.evidence_gaps_note
  );
  const [candidateSummary, setCandidateSummary] = useState(
    record.candidate_facing_summary
  );
  const [approveCandidateExplanation, setApproveCandidateExplanation] =
    useState(record.candidate_explanation_approved);
  const [localError, setLocalError] = useState<string | null>(null);

  async function submitAction(
    action: DecisionRecordSignOffRequest["action"]
  ) {
    setLocalError(null);
    if (reviewerName.trim().length < 2) {
      setLocalError("Enter a human reviewer name (at least 2 characters).");
      return;
    }
    if (reviewNotes.trim().length < 3) {
      setLocalError("Enter review notes explaining your sign-off action.");
      return;
    }

    await onSignOff({
      action,
      reviewer_name: reviewerName.trim(),
      review_notes: reviewNotes.trim(),
      rationale_draft: {
        executive_summary: executiveSummary.trim() || null,
        evidence_gaps_note: evidenceGapsNote.trim() || null,
      },
      candidate_facing_summary: candidateSummary.trim() || null,
      approve_candidate_explanation:
        action === "approve" ? approveCandidateExplanation : false,
    });
  }

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitAction("approve");
  }

  return (
    <section
      aria-labelledby="signoff-heading"
      className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-5 shadow-xs space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#CBD5E1] pb-3">
        <div>
          <h2
            id="signoff-heading"
            className="font-serif text-lg font-normal text-[#0F172A]"
          >
            Final Human Sign-Off &amp; Append-Only Audit Trail
          </h2>
          <p className="mt-0.5 text-xs text-[#526987]">
            Human approval is required before a candidate-facing explanation can
            be shared. Incomplete records or unresolved findings block final
            approval.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge
            variant="navy"
            label={`Record v${record.record_version}`}
          />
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
      </div>

      {record.status === "approved" && record.reviewed_by ? (
        <div className="flex items-start gap-2.5 rounded-md border border-[#059669]/30 bg-[#059669]/8 p-3.5 text-xs text-[#0F172A]">
          <CheckCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]" />
          <div>
            <p className="font-semibold">
              Signed off by {record.reviewed_by} (Record v{record.record_version})
            </p>
            {record.reviewed_at ? (
              <p className="text-[#526987]">
                Timestamp: {new Date(record.reviewed_at).toLocaleString()} ·{" "}
                {record.candidate_explanation_unlocked
                  ? "Candidate-facing explanation unlocked for sharing"
                  : "Candidate-facing explanation remains locked"}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      {signOffError ? (
        <ErrorBanner
          title="Sign-Off Blocked or Failed"
          code={signOffError.code}
          message={signOffError.message}
          detail={signOffError.detail}
        />
      ) : null}

      {localError ? (
        <ErrorBanner
          title="Sign-Off Validation"
          code="VALIDATION_ERROR"
          message={localError}
        />
      ) : null}

      <form
        onSubmit={handleFormSubmit}
        className="no-print space-y-4 print:hidden"
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label
              htmlFor="signoff-reviewer"
              className="block text-xs font-semibold uppercase tracking-wide text-[#526987]"
            >
              Reviewer Name
            </label>
            <input
              id="signoff-reviewer"
              type="text"
              value={reviewerName}
              onChange={(e) => setReviewerName(e.target.value)}
              disabled={isSigningOff}
              className="mt-1.5 w-full rounded-md border border-[#CBD5E1] bg-[#FFFFFF] px-3 py-2 text-sm text-[#0F172A]"
            />
          </div>
          <div className="md:col-span-2">
            <label
              htmlFor="signoff-notes"
              className="block text-xs font-semibold uppercase tracking-wide text-[#526987]"
            >
              Review Notes (Required)
            </label>
            <input
              id="signoff-notes"
              type="text"
              value={reviewNotes}
              onChange={(e) => setReviewNotes(e.target.value)}
              placeholder="Document sign-off rationale or requested evidence revisions"
              disabled={isSigningOff}
              className="mt-1.5 w-full rounded-md border border-[#CBD5E1] bg-[#FFFFFF] px-3 py-2 text-sm text-[#0F172A]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div>
            <label
              htmlFor="signoff-exec-summary"
              className="block text-xs font-semibold uppercase tracking-wide text-[#526987]"
            >
              Editable Executive Rationale Summary
            </label>
            <textarea
              id="signoff-exec-summary"
              rows={4}
              value={executiveSummary}
              onChange={(e) => setExecutiveSummary(e.target.value)}
              disabled={isSigningOff}
              className="mt-1.5 w-full rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-3 text-sm text-[#0F172A]"
            />
          </div>
          <div>
            <label
              htmlFor="signoff-gaps-note"
              className="block text-xs font-semibold uppercase tracking-wide text-[#526987]"
            >
              Editable Evidence Gaps Note
            </label>
            <textarea
              id="signoff-gaps-note"
              rows={4}
              value={evidenceGapsNote}
              onChange={(e) => setEvidenceGapsNote(e.target.value)}
              disabled={isSigningOff}
              className="mt-1.5 w-full rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-3 text-sm text-[#0F172A]"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="signoff-candidate-summary"
            className="block text-xs font-semibold uppercase tracking-wide text-[#526987]"
          >
            Editable Candidate-Facing Explanation (Locked Until Approved)
          </label>
          <textarea
            id="signoff-candidate-summary"
            rows={3}
            value={candidateSummary}
            onChange={(e) => setCandidateSummary(e.target.value)}
            disabled={isSigningOff}
            className="mt-1.5 w-full rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-3 text-sm text-[#0F172A]"
          />
        </div>

        <label className="flex items-center gap-2 text-sm text-[#0F172A]">
          <input
            type="checkbox"
            checked={approveCandidateExplanation}
            onChange={(e) => setApproveCandidateExplanation(e.target.checked)}
            disabled={isSigningOff}
            className="h-4 w-4 rounded border-[#CBD5E1] text-[#183B63]"
          />
          <span>
            Approve and unlock candidate-facing explanation for sharing upon
            sign-off
          </span>
        </label>

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#CBD5E1] pt-4">
          <button
            type="button"
            disabled={isSigningOff}
            onClick={() => void submitAction("request_changes")}
            className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#0F172A] hover:border-[#183B63] disabled:opacity-50"
          >
            Request Changes
          </button>
          <button
            type="submit"
            disabled={isSigningOff}
            title={
              record.is_complete
                ? "Approve decision record"
                : "Completeness checks will block approval until missing evidence and open findings are resolved"
            }
            className="rounded-md border border-[#183B63] bg-[#183B63] px-4 py-2 text-sm font-medium text-white hover:bg-[#152F4D] disabled:opacity-50"
          >
            {isSigningOff ? "Recording Sign-Off..." : "Approve Decision Record"}
          </button>
        </div>
      </form>

      <div className="border-t border-[#CBD5E1] pt-4 space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[#526987]">
          Append-Only Decision Record Audit Trail ({record.audit_events.length})
        </h3>
        <ul className="space-y-1.5 text-xs text-[#526987]">
          {record.audit_events.map((event: AuditEventResponse) => (
            <li
              key={event.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2"
            >
              <span>
                <span className="font-semibold text-[#0F172A]">
                  {event.action}
                </span>{" "}
                by <code className="font-mono">{event.actor}</code>
              </span>
              <span>{new Date(event.created_at).toLocaleString()}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
