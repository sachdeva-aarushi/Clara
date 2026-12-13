"use client";

import { useMemo, useState, type ChangeEvent } from "react";
import { StatusBadge } from "@/components/shared";
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  AudioLinesIcon,
  EditIcon,
  LoaderIcon,
  PlusIcon,
  SearchIcon,
  SparklesIcon,
  TrashIcon,
  UploadIcon,
} from "@/components/shared/icons";
import type { InterviewDetailResponse } from "@/types/api";

interface InterviewManagementTableProps {
  interviews: InterviewDetailResponse[];
  selectedInterviewIds: string[];
  showArchived: boolean;
  busyInterviewId: string | null;
  onToggleArchived: (show: boolean) => void;
  onAddInterview: () => void;
  onEditInterview: (interview: InterviewDetailResponse) => void;
  onSelectInterview: (interview: InterviewDetailResponse) => void;
  onUploadAudio: (interviewId: string, file: File) => Promise<void>;
  onTranscribeAudio: (interviewId: string) => Promise<void>;
  onAnalyzeInterview: (interviewId: string) => Promise<void>;
  onArchiveInterview: (interviewId: string, archived: boolean) => Promise<void>;
  onDeleteInterview: (interviewId: string) => Promise<void>;
}

const ALLOWED_EXTENSIONS = [".mp3", ".wav", ".m4a"];
const MAX_AUDIO_BYTES = 15 * 1024 * 1024;

const PROCESSING_STEPS = [
  { key: "uploaded", label: "Uploaded" },
  { key: "transcribing", label: "Transcribing" },
  { key: "transcript_review", label: "Transcript Review" },
  { key: "analyzing", label: "Analysing" },
  { key: "analysis_complete", label: "Analysis Complete" },
] as const;

function getStageIndex(stage: string): number {
  const idx = PROCESSING_STEPS.findIndex((s) => s.key === stage);
  return idx;
}

function formatStageLabel(stage: string): string {
  const found = PROCESSING_STEPS.find((s) => s.key === stage);
  if (found) return found.label;
  if (stage === "scheduled") return "Scheduled";
  if (stage === "failed") return "Failed";
  return stage;
}

