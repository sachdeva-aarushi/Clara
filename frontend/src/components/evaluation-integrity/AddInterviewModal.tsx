"use client";

import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { LoaderIcon, UploadIcon, XIcon } from "@/components/shared/icons";
import {
  createInterview,
  listRoles,
  transcribeInterviewAudio,
  updateInterviewMetadata,
  uploadInterviewAudio,
} from "@/lib/api/client";
import type {
  InterviewDetailResponse,
  RoleSummary,
} from "@/types/api";

interface AddInterviewModalProps {
  isOpen: boolean;
  editingInterview?: InterviewDetailResponse | null;
  onClose: () => void;
  onSaved: (interview: InterviewDetailResponse) => Promise<void> | void;
}

const ALLOWED_EXTENSIONS = [".mp3", ".wav", ".m4a"];
const MAX_AUDIO_BYTES = 15 * 1024 * 1024;

function toDatetimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function AddInterviewModal({
  isOpen,
  editingInterview,
  onClose,
  onSaved,
}: AddInterviewModalProps) {
  const isEditing = Boolean(editingInterview);

  const [roles, setRoles] = useState<RoleSummary[]>([]);
  const [rolesLoading, setRolesLoading] = useState(true);

  const [candidateName, setCandidateName] = useState(
    editingInterview?.candidate.display_name ?? ""
  );
  const [candidateCode, setCandidateCode] = useState(
    editingInterview?.candidate.candidate_code ?? ""
  );
  const [qualificationsSummary, setQualificationsSummary] = useState(
    editingInterview?.candidate.qualifications_summary ?? ""
  );
  const [roleId, setRoleId] = useState(editingInterview?.role_id ?? "");
  const [interviewerName, setInterviewerName] = useState(
    editingInterview?.interviewer_name ?? ""
  );
  const [interviewerDesignation, setInterviewerDesignation] = useState(
    editingInterview?.interviewer_designation ?? ""
  );
  const [department, setDepartment] = useState(
    editingInterview?.department ?? ""
  );
  const [interviewRound, setInterviewRound] = useState(
    editingInterview?.interview_round ?? "Technical Panel"
  );
  const [scheduledAt, setScheduledAt] = useState(
    toDatetimeLocalValue(editingInterview?.scheduled_at)
  );
  const [remarks, setRemarks] = useState(editingInterview?.remarks ?? "");
  const [manualTranscript, setManualTranscript] = useState("");
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [autoTranscribe, setAutoTranscribe] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [stageMessage, setStageMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    listRoles()
      .then((res) => {
        if (!active) return;
        setRoles(res.items);
        if (!editingInterview && res.items.length > 0) {
          const preferred =
            res.items.find((r) => r.status === "approved") ?? res.items[0];
          setRoleId((prev) => prev || preferred.id);
        }
      })
      .catch(() => {
        if (active) setRoles([]);
      })
      .finally(() => {
        if (active) setRolesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, editingInterview]);

  if (!isOpen) return null;

  function handleAudioChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    setError(null);
    if (!file) {
      setAudioFile(null);
      return;
    }
    const lower = file.name.toLowerCase();
    if (!ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
      setError("Only MP3, WAV, and M4A interview recordings are allowed.");
      e.target.value = "";
      return;
    }
    if (file.size === 0) {
      setError("Selected audio file is empty.");
      e.target.value = "";
      return;
    }
    if (file.size > MAX_AUDIO_BYTES) {
      setError("Audio file exceeds the 15 MB upload limit.");
      e.target.value = "";
      return;
    }
    setAudioFile(file);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!candidateName.trim()) {
      setError("Candidate name is required.");
      return;
    }
    if (!roleId) {
      setError("Please select a job position and approved rubric.");
      return;
    }

    setSubmitting(true);
    try {
      const scheduledIso = scheduledAt
        ? new Date(scheduledAt).toISOString()
        : null;

      let saved: InterviewDetailResponse;
      if (isEditing && editingInterview) {
        setStageMessage("Updating interview metadata...");
        saved = await updateInterviewMetadata(editingInterview.id, {
          candidate_name: candidateName.trim(),
          candidate_code: candidateCode.trim() || null,
          qualifications_summary: qualificationsSummary.trim() || null,
          role_id: roleId,
          interviewer_name: interviewerName.trim() || null,
          interviewer_designation: interviewerDesignation.trim() || null,
          department: department.trim() || null,
          interview_round: interviewRound.trim() || null,
          scheduled_at: scheduledIso,
          remarks: remarks.trim() || null,
        });
      } else {
        setStageMessage("Creating interview record...");
        saved = await createInterview({
          role_id: roleId,
          candidate: {
            display_name: candidateName.trim(),
            candidate_code: candidateCode.trim() || null,
            qualifications_summary:
              qualificationsSummary.trim() ||
              "Standard applicant profile submitted via HR interview intake.",
          },
          interviewer_name: interviewerName.trim() || null,
          interviewer_designation: interviewerDesignation.trim() || null,
          department: department.trim() || null,
          interview_round: interviewRound.trim() || null,
          scheduled_at: scheduledIso,
          remarks: remarks.trim() || null,
          reference_transcript: manualTranscript.trim() || undefined,
          verified_transcript: manualTranscript.trim() || null,
        });

        if (audioFile) {
          setStageMessage(`Uploading ${audioFile.name}...`);
          saved = await uploadInterviewAudio(saved.id, audioFile);

          if (autoTranscribe) {
            setStageMessage(
              "Transcribing audio via Groq Speech-to-Text (whisper-large-v3-turbo)..."
            );
            saved = await transcribeInterviewAudio(saved.id);
          }
        }
      }

      await onSaved(saved);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save interview record."
      );
    } finally {
      setSubmitting(false);
      setStageMessage(null);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-interview-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-[20px] border border-[#E7E7E7] bg-[#FFFFFF] shadow-[0_24px_60px_-16px_rgba(20,20,20,0.3)]">
        <div className="flex items-center justify-between border-b border-[#E7E7E7] bg-[#141414] px-6 py-4 text-[#FFFFFF]">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#141414]">
              {isEditing ? "Edit Interview Record" : "Interview Intake"}
            </p>
            <h2
              id="add-interview-modal-title"
              className="mt-0.5 text-lg font-bold tracking-tight"
            >
              {isEditing
                ? `Update ${editingInterview?.candidate.display_name}`
                : "Add New Interview"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close modal"
            className="rounded-full border border-[#2E2E2E] p-1.5 text-[#E7E7E7] transition-colors hover:border-[#141414] hover:text-[#FFFFFF] disabled:opacity-50"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {error ? (
            <div
              role="alert"
              className="rounded-[14px] border border-[#141414]/40 bg-[#141414]/5 px-4 py-3 text-xs font-medium text-[#141414]"
            >
              <span className="font-semibold text-[#141414]">Error: </span>
              {error}
            </div>
          ) : null}

          {stageMessage ? (
            <div className="flex items-center gap-2 rounded-[14px] border border-[#141414]/20 bg-[#F6F6F6] px-4 py-3 text-xs font-medium text-[#141414]">
              <LoaderIcon className="h-4 w-4 animate-spin text-[#141414]" />
              <span>{stageMessage}</span>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="modal-candidate-name"
                className="block text-xs font-semibold text-[#141414]"
              >
                Candidate Name <span className="text-[#141414]">*</span>
              </label>
              <input
                id="modal-candidate-name"
                type="text"
                required
                value={candidateName}
                onChange={(e) => setCandidateName(e.target.value)}
                placeholder="e.g., Priya Nair"
                className="mt-1.5 w-full rounded-[12px] border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141414] focus:border-[#141414] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="modal-candidate-code"
                className="block text-xs font-semibold text-[#141414]"
              >
                Candidate ID (Optional)
              </label>
              <input
                id="modal-candidate-code"
                type="text"
                value={candidateCode}
                onChange={(e) => setCandidateCode(e.target.value)}
                placeholder="Auto-generated if blank (e.g., CAND-104)"
                className="mt-1.5 w-full rounded-[12px] border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141414] focus:border-[#141414] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="modal-role-id"
                className="block text-xs font-semibold text-[#141414]"
              >
                Job Position &amp; Approved Rubric{" "}
                <span className="text-[#141414]">*</span>
              </label>
              <select
                id="modal-role-id"
                required
                value={roleId}
                onChange={(e) => setRoleId(e.target.value)}
                disabled={rolesLoading}
                className="mt-1.5 w-full rounded-[12px] border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141414] focus:border-[#141414] focus:outline-none disabled:opacity-60"
              >
                {rolesLoading ? (
                  <option value="">Loading roles...</option>
                ) : roles.length === 0 ? (
                  <option value="">No roles available</option>
                ) : (
                  roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title} ({r.seniority} · Rubric v{r.rubric_version} ·{" "}
                      {r.status})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label
                htmlFor="modal-department"
                className="block text-xs font-semibold text-[#141414]"
              >
                Department
              </label>
              <input
                id="modal-department"
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="e.g., Engineering"
                className="mt-1.5 w-full rounded-[12px] border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141414] focus:border-[#141414] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="modal-interviewer-name"
                className="block text-xs font-semibold text-[#141414]"
              >
                Interviewer Name
              </label>
              <input
                id="modal-interviewer-name"
                type="text"
                value={interviewerName}
                onChange={(e) => setInterviewerName(e.target.value)}
                placeholder="e.g., Elena Vance"
                className="mt-1.5 w-full rounded-[12px] border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141414] focus:border-[#141414] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="modal-interviewer-designation"
                className="block text-xs font-semibold text-[#141414]"
              >
                Interviewer Designation
              </label>
              <input
                id="modal-interviewer-designation"
                type="text"
                value={interviewerDesignation}
                onChange={(e) => setInterviewerDesignation(e.target.value)}
                placeholder="e.g., Principal Architect"
                className="mt-1.5 w-full rounded-[12px] border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141414] focus:border-[#141414] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="modal-interview-round"
                className="block text-xs font-semibold text-[#141414]"
              >
                Interview Round
              </label>
              <input
                id="modal-interview-round"
                type="text"
                value={interviewRound}
                onChange={(e) => setInterviewRound(e.target.value)}
                placeholder="e.g., Technical Panel, System Design"
                className="mt-1.5 w-full rounded-[12px] border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141414] focus:border-[#141414] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="modal-scheduled-at"
                className="block text-xs font-semibold text-[#141414]"
              >
                Scheduled Date &amp; Time
              </label>
              <input
                id="modal-scheduled-at"
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="mt-1.5 w-full rounded-[12px] border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141414] focus:border-[#141414] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="modal-qualifications"
              className="block text-xs font-semibold text-[#141414]"
            >
              Qualifications Summary (Demographic-Free)
            </label>
            <input
              id="modal-qualifications"
              type="text"
              value={qualificationsSummary}
              onChange={(e) => setQualificationsSummary(e.target.value)}
              placeholder="e.g., 7 years distributed backend systems, Python/Go, PostgreSQL"
              className="mt-1.5 w-full rounded-[12px] border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141414] focus:border-[#141414] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="modal-remarks"
              className="block text-xs font-semibold text-[#141414]"
            >
              Interview Remarks
            </label>
            <textarea
              id="modal-remarks"
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Optional panel logistics or evaluation context..."
              className="mt-1.5 w-full rounded-[12px] border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141414] focus:border-[#141414] focus:outline-none"
            />
          </div>

          {!isEditing ? (
            <div className="space-y-3 rounded-[16px] border border-[#E7E7E7] bg-[#F6F6F6] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-[#141414]">
                    Audio Recording &amp; Automatic Transcription
                  </p>
                  <p className="text-[11px] text-[#7A7A7A]">
                    Optional MP3, WAV, or M4A (max 15 MB) — transcribed via Groq Whisper
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#141414] bg-[#FFFFFF] px-3.5 py-1.5 text-xs font-semibold text-[#141414] transition-colors hover:bg-[#141414] hover:text-[#FFFFFF]">
                  <UploadIcon className="h-3.5 w-3.5" />
                  <span>{audioFile ? "Change Audio" : "Select Audio"}</span>
                  <input
                    type="file"
                    accept=".mp3,.wav,.m4a,audio/mpeg,audio/wav,audio/mp4"
                    onChange={handleAudioChange}
                    className="sr-only"
                  />
                </label>
              </div>

              {audioFile ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-2 text-xs">
                  <span className="font-medium text-[#141414]">
                    {audioFile.name} ({(audioFile.size / (1024 * 1024)).toFixed(2)} MB)
                  </span>
                  <label className="flex items-center gap-1.5 text-[11px] font-medium text-[#141414]">
                    <input
                      type="checkbox"
                      checked={autoTranscribe}
                      onChange={(e) => setAutoTranscribe(e.target.checked)}
                      className="accent-[#141414]"
                    />
                    Auto-transcribe after upload
                  </label>
                </div>
              ) : null}

              <div>
                <label
                  htmlFor="modal-manual-transcript"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-[#7A7A7A]"
                >
                  Manual Transcript Fallback (Optional)
                </label>
                <textarea
                  id="modal-manual-transcript"
                  rows={3}
                  value={manualTranscript}
                  onChange={(e) => setManualTranscript(e.target.value)}
                  placeholder="Paste Q1:/A1: transcript if not uploading audio right now..."
                  className="mt-1.5 w-full rounded-[12px] border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-2 text-xs text-[#141414] focus:border-[#141414] focus:outline-none"
                />
              </div>
            </div>
          ) : null}

          <div className="flex items-center justify-end gap-2.5 border-t border-[#E7E7E7] pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-full border border-[#E7E7E7] bg-[#FFFFFF] px-4 py-2 text-xs font-semibold text-[#141414] transition-colors hover:border-[#141414] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-full bg-[#141414] px-5 py-2 text-xs font-semibold text-[#FFFFFF] transition-all hover:-translate-y-0.5 hover:bg-[#141414] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? <LoaderIcon className="h-3.5 w-3.5 animate-spin" /> : null}
              <span>{isEditing ? "Save Changes" : "Create Interview"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
