"use client";

import { useState, type ChangeEvent, type ReactNode } from "react";
import { ErrorBanner, StatusBadge } from "@/components/shared";
import { UploadIcon, XIcon } from "@/components/shared/icons";
import {
  ApiClientError,
  extractResume,
  updateInterviewMetadata,
  uploadInterviewResume,
} from "@/lib/api/client";
import type { InterviewDetailResponse, InterviewStatus } from "@/types/api";
import { DemoAudioPlayer } from "./DemoAudioPlayer";

export interface CandidateResumeData {
  fileName: string;
  wordCount: number;
  yearsExperience: number;
  matchedSkills: string[];
  rawText: string;
}

interface CandidateInterviewCardProps {
  interview: InterviewDetailResponse;
  accentTheme?: "black" | "orange";
  highlightedExcerpts?: ReadonlyArray<string>;
  resumeData?: CandidateResumeData | null;
  onUploadAudio?: (interviewId: string, file: File) => Promise<void>;
  onUploadResume: (
    interviewId: string,
    resume: CandidateResumeData,
    updatedInterview?: InterviewDetailResponse
  ) => void;
  onTranscribe: (interviewId: string) => Promise<InterviewDetailResponse>;
}

const INTERVIEW_STATUS_LABELS: Record<InterviewStatus, string> = {
  scheduled: "Scheduled",
  transcribed: "Transcribed",
  analyzed: "Analyzed",
};

const KNOWN_SKILLS = [
  "Python",
  "TypeScript",
  "JavaScript",
  "React",
  "Next.js",
  "FastAPI",
  "PostgreSQL",
  "SQL",
  "Docker",
  "Kubernetes",
  "AWS",
  "System Design",
  "Microservices",
  "Testing",
  "CI/CD",
  "Leadership",
  "Mentorship",
];

function parseResumeText(fileName: string, text: string): CandidateResumeData {
  const normalized = text.replace(/\s+/g, " ").trim();
  const wordCount = normalized ? normalized.split(" ").length : 0;
  const yearsMatch = normalized.match(/(\d{1,2})\+?\s*(?:years?|yrs?)/i);
  const yearsExperience = yearsMatch ? Number(yearsMatch[1]) : 0;
  const lower = normalized.toLowerCase();
  const matchedSkills = KNOWN_SKILLS.filter((skill) =>
    lower.includes(skill.toLowerCase())
  );
  return {
    fileName,
    wordCount,
    yearsExperience,
    matchedSkills,
    rawText: normalized.slice(0, 4000),
  };
}

function renderHighlightedComment(
  comment: string,
  highlightedExcerpts: ReadonlyArray<string>
): ReactNode {
  if (!comment || highlightedExcerpts.length === 0) {
    return comment;
  }
  const lowered = comment.toLowerCase();
  for (const excerpt of highlightedExcerpts) {
    const clean = excerpt.trim();
    if (!clean) continue;
    const idx = lowered.indexOf(clean.toLowerCase());
    if (idx !== -1) {
      return (
        <>
          <span>{comment.slice(0, idx)}</span>
          <mark className="rounded bg-[#141414]/15 px-1 font-medium text-[#141414] underline decoration-[#141414]">
            {comment.slice(idx, idx + clean.length)}
          </mark>
          <span>{comment.slice(idx + clean.length)}</span>
        </>
      );
    }
  }
  return comment;
}