export function InterviewManagementTable({
  interviews,
  selectedInterviewIds,
  showArchived,
  busyInterviewId,
  onToggleArchived,
  onAddInterview,
  onEditInterview,
  onSelectInterview,
  onUploadAudio,
  onTranscribeAudio,
  onAnalyzeInterview,
  onArchiveInterview,
  onDeleteInterview,
}: InterviewManagementTableProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filteredInterviews = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return interviews;
    return interviews.filter((iv) => {
      const hay = [
        iv.candidate.display_name,
        iv.candidate.candidate_code,
        iv.role_title,
        iv.department ?? "",
        iv.interviewer_name ?? "",
        iv.interviewer_designation ?? "",
        iv.interview_round ?? "",
        iv.evaluations[0]?.evaluator_name ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [interviews, searchQuery]);

  async function handleRowFileUpload(
    interviewId: string,
    e: ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setActionError(null);
    setActionSuccess(null);

    const lower = file.name.toLowerCase();
    if (!ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
      setActionError("Only MP3, WAV, and M4A interview recordings are allowed.");
      return;
    }
    if (file.size === 0) {
      setActionError("Selected audio file is empty.");
      return;
    }
    if (file.size > MAX_AUDIO_BYTES) {
      setActionError("Audio file exceeds the 15 MB upload limit.");
      return;
    }

    try {
      await onUploadAudio(interviewId, file);
      setActionSuccess(
        `Uploaded ${file.name}. Ready for automatic Groq speech-to-text transcription.`
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Audio upload failed."
      );
    }
  }

  return (
    <section
      aria-labelledby="interview-mgmt-heading"
      className="rounded-[20px] border border-[#E7E7E7] bg-[#FFFFFF] p-6 shadow-[0_12px_32px_-12px_rgba(20,20,20,0.09)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#141414]">
            Searchable Interview Library
          </p>
          <h2
            id="interview-mgmt-heading"
            className="mt-1 text-lg font-bold tracking-tight text-[#141414]"
          >
            Interview Management, Audio &amp; Processing Pipeline
          </h2>
          <p className="mt-0.5 text-xs text-[#7A7A7A]">
            Create unlimited interviews, upload MP3/WAV/M4A recordings (max 15 MB), transcribe via Groq Whisper, and run rubric evidence analysis.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-full border border-[#E7E7E7] bg-[#F6F6F6] p-1 text-xs">
            <button
              type="button"
              onClick={() => onToggleArchived(false)}
              className={`rounded-full px-3 py-1 font-semibold transition-colors ${
                !showArchived
                  ? "bg-[#141414] text-[#FFFFFF]"
                  : "text-[#7A7A7A] hover:text-[#141414]"
              }`}
            >
              Active
            </button>
            <button
              type="button"
              onClick={() => onToggleArchived(true)}
              className={`rounded-full px-3 py-1 font-semibold transition-colors ${
                showArchived
                  ? "bg-[#141414] text-[#FFFFFF]"
                  : "text-[#7A7A7A] hover:text-[#141414]"
              }`}
            >
              Include Archived
            </button>
          </div>

          <button
            type="button"
            onClick={onAddInterview}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#141414] px-4 py-2 text-xs font-semibold text-[#FFFFFF] shadow-[0_8px_18px_-8px_rgba(239,97,49,0.65)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#141414]"
          >
            <PlusIcon className="h-3.5 w-3.5" />
            <span>Add New Interview</span>
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[260px] flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2 text-[#7A7A7A]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by candidate, ID, position, department, interviewer, or round..."
            aria-label="Search interview library"
            className="w-full rounded-full border border-[#E7E7E7] bg-[#F6F6F6] py-2 pr-4 pl-9 text-xs text-[#141414] placeholder:text-[#7A7A7A] focus:border-[#141414] focus:bg-[#FFFFFF] focus:outline-none"
          />
        </div>
        <span className="text-xs font-medium text-[#7A7A7A]">
          Showing {filteredInterviews.length} of {interviews.length} interviews
        </span>
      </div>

      {actionError ? (
        <p
          role="alert"
          className="mt-3 rounded-[12px] border border-[#141414]/40 bg-[#F6F6F6] px-3.5 py-2 text-xs font-medium text-[#141414]"
        >
          {actionError}
        </p>
      ) : null}
      {actionSuccess ? (
        <p className="mt-3 rounded-[12px] border border-[#E7E7E7] bg-[#F6F6F6] px-3.5 py-2 text-xs font-medium text-[#141414]">
          {actionSuccess}
        </p>
      ) : null}

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[920px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#E7E7E7] text-[11px] font-semibold tracking-wider text-[#7A7A7A] uppercase">
              <th className="px-3 py-2.5">Candidate</th>
              <th className="px-3 py-2.5">Position &amp; Round</th>
              <th className="px-3 py-2.5">Interviewer</th>
              <th className="px-3 py-2.5">Scheduled / Created</th>
              <th className="px-3 py-2.5">Processing Pipeline</th>
              <th className="px-3 py-2.5 text-right">Library Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E7E7E7]">
            {filteredInterviews.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-8 text-center text-xs text-[#7A7A7A]"
                >
                  No interviews match your filter. Click{" "}
                  <span className="font-semibold text-[#141414]">
                    Add New Interview
                  </span>{" "}
                  to create one.
                </td>
              </tr>
            ) : (
              filteredInterviews.map((iv) => {
                const isSelected = selectedInterviewIds.includes(iv.id);
                const isBusy = busyInterviewId === iv.id;
                const stageIdx = getStageIndex(iv.processing_stage);
                const hasAudio = Boolean(iv.audio_url);
                const interviewerLabel =
                  iv.interviewer_name ||
                  iv.evaluations[0]?.evaluator_name ||
                  "Panel Pending";
                const dateLabel = iv.scheduled_at
                  ? new Date(iv.scheduled_at).toLocaleString(undefined, {
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })
                  : new Date(iv.created_at).toLocaleDateString();

                return (
                  <tr
                    key={iv.id}
                    className={`transition-colors ${
                      iv.is_archived
                        ? "bg-[#F6F6F6]/60 opacity-75"
                        : isSelected
                          ? "bg-[#F6F6F6]/40"
                          : "hover:bg-[#F6F6F6]/70"
                    }`}
                  >
                    <td className="px-3 py-3.5 align-top">
                      <button
                        type="button"
                        onClick={() => onSelectInterview(iv)}
                        className="text-left group"
                      >
                        <div className="flex items-center gap-1.5 font-semibold text-[#141414] group-hover:text-[#141414]">
                          <span>{iv.candidate.display_name}</span>
                          {iv.candidate.is_demo ? (
                            <span className="rounded-full border border-[#E7E7E7] bg-[#F6F6F6] px-2 py-0.5 text-[10px] font-medium text-[#7A7A7A]">
                              Demo
                            </span>
                          ) : null}
                          {iv.is_archived ? (
                            <span className="rounded-full border border-[#7A7A7A]/30 bg-[#E7E7E7] px-2 py-0.5 text-[10px] font-medium text-[#141414]">
                              Archived
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#7A7A7A]">
                          {iv.candidate.candidate_code}
                        </div>
                      </button>
                    </td>

                    <td className="px-3 py-3.5 align-top">
                      <div className="font-medium text-[#141414]">
                        {iv.role_title}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#7A7A7A]">
                        {[iv.department, iv.interview_round]
                          .filter(Boolean)
                          .join(" · ") || `Rubric v${iv.rubric_version}`}
                      </div>
                    </td>

                    <td className="px-3 py-3.5 align-top">
                      <div className="text-[#141414]">{interviewerLabel}</div>
                      {iv.interviewer_designation ? (
                        <div className="mt-0.5 text-[11px] text-[#7A7A7A]">
                          {iv.interviewer_designation}
                        </div>
                      ) : null}
                    </td>

                    <td className="px-3 py-3.5 align-top text-[#7A7A7A]">
                      {dateLabel}
                    </td>

                    <td className="px-3 py-3.5 align-top">
                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center gap-1.5">
                          <StatusBadge
                            variant={
                              iv.processing_stage === "analysis_complete"
                                ? "black"
                                : iv.processing_stage === "failed"
                                  ? "orange"
                                  : iv.processing_stage === "transcript_review" ||
                                      iv.processing_stage === "transcribing" ||
                                      iv.processing_stage === "analyzing"
                                    ? "orange"
                                    : "neutral"
                            }
                            label={formatStageLabel(iv.processing_stage)}
                            showDot
                          />
                          {iv.extracted_evidence.length > 0 ? (
                            <span className="text-[11px] font-medium text-[#7A7A7A]">
                              {iv.extracted_evidence.length} evidence
                            </span>
                          ) : null}
                        </div>

                        {/* 5-step pipeline bar */}
                        <div
                          className="flex items-center gap-1"
                          title={PROCESSING_STEPS.map((s) => s.label).join(" → ")}
                        >
                          {PROCESSING_STEPS.map((step, idx) => {
                            const filled =
                              iv.processing_stage !== "failed" &&
                              stageIdx >= idx;
                            return (
                              <span
                                key={step.key}
                                className={`h-1.5 w-6 rounded-full transition-colors ${
                                  iv.processing_stage === "failed"
                                    ? "bg-[#141414]/35"
                                    : filled
                                      ? idx === PROCESSING_STEPS.length - 1
                                        ? "bg-[#141414]"
                                        : "bg-[#141414]"
                                      : "bg-[#E7E7E7]"
                                }`}
                              />
                            );
                          })}
                        </div>

                        {iv.processing_error ? (
                          <p className="max-w-[220px] truncate text-[11px] text-[#141414]">
                            {iv.processing_error}
                          </p>
                        ) : null}
                      </div>
                    </td>

                    <td className="px-3 py-3.5 align-top">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectInterview(iv)}
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            isSelected
                              ? "border-[#141414] bg-[#141414] text-[#FFFFFF]"
                              : "border-[#E7E7E7] bg-[#FFFFFF] text-[#141414] hover:border-[#141414]"
                          }`}
                        >
                          {isSelected ? "Active" : "Inspect"}
                        </button>

                        <button
                          type="button"
                          onClick={() => onEditInterview(iv)}
                          disabled={isBusy}
                          title="Edit interview metadata"
                          className="rounded-full border border-[#E7E7E7] bg-[#FFFFFF] p-1.5 text-[#141414] transition-colors hover:border-[#141414] disabled:opacity-50"
                        >
                          <EditIcon className="h-3.5 w-3.5" />
                        </button>

                        <label
                          title={hasAudio ? "Re-upload audio" : "Upload MP3/WAV/M4A"}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#E7E7E7] bg-[#FFFFFF] px-2.5 py-1 text-[11px] font-semibold text-[#141414] transition-colors hover:border-[#141414]"
                        >
                          <UploadIcon className="h-3 w-3" />
                          <span>{hasAudio ? "Re-upload" : "Audio"}</span>
                          <input
                            type="file"
                            accept=".mp3,.wav,.m4a,audio/mpeg,audio/wav,audio/mp4"
                            onChange={(e) => handleRowFileUpload(iv.id, e)}
                            disabled={isBusy}
                            className="sr-only"
                          />
                        </label>

                        {hasAudio ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onTranscribeAudio(iv.id)}
                            title="Transcribe uploaded audio with Groq Speech-to-Text"
                            className="inline-flex items-center gap-1 rounded-full border border-[#141414] bg-[#F6F6F6] px-2.5 py-1 text-[11px] font-semibold text-[#141414] transition-colors hover:bg-[#141414] hover:text-[#FFFFFF] disabled:opacity-50"
                          >
                            {isBusy ? (
                              <LoaderIcon className="h-3 w-3 animate-spin" />
                            ) : (
                              <AudioLinesIcon className="h-3 w-3" />
                            )}
                            <span>Transcribe</span>
                          </button>
                        ) : null}

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onAnalyzeInterview(iv.id)}
                          title="Run / Re-run rubric evidence analysis"
                          className="inline-flex items-center gap-1 rounded-full bg-[#141414] px-2.5 py-1 text-[11px] font-semibold text-[#FFFFFF] transition-colors hover:bg-[#141414] disabled:opacity-50"
                        >
                          {isBusy ? (
                            <LoaderIcon className="h-3 w-3 animate-spin" />
                          ) : (
                            <SparklesIcon className="h-3 w-3" />
                          )}
                          <span>
                            {iv.status === "analyzed" ? "Reanalyse" : "Analyse"}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            onArchiveInterview(iv.id, !iv.is_archived)
                          }
                          title={
                            iv.is_archived
                              ? "Restore interview"
                              : "Archive interview"
                          }
                          className="rounded-full border border-[#E7E7E7] bg-[#FFFFFF] p-1.5 text-[#7A7A7A] transition-colors hover:border-[#141414] hover:text-[#141414] disabled:opacity-50"
                        >
                          {iv.is_archived ? (
                            <ArchiveRestoreIcon className="h-3.5 w-3.5" />
                          ) : (
                            <ArchiveIcon className="h-3.5 w-3.5" />
                          )}
                        </button>

                        {confirmDeleteId === iv.id ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setConfirmDeleteId(null);
                              void onDeleteInterview(iv.id);
                            }}
                            className="rounded-full bg-[#141414] px-2.5 py-1 text-[11px] font-semibold text-[#FFFFFF]"
                          >
                            Confirm Delete
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteId(iv.id)}
                            title="Delete interview"
                            className="rounded-full border border-[#E7E7E7] bg-[#FFFFFF] p-1.5 text-[#7A7A7A] transition-colors hover:border-[#141414] hover:text-[#141414] disabled:opacity-50"
                          >
                            <TrashIcon className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
