"use client";

import { useState, type FormEvent } from "react";
import { ErrorBanner, StatusBadge } from "@/components/shared";
import { CheckCircleIcon } from "@/components/shared/icons";
import type { AuditEventResponse, RoleApproveRequest } from "@/types/api";

interface RoleApprovalPanelProps {
  roleStatus: "draft_audited" | "approved";
  rubricVersion: number;
  revisedDescription: string;
  approvedBy: string | null;
  approvedAt: string | null;
  existingNotes: string | null;
  auditEvents: AuditEventResponse[];
  isApproving: boolean;
  onApprove: (payload: RoleApproveRequest) => Promise<void>;
}

export function RoleApprovalPanel({
  roleStatus,
  rubricVersion,
  revisedDescription,
  approvedBy,
  approvedAt,
  existingNotes,
  auditEvents,
  isApproving,
  onApprove,
}: RoleApprovalPanelProps) {
  const [reviewerName, setReviewerName] = useState(approvedBy ?? "HR Lead");
  const [approvalNotes, setApprovalNotes] = useState(existingNotes ?? "");
  const [localError, setLocalError] = useState<string | null>(null);

  async function handleApprove(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLocalError(null);

    if (reviewerName.trim().length < 2) {
      setLocalError("Enter a human reviewer name (at least 2 characters).");
      return;
    }
    if (revisedDescription.trim().length < 30) {
      setLocalError("Revised role brief must be at least 30 characters.");
      return;
    }

    try {
      await onApprove({
        revised_description: revisedDescription.trim(),
        reviewer_name: reviewerName.trim(),
        approval_notes: approvalNotes.trim() || null,
      });
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : "Unable to approve role."
      );
    }
  }

  return (
    <section
      aria-labelledby="approval-heading"
      className="rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08)] transition-all duration-200 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E7E7] pb-3">
        <div>
          <h2
            id="approval-heading"
            className="font-sans text-lg font-normal text-[#141414]"
          >
            Human Review Sign-Off &amp; Rubric Persistence
          </h2>
          <p className="mt-0.5 text-xs text-[#7A7A7A]">
            Approve the revised brief and rubric version to persist this role
            for downstream Stage 2 evaluations.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge variant="navy" label={`Rubric v${rubricVersion}`} />
          <StatusBadge
            variant={roleStatus === "approved" ? "ok" : "warning"}
            label={roleStatus === "approved" ? "Approved" : "Draft Audited"}
            showDot
          />
        </div>
      </div>

      {roleStatus === "approved" && approvedBy ? (
        <div className="flex items-start gap-2.5 rounded-md border border-[#141414]/30 bg-[#141414]/8 p-3.5 text-xs text-[#141414]">
          <CheckCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#141414]" />
          <div>
            <p className="font-semibold">
              Approved by {approvedBy} (Rubric v{rubricVersion})
            </p>
            {approvedAt ? (
              <p className="text-[#7A7A7A]">
                Saved at {new Date(approvedAt).toLocaleString()}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      {localError ? (
        <ErrorBanner
          title="Approval Validation"
          code="VALIDATION_ERROR"
          message={localError}
        />
      ) : null}

      <form onSubmit={(e) => void handleApprove(e)} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label
              htmlFor="approval-reviewer"
              className="block text-xs font-semibold uppercase tracking-wide text-[#7A7A7A]"
            >
              Reviewer Name
            </label>
            <input
              id="approval-reviewer"
              type="text"
              value={reviewerName}
              onChange={(e) => setReviewerName(e.target.value)}
              disabled={isApproving}
              className="mt-1.5 w-full rounded-md border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141414] focus:border-[#141414] focus:outline-none"
              required
            />
          </div>
          <div className="md:col-span-2">
            <label
              htmlFor="approval-notes"
              className="block text-xs font-semibold uppercase tracking-wide text-[#7A7A7A]"
            >
              Approval Notes (Optional)
            </label>
            <input
              id="approval-notes"
              type="text"
              value={approvalNotes}
              onChange={(e) => setApprovalNotes(e.target.value)}
              placeholder="Document brief adjustments or rubric sign-off context"
              disabled={isApproving}
              className="mt-1.5 w-full rounded-md border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141414] focus:border-[#141414] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3">
          <button
            type="submit"
            disabled={isApproving}
            className="inline-flex items-center justify-center rounded-md border border-[#141414] bg-[#141414] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#141414] disabled:opacity-60"
          >
            {isApproving
              ? "Saving Approval..."
              : roleStatus === "approved"
              ? "Save Updated Revision & Increment Version"
              : "Approve & Save Role"}
          </button>
        </div>
      </form>

      {auditEvents.length > 0 ? (
        <div className="border-t border-[#E7E7E7] pt-4 space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[#7A7A7A]">
            Role Audit Trail ({auditEvents.length})
          </h3>
          <ul className="space-y-1.5 text-xs text-[#7A7A7A]">
            {auditEvents.map((event) => (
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
      ) : null}
    </section>
  );
}
