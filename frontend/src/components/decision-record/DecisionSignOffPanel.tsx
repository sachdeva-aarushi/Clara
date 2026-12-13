"use client";

import { useState, type FormEvent } from "react";
import { ErrorBanner, StatusBadge } from "@/components/shared";
import { CheckCircleIcon } from "@/components/shared/icons";
import type {
  AuditEventResponse,
  DecisionRecordDetailResponse,
  DecisionRecordDraftUpdateRequest,
  DecisionRecordSignOffRequest,
} from "@/types/api";

interface DecisionSignOffPanelProps {
  record: DecisionRecordDetailResponse;
  isSigningOff: boolean;
  signOffError: { code?: string; message: string; detail?: string | null } | null;
  onSaveDraft?: (payload: DecisionRecordDraftUpdateRequest) => Promise<void>;
  onSignOff: (payload: DecisionRecordSignOffRequest) => Promise<void>;
}

export function DecisionSignOffPanel({
  record,
  isSigningOff,
  signOffError,
  onSaveDraft,
  onSignOff,
}: DecisionSignOffPanelProps) {
  const [reviewerName, setReviewerName] = useState(
    record.reviewed_by ?? "HR Lead"
  );
  const [reviewNotes, setReviewNotes] = useState(record.review_notes ?? "");
  const [finalDecision, setFinalDecision] = useState(record.final_decision ?? "");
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
      className="rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08)] transition-all duration-200 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E7E7] pb-3">
        <div>
          <h2
            id="signoff-heading"
            className="font-sans text-lg font-normal text-[#141414]"
          >
            Final Human Sign-Off &amp; Append-Only Audit Trail
          </h2>
          <p className="mt-0.5 text-xs text-[#7A7A7A]">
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
        <div className="flex items-start gap-2.5 rounded-md border border-[#141414]/30 bg-[#141414]/8 p-3.5 text-xs text-[#141414]">
          <CheckCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#141414]" />
          <div>
            <p className="font-semibold">
              Signed off by {record.reviewed_by} (Record v{record.record_version})
            </p>
            {record.reviewed_at ? (
              <p className="text-[#7A7A7A]">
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
              className="block text-xs font-semibold uppercase tracking-wide text-[#7A7A7A]"
            >
              Reviewer Name
            </label>
            <input
              id="signoff-reviewer"
              type="text"
              value={reviewerName}
              onChange={(e) => setReviewerName(e.target.value)}
              disabled={isSigningOff}
              className="mt-1.5 w-full rounded-md border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141414]"
            />
          </div>
          <div className="md:col-span-2">
            <label
              htmlFor="signoff-notes"
              className="block text-xs font-semibold uppercase tracking-wide text-[#7A7A7A]"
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
              className="mt-1.5 w-full rounded-md border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141414]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div>
            <label
              htmlFor="signoff-exec-summary"
              className="block text-xs font-semibold uppercase tracking-wide text-[#7A7A7A]"
            >
              Editable Executive Rationale Summary
            </label>
            <textarea
              id="signoff-exec-summary"
              rows={4}
              value={executiveSummary}
              onChange={(e) => setExecutiveSummary(e.target.value)}
              disabled={isSigningOff}
              className="mt-1.5 w-full rounded-md border border-[#E7E7E7] bg-[#FFFFFF] p-3 text-sm text-[#141414]"
            />
          </div>
          <div>
            <label
              htmlFor="signoff-gaps-note"
              className="block text-xs font-semibold uppercase tracking-wide text-[#7A7A7A]"
            >
              Editable Evidence Gaps Note
            </label>
            <textarea
              id="signoff-gaps-note"
              rows={4}
              value={evidenceGapsNote}
              onChange={(e) => setEvidenceGapsNote(e.target.value)}
              disabled={isSigningOff}
              className="mt-1.5 w-full rounded-md border border-[#E7E7E7] bg-[#FFFFFF] p-3 text-sm text-[#141414]"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="signoff-candidate-summary"
            className="block text-xs font-semibold uppercase tracking-wide text-[#7A7A7A]"
          >
            Editable Candidate-Facing Explanation (Locked Until Approved)
          </label>
          <textarea
            id="signoff-candidate-summary"
            rows={3}
            value={candidateSummary}
            onChange={(e) => setCandidateSummary(e.target.value)}
            disabled={isSigningOff}
            className="mt-1.5 w-full rounded-md border border-[#E7E7E7] bg-[#FFFFFF] p-3 text-sm text-[#141414]"
          />
        </div>

        <label className="flex items-center gap-2 text-sm text-[#141414]">
          <input
            type="checkbox"
            checked={approveCandidateExplanation}
            onChange={(e) => setApproveCandidateExplanation(e.target.checked)}
            disabled={isSigningOff}
            className="h-4 w-4 rounded border-[#E7E7E7] text-[#141414]"
          />
          <span>
            Approve and unlock candidate-facing explanation for sharing upon
            sign-off
          </span>
        </label>

        <div>
          <label
            htmlFor="signoff-final-decision"
            className="block text-xs font-semibold uppercase tracking-wide text-[#7A7A7A]"
          >
            Human Decision Note (Optional)
          </label>
          <input
            id="signoff-final-decision"
            type="text"
            value={finalDecision}
            onChange={(e) => setFinalDecision(e.target.value)}
            placeholder="e.g., Advance to Panel Review / Hold Pending Additional Evidence"
            disabled={isSigningOff}
            className="mt-1.5 w-full rounded-md border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141414]"
          />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#E7E7E7] pt-4">
          {onSaveDraft ? (
            <button
              type="button"
              disabled={isSigningOff || reviewerName.trim().length < 2}
              onClick={() =>
                void onSaveDraft({
                  reviewer_name: reviewerName.trim(),
                  review_notes: reviewNotes.trim() || null,
                  final_decision: finalDecision.trim() || null,
                  rationale_draft: {
                    executive_summary: executiveSummary.trim() || null,
                    evidence_gaps_note: evidenceGapsNote.trim() || null,
                  },
                  candidate_facing_summary: candidateSummary.trim() || null,
                })
              }
              className="rounded-md border border-[#E7E7E7] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#141414] hover:border-[#141414] disabled:opacity-50"
            >
              Save Review Draft
            </button>
          ) : null}
          <button
            type="button"
            disabled={isSigningOff}
            onClick={() => void submitAction("request_changes")}
            className="rounded-md border border-[#E7E7E7] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#141414] hover:border-[#141414] disabled:opacity-50"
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
            className="rounded-md border border-[#141414] bg-[#141414] px-4 py-2 text-sm font-medium text-white hover:bg-[#141414] disabled:opacity-50"
          >
            {isSigningOff ? "Recording Sign-Off..." : "Approve Decision Record"}
          </button>
        </div>
      </form>

      <div className="border-t border-[#E7E7E7] pt-4 space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[#7A7A7A]">
          Append-Only Decision Record Audit Trail ({record.audit_events.length})
        </h3>
        <ul className="space-y-1.5 text-xs text-[#7A7A7A]">
          {record.audit_events.map((event: AuditEventResponse) => (
            <li
              key={event.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#E7E7E7] bg-[#F6F6F6] px-3 py-2"
            >
              <span>
                <span className="font-semibold text-[#141414]">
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