export function CandidateInterviewCard({
  interview,
  accentTheme = "black",
  highlightedExcerpts = [],
  resumeData,
  onUploadAudio,
  onUploadResume,
  onTranscribe,
}: CandidateInterviewCardProps) {
  const [isTranscriptModalOpen, setIsTranscriptModalOpen] = useState(false);
  const [isLoadingTranscript, setIsLoadingTranscript] = useState(false);
  const [transcriptError, setTranscriptError] = useState<string | null>(null);
  const [resumeError, setResumeError] = useState<string | null>(null);
  const [isUploadingAudio, setIsUploadingAudio] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [suggestedName, setSuggestedName] = useState<string | null>(null);
  const [isConfirmingName, setIsConfirmingName] = useState(false);

  const isOrangeTheme = accentTheme === "orange";
  const hasTranscript = Boolean(interview.verified_transcript?.trim());
  const evaluation = interview.evaluations[0] ?? null;

  async function handleViewTranscription() {
    setTranscriptError(null);
    if (hasTranscript) {
      setIsTranscriptModalOpen(true);
      return;
    }
    setIsLoadingTranscript(true);
    try {
      await onTranscribe(interview.id);
      setIsTranscriptModalOpen(true);
    } catch (err) {
      setTranscriptError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load transcription."
      );
    } finally {
      setIsLoadingTranscript(false);
    }
  }

  async function handleAudioFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !onUploadAudio) return;
    setAudioError(null);
    setIsUploadingAudio(true);
    try {
      await onUploadAudio(interview.id, file);
    } catch (err) {
      setAudioError(
        err instanceof Error ? err.message : "Unable to upload audio file."
      );
    } finally {
      setIsUploadingAudio(false);
    }
  }

  async function handleResumeFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setResumeError(null);

    if (file.size === 0) {
      setResumeError("Selected resume file is empty.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setResumeError("Resume file exceeds 5 MB limit.");
      return;
    }

    try {
      const [updated, extracted] = await Promise.all([
        uploadInterviewResume(interview.id, file),
        extractResume(file).catch(() => null),
      ]);
      const parsed = parseResumeText(
        updated.resume_filename ?? file.name,
        updated.resume_text ?? ""
      );
      if (
        extracted?.extracted_candidate_name &&
        extracted.extracted_candidate_name.toLowerCase() !==
          interview.candidate.display_name.toLowerCase()
      ) {
        setSuggestedName(extracted.extracted_candidate_name);
      }
      onUploadResume(interview.id, parsed, updated);
    } catch (err) {
      try {
        const extracted = await extractResume(file);
        if (
          extracted.extracted_candidate_name &&
          extracted.extracted_candidate_name.toLowerCase() !==
            interview.candidate.display_name.toLowerCase()
        ) {
          setSuggestedName(extracted.extracted_candidate_name);
        }
        onUploadResume(interview.id, {
          fileName: extracted.filename,
          wordCount: extracted.word_count,
          yearsExperience: extracted.years_experience,
          matchedSkills: extracted.matched_skills,
          rawText: extracted.text,
        });
      } catch {
        setResumeError(
          err instanceof Error ? err.message : "Unable to store resume file."
        );
      }
    }
  }

  async function handleConfirmExtractedName() {
    if (!suggestedName) return;
    setIsConfirmingName(true);
    try {
      const updated = await updateInterviewMetadata(interview.id, {
        candidate_name: suggestedName,
      });
      onUploadResume(
        interview.id,
        resumeData ??
          parseResumeText(
            updated.resume_filename ?? "resume",
            updated.resume_text ?? ""
          ),
        updated
      );
      setSuggestedName(null);
    } catch (err) {
      setResumeError(
        err instanceof Error ? err.message : "Unable to confirm candidate name."
      );
    } finally {
      setIsConfirmingName(false);
    }
  }

  return (
    <>
      <article className="overflow-hidden rounded-[20px] border border-[#E7E7E7] bg-[#FFFFFF] shadow-[0_14px_34px_-12px_rgba(20,20,20,0.12)] transition-all duration-200 hover:-translate-y-0.5">
        {/* Solid Black Candidate Header */}
        <header className="flex flex-wrap items-center justify-between gap-2 bg-[#141414] p-5 text-white">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold tracking-tight text-white">
                {interview.candidate.display_name}
              </h2>
              <code className="rounded-full border border-white/25 bg-white/15 px-2.5 py-0.5 font-mono text-[11px] text-white">
                {interview.candidate.candidate_code}
              </code>
            </div>
            <p className="mt-0.5 text-xs text-white/85">
              {interview.role_title}
            </p>
          </div>
          <StatusBadge
            variant={isOrangeTheme ? "black" : "neutral"}
            label={INTERVIEW_STATUS_LABELS[interview.status]}
            showDot
          />
        </header>

        {suggestedName ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E7E7] bg-[#FFFFFF] px-5 py-2.5 text-xs">
            <span className="text-[#141414]">
              Extracted resume name: <strong>{suggestedName}</strong>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isConfirmingName}
                onClick={() => void handleConfirmExtractedName()}
                className="rounded-full bg-[#141414] px-3 py-1 text-[11px] font-semibold text-white disabled:opacity-50"
              >
                {isConfirmingName ? "Confirming..." : "Confirm Name"}
              </button>
              <button
                type="button"
                onClick={() => setSuggestedName(null)}
                className="rounded-full border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-1 text-[11px] font-medium text-[#141414]"
              >
                Keep Current
              </button>
            </div>
          </div>
        ) : null}

        <div className="space-y-4 p-5">
          {/* Audio Player */}
          <DemoAudioPlayer
            audioUrl={interview.audio_url}
            audioFilename={interview.audio_filename}
            candidateName={interview.candidate.display_name}
          />

          {/* Action Row: Edit/Upload Audio + Edit/Upload Resume + View Transcription */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E7E7E7] bg-[#FFFFFF] p-3">
            <div className="flex flex-wrap items-center gap-2">
              {onUploadAudio ? (
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#141414] bg-[#FFFFFF] px-3.5 py-1.5 text-xs font-semibold text-[#141414] transition-colors hover:bg-[#141414] hover:text-white">
                  <UploadIcon className="h-3.5 w-3.5" />
                  <span>
                    {isUploadingAudio
                      ? "Uploading Audio..."
                      : interview.audio_url
                        ? "Edit Audio"
                        : "Upload Audio"}
                  </span>
                  <input
                    type="file"
                    accept=".mp3,.wav,.m4a,audio/*"
                    onChange={handleAudioFileChange}
                    className="sr-only"
                  />
                </label>
              ) : null}

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#141414] bg-[#FFFFFF] px-3.5 py-1.5 text-xs font-semibold text-[#141414] transition-colors hover:bg-[#141414] hover:text-white">
                <UploadIcon className="h-3.5 w-3.5" />
                <span>
                  {resumeData?.fileName || interview.resume_filename
                    ? `Edit Resume (${resumeData?.fileName ?? interview.resume_filename})`
                    : "Upload Resume"}
                </span>
                <input
                  type="file"
                  accept=".txt,.md,.pdf,.doc,.docx"
                  onChange={handleResumeFileChange}
                  className="sr-only"
                />
              </label>
            </div>

            <button
              type="button"
              disabled={isLoadingTranscript}
              onClick={() => void handleViewTranscription()}
              className="rounded-full bg-[#141414] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#141414] disabled:opacity-50"
            >
              {isLoadingTranscript
                ? "Loading Transcription..."
                : "View Transcription"}
            </button>
          </div>

          {audioError ? (
            <p className="text-xs font-medium text-[#141414]">{audioError}</p>
          ) : null}

          {transcriptError ? (
            <ErrorBanner
              title="Transcription Unavailable"
              code="TRANSCRIPT_ERROR"
              message={transcriptError}
            />
          ) : null}

          {resumeError ? (
            <p className="text-xs font-medium text-[#141414]">{resumeError}</p>
          ) : null}

          {/* Compact Evaluator Scores & Remarks */}
          {evaluation ? (
            <div className="space-y-3 rounded-2xl border border-[#E7E7E7] bg-[#FFFFFF] p-4">
              <div className="flex items-center justify-between border-b border-[#E7E7E7] pb-2">
                <span className="text-xs font-semibold text-[#141414]">
                  Evaluator: {evaluation.evaluator_name}
                </span>
                <span className="text-[11px] text-[#7A7A7A]">
                  {evaluation.scores.length} rubric criteria
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {evaluation.scores.map((s) => (
                  <div
                    key={s.competency_key}
                    className="rounded-xl border border-[#E7E7E7] bg-[#FFFFFF] px-2.5 py-2"
                  >
                    <div className="flex items-center justify-between text-[11px] font-semibold text-[#141414]">
                      <span className="truncate pr-1">{s.competency_name}</span>
                      <span
                        className={
                          s.score <= 2 ? "text-[#141414]" : "text-[#141414]"
                        }
                      >
                        {s.score}/4
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#E7E7E7]">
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

              <p className="rounded-xl border border-[#E7E7E7] bg-[#FFFFFF] p-3 text-xs leading-5 text-[#141414]">
                {renderHighlightedComment(
                  evaluation.comments,
                  highlightedExcerpts
                )}
              </p>
            </div>
          ) : (
            <div className="rounded-2xl border border-[#E7E7E7] bg-[#FFFFFF] p-3.5 text-xs text-[#7A7A7A]">
              No evaluator remarks recorded yet.
            </div>
          )}
        </div>
      </article>

      {/* Transcription Modal — only shown when "View Transcription" is clicked */}
      {isTranscriptModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={`transcript-modal-${interview.id}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="max-h-[85vh] w-full max-w-2xl overflow-hidden rounded-[20px] border border-[#E7E7E7] bg-[#FFFFFF] shadow-[0_24px_60px_-16px_rgba(20,20,20,0.3)] flex flex-col">
            <div className="flex items-center justify-between bg-[#141414] px-6 py-4 text-white">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#141414]">
                  Interview Transcription
                </p>
                <h3
                  id={`transcript-modal-${interview.id}`}
                  className="text-base font-bold"
                >
                  {interview.candidate.display_name} — {interview.role_title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsTranscriptModalOpen(false)}
                aria-label="Close transcription modal"
                className="rounded-full border border-white/20 p-1.5 text-white hover:border-[#141414]"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="overflow-y-auto p-6 space-y-3">
              {interview.transcript_turns.length > 0 ? (
                interview.transcript_turns.map((turn, idx) => (
                  <div
                    key={`${idx}-${turn.char_start}`}
                    className="rounded-xl border border-[#E7E7E7] bg-[#F6F6F6] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between font-semibold text-[#141414]">
                      <span>{turn.speaker}</span>
                      <span className="font-mono text-[10px] text-[#7A7A7A]">
                        {turn.char_start}–{turn.char_end}
                      </span>
                    </div>
                    <p className="mt-1 leading-5 text-[#141414]">{turn.text}</p>
                  </div>
                ))
              ) : (
                <pre className="whitespace-pre-wrap font-mono text-xs leading-5 text-[#141414]">
                  {interview.verified_transcript ||
                    interview.reference_transcript ||
                    "No transcription text available."}
                </pre>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
