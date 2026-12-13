"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import { XIcon } from "@/components/shared/icons";
import {
  ApiClientError,
  bulkScorecardImport,
  getScorecardTemplateUrl,
  unifiedInterviewIntake,
} from "@/lib/api/client";
import type {
  BulkScorecardImportResponse,
  RoleSummary,
  UnifiedIntakeResponse,
} from "@/types/api";

interface UnifiedIntakeModalProps {
  isOpen: boolean;
  roles: RoleSummary[];
  defaultRoleId?: string;
  onClose: () => void;
  onCompleted: (interviewId?: string) => Promise<void> | void;
}

export function UnifiedIntakeModal({
  isOpen,
  roles,
  defaultRoleId,
  onClose,
  onCompleted,
}: UnifiedIntakeModalProps) {
  const [tab, setTab] = useState<"single" | "bulk">("single");
  const [roleId, setRoleId] = useState(defaultRoleId || roles[0]?.id || "");
  const [candidateCode, setCandidateCode] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [interviewerName, setInterviewerName] = useState("");
  const [interviewRound, setInterviewRound] = useState("Round 1");
  const [remarks, setRemarks] = useState("");
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [feedbackFile, setFeedbackFile] = useState<File | null>(null);

  const [bulkFile, setBulkFile] = useState<File | null>(null);
  const [dryRun, setDryRun] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [singleResult, setSingleResult] = useState<UnifiedIntakeResponse | null>(null);
  const [bulkResult, setBulkResult] = useState<BulkScorecardImportResponse | null>(null);

  if (!isOpen) return null;

  async function handleSingleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!roleId) {
      setError("Please select an approved role first.");
      return;
    }
    if (!displayName.trim() && !candidateCode.trim() && !resumeFile) {
      setError("Provide a candidate name, candidate code, or upload a resume.");
      return;
    }
    setSubmitting(true);
    setError(null);
    setSingleResult(null);
    try {
      const formData = new FormData();
      formData.append("role_id", roleId);
      if (candidateCode.trim()) formData.append("candidate_code", candidateCode.trim());
      if (displayName.trim()) formData.append("display_name", displayName.trim());
      if (interviewerName.trim()) formData.append("interviewer_name", interviewerName.trim());
      if (interviewRound.trim()) formData.append("interview_round", interviewRound.trim());
      if (remarks.trim()) formData.append("remarks", remarks.trim());
      if (resumeFile) formData.append("resume", resumeFile);
      if (audioFile) formData.append("audio", audioFile);
      if (feedbackFile) formData.append("feedback_report", feedbackFile);

      const res = await unifiedInterviewIntake(formData);
      setSingleResult(res);
      await onCompleted(res.interview.id);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to import interview data."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleBulkSubmit(e: FormEvent) {
    e.preventDefault();
    if (!roleId || !bulkFile) {
      setError("Please select a role and a CSV/XLSX scorecard file.");
      return;
    }
    setSubmitting(true);
    setError(null);
    setBulkResult(null);
    try {
      const formData = new FormData();
      formData.append("role_id", roleId);
      formData.append("dry_run", dryRun ? "true" : "false");
      formData.append("file", bulkFile);
      const res = await bulkScorecardImport(formData);
      setBulkResult(res);
      if (!dryRun && (res.created_count > 0 || res.updated_count > 0)) {
        await onCompleted(res.interviews[0]?.id);
      }
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to import bulk scorecards."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#141414]/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Import Interview Data"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[20px] border border-[#E7E7E7] bg-[#FFFFFF] p-6 shadow-[0_24px_60px_rgba(20,20,20,0.22)]">
        <div className="flex items-start justify-between gap-4 border-b border-[#E7E7E7] pb-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7A7A7A]">
              Unified Interview Intake
            </p>
            <h2 className="mt-1 text-base font-bold text-[#141414]">
              Import Interview Data, Reports &amp; Scorecards
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import modal"
            className="rounded-full border border-[#E7E7E7] p-1.5 text-[#7A7A7A] transition-colors hover:border-[#141414] hover:text-[#141414]"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="mt-4 flex gap-2 border-b border-[#E7E7E7] pb-3">
          <button
            type="button"
            onClick={() => {
              setTab("single");
              setError(null);
            }}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
              tab === "single"
                ? "bg-[#141414] text-[#FFFFFF]"
                : "border border-[#E7E7E7] bg-[#FFFFFF] text-[#141414] hover:border-[#141414]"
            }`}
          >
            Candidate Documents &amp; Audio
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("bulk");
              setError(null);
            }}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
              tab === "bulk"
                ? "bg-[#141414] text-[#FFFFFF]"
                : "border border-[#E7E7E7] bg-[#FFFFFF] text-[#141414] hover:border-[#141414]"
            }`}
          >
            Bulk Scorecard (CSV / XLSX)
          </button>
        </div>

        {error ? (
          <div className="mt-4 rounded-xl border border-[#141414] bg-[#F6F6F6] p-3 text-xs text-[#141414]">
            {error}
          </div>
        ) : null}

        <div className="mt-4">
          <label className="block text-[11px] font-semibold uppercase tracking-wide text-[#7A7A7A]">
            Approved Role &amp; Rubric
          </label>
          <select
            value={roleId}
            onChange={(e) => setRoleId(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-2 text-xs font-medium text-[#141414] focus:border-[#141414] focus:outline-none"
          >
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title} ({r.seniority} · Rubric v{r.rubric_version})
              </option>
            ))}
          </select>
        </div>

        {tab === "single" ? (
          <form onSubmit={handleSingleSubmit} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-[#7A7A7A]">
                  Candidate Name
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g., Priya Nair (or extract from resume)"
                  className="mt-1 w-full rounded-xl border border-[#E7E7E7] px-3 py-2 text-xs text-[#141414] focus:border-[#141414] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-[#7A7A7A]">
                  Candidate ID / Code
                </label>
                <input
                  type="text"
                  value={candidateCode}
                  onChange={(e) => setCandidateCode(e.target.value)}
                  placeholder="e.g., NS-ENG-104"
                  className="mt-1 w-full rounded-xl border border-[#E7E7E7] px-3 py-2 text-xs text-[#141414] focus:border-[#141414] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-[#7A7A7A]">
                  Interviewer Name
                </label>
                <input
                  type="text"
                  value={interviewerName}
                  onChange={(e) => setInterviewerName(e.target.value)}
                  placeholder="e.g., Marcus Vance"
                  className="mt-1 w-full rounded-xl border border-[#E7E7E7] px-3 py-2 text-xs text-[#141414] focus:border-[#141414] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-[#7A7A7A]">
                  Interview Round
                </label>
                <input
                  type="text"
                  value={interviewRound}
                  onChange={(e) => setInterviewRound(e.target.value)}
                  placeholder="Round 1"
                  className="mt-1 w-full rounded-xl border border-[#E7E7E7] px-3 py-2 text-xs text-[#141414] focus:border-[#141414] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-[#E7E7E7] bg-[#F6F6F6] p-3">
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-[#141414]">
                  Resume (PDF/DOCX/TXT)
                </label>
                <input
                  type="file"
                  accept=".pdf,.docx,.txt,.md"
                  onChange={(e: ChangeEvent<HTMLInputElement>) =>
                    setResumeFile(e.target.files?.[0] ?? null)
                  }
                  className="mt-2 w-full text-[11px] text-[#7A7A7A]"
                />
              </div>
              <div className="rounded-xl border border-[#E7E7E7] bg-[#F6F6F6] p-3">
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-[#141414]">
                  Audio (MP3/WAV/M4A)
                </label>
                <input
                  type="file"
                  accept=".mp3,.wav,.m4a"
                  onChange={(e: ChangeEvent<HTMLInputElement>) =>
                    setAudioFile(e.target.files?.[0] ?? null)
                  }
                  className="mt-2 w-full text-[11px] text-[#7A7A7A]"
                />
              </div>
              <div className="rounded-xl border border-[#E7E7E7] bg-[#F6F6F6] p-3">
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-[#141414]">
                  Feedback Report (PDF/DOCX)
                </label>
                <input
                  type="file"
                  accept=".pdf,.docx,.txt,.md"
                  onChange={(e: ChangeEvent<HTMLInputElement>) =>
                    setFeedbackFile(e.target.files?.[0] ?? null)
                  }
                  className="mt-2 w-full text-[11px] text-[#7A7A7A]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-[#7A7A7A]">
                Interviewer Remarks (Optional)
              </label>
              <textarea
                rows={3}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Paste interviewer notes or leave blank if uploading a feedback report..."
                className="mt-1 w-full rounded-xl border border-[#E7E7E7] px-3 py-2 text-xs text-[#141414] focus:border-[#141414] focus:outline-none"
              />
            </div>

            {singleResult ? (
              <div className="rounded-xl border border-[#141414] bg-[#F6F6F6] p-3 text-xs text-[#141414]">
                <p className="font-semibold">
                  Imported {singleResult.candidate.display_name} ({singleResult.match_status})
                </p>
                <p className="mt-1 text-[#7A7A7A]">
                  Attachments persisted:{" "}
                  {Object.keys(singleResult.attachments).length > 0
                    ? Object.keys(singleResult.attachments).join(", ")
                    : "Metadata & remarks only"}
                </p>
              </div>
            ) : null}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-[#E7E7E7] bg-[#FFFFFF] px-4 py-2 text-xs font-medium text-[#141414] hover:border-[#141414]"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-full bg-[#141414] px-5 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#2A2A2A] disabled:opacity-50"
              >
                {submitting ? "Importing..." : "Confirm Import"}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleBulkSubmit} className="mt-4 space-y-4">
            <div className="rounded-xl border border-[#E7E7E7] bg-[#F6F6F6] p-4 text-xs">
              <p className="font-semibold text-[#141414]">
                1. Download Role-Aligned Scorecard Template
              </p>
              <p className="mt-1 text-[#7A7A7A]">
                Columns automatically match the approved rubric competencies for this role.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {roleId ? (
                  <>
                    <a
                      href={getScorecardTemplateUrl(roleId, "csv")}
                      download
                      className="rounded-full border border-[#141414] bg-[#FFFFFF] px-3.5 py-1.5 text-xs font-semibold text-[#141414] hover:bg-[#141414] hover:text-[#FFFFFF]"
                    >
                      Download CSV Template
                    </a>
                    <a
                      href={getScorecardTemplateUrl(roleId, "xlsx")}
                      download
                      className="rounded-full border border-[#E7E7E7] bg-[#FFFFFF] px-3.5 py-1.5 text-xs font-semibold text-[#141414] hover:border-[#141414]"
                    >
                      Download XLSX Template
                    </a>
                  </>
                ) : null}
              </div>
            </div>

            <div className="rounded-xl border border-[#E7E7E7] bg-[#FFFFFF] p-4">
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-[#141414]">
                2. Upload Completed Scorecard (CSV or XLSX)
              </label>
              <input
                type="file"
                accept=".csv,.xlsx"
                onChange={(e: ChangeEvent<HTMLInputElement>) =>
                  setBulkFile(e.target.files?.[0] ?? null)
                }
                className="mt-2 w-full text-xs text-[#7A7A7A]"
              />
              <label className="mt-3 flex items-center gap-2 text-xs text-[#141414]">
                <input
                  type="checkbox"
                  checked={dryRun}
                  onChange={(e) => setDryRun(e.target.checked)}
                />
                <span>Dry-run validation only (preview errors without writing to database)</span>
              </label>
            </div>

            {bulkResult ? (
              <div className="rounded-xl border border-[#141414] bg-[#F6F6F6] p-3 text-xs text-[#141414]">
                <p className="font-semibold">
                  {bulkResult.dry_run ? "Dry-Run Validation" : "Import Complete"}: {bulkResult.created_count} created, {bulkResult.updated_count} updated, {bulkResult.skipped_count} skipped
                </p>
                {bulkResult.errors.length > 0 ? (
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-[#7A7A7A]">
                    {bulkResult.errors.slice(0, 5).map((err, idx) => (
                      <li key={idx}>
                        Row {err.row_number} ({err.field}): {err.error}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-[#E7E7E7] bg-[#FFFFFF] px-4 py-2 text-xs font-medium text-[#141414] hover:border-[#141414]"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-full bg-[#141414] px-5 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#2A2A2A] disabled:opacity-50"
              >
                {submitting ? "Processing..." : dryRun ? "Validate File" : "Import Scorecards"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
