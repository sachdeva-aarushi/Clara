"use client";

import { useState, type ReactNode } from "react";
import {
  ErrorBanner,
  LoadingState,
  StatusBadge,
  type StatusVariant,
} from "@/components/shared";
import { ApiClientError } from "@/lib/api/client";
import type {
  EvidenceStrengthOrGap,
  FindingCategory,
  FindingSeverity,
  InterviewDetailResponse,
  InterviewStatus,
  TranscriptUpdateRequest,
} from "@/types/api";
import { DemoAudioPlayer } from "./DemoAudioPlayer";

interface CandidateInterviewCardProps {
  interview: InterviewDetailResponse;
  accentTheme?: "black" | "orange";
  highlightedExcerpts?: ReadonlyArray<string>;
  onTranscribe: (interviewId: string) => Promise<InterviewDetailResponse>;
  onSaveTranscript: (
    interviewId: string,
    payload: TranscriptUpdateRequest
  ) => Promise<InterviewDetailResponse>;
  onAnalyze: (interviewId: string) => Promise<InterviewDetailResponse>;
}

interface ScopedErrorState {
  code?: string;
  message: string;
  detail?: string | null;
}

const INTERVIEW_STATUS_LABELS: Record<InterviewStatus, string> = {
  scheduled: "Scheduled",
  transcribed: "Transcribed",
  analyzed: "Analyzed",
};

const EVIDENCE_BADGE_VARIANTS: Record<EvidenceStrengthOrGap, StatusVariant> = {
  strength: "ok",
  adequate: "teal",
  gap: "warning",
  unclear: "neutral",
};

const SEVERITY_VARIANTS: Record<FindingSeverity, StatusVariant> = {
  high: "critical",
  medium: "warning",
  low: "neutral",
};

const STAGE2_CATEGORY_LABELS: Partial<Record<FindingCategory, string>> = {
  unsupported_judgment: "Unsupported Judgment",
  subjective_label: "Subjective Label",
  inconsistent_characterization: "Inconsistent Characterization",
  missing_evidence: "Missing Evidence",
};

const EVALUATIVE_TERMS = [
  "confident",
  "aggressive",
  "assertive",
  "abrasive",
  "arrogant",
  "bossy",
  "commanding",
  "pushy",
  "collaborative",
  "defensive",
];

function extractErrorState(
  err: unknown,
  fallbackMessage: string
): ScopedErrorState {
  if (err instanceof ApiClientError) {
    let detail: string | null = null;
    if (typeof err.details === "string") {
      detail = err.details;
    } else if (Array.isArray(err.details)) {
      detail = err.details
        .map((item) =>
          typeof item === "object" && item !== null && "msg" in item
            ? String(item.msg)
            : JSON.stringify(item)
        )
        .join(" ");
    } else if (err.details && typeof err.details === "object") {
      detail = JSON.stringify(err.details);
    }
    return {
      code: err.code,
      message: err.message,
      detail,
    };
  }
  return {
    code: "UNKNOWN_ERROR",
    message: err instanceof Error ? err.message : fallbackMessage,
  };
}

function renderHighlightedComment(
  text: string,
  explicitExcerpts: ReadonlyArray<string>
): ReactNode {
  const candidates = explicitExcerpts
    .map((item) => item.trim())
    .filter((item) => item.length > 0 && text.includes(item));

  if (candidates.length > 0) {
    const primary = candidates.reduce((longest, current) =>
      current.length > longest.length ? current : longest
    );
    const idx = text.indexOf(primary);
    if (idx !== -1) {
      const before = text.slice(0, idx);
      const match = text.slice(idx, idx + primary.length);
      const after = text.slice(idx + primary.length);
      return (
        <>
          {before}
          <mark className="rounded-xs border-b border-[#EF6131] bg-[#EF6131]/12 px-0.5 text-[#141414]">
            {match}
          </mark>
          {after}
        </>
      );
    }
  }

  const pattern = new RegExp(`\\b(${EVALUATIVE_TERMS.join("|")})\\b`, "gi");
  const segments: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null = pattern.exec(text);

  while (match !== null) {
    if (match.index > lastIndex) {
      segments.push(text.slice(lastIndex, match.index));
    }
    const matchedWord = match[0];
    segments.push(
      <mark
        key={`${match.index}-${matchedWord}`}
        className="rounded-xs border-b border-[#EF6131] bg-[#EF6131]/10 px-1 font-medium text-[#141414]"
      >
        {matchedWord}
      </mark>
    );
    lastIndex = match.index + matchedWord.length;
    match = pattern.exec(text);
  }

  if (lastIndex < text.length) {
    segments.push(text.slice(lastIndex));
  }

  return segments.length > 0 ? segments : text;
}

export function CandidateInterviewCard({
  interview,
  accentTheme = "black",
  highlightedExcerpts = [],
  onTranscribe,
  onSaveTranscript,
  onAnalyze,
}: CandidateInterviewCardProps) {
  const [draftTranscript, setDraftTranscript] = useState(
    interview.verified_transcript ?? ""
  );
  const [editedBy, setEditedBy] = useState("HR Reviewer");
  const [showStructure, setShowStructure] = useState(false);
  const [openSections, setOpenSections] = useState<{
    audio: boolean;
    transcript: boolean;
    evidence: boolean;
    feedback: boolean;
    findings: boolean;
  }>({
    audio: true,
    transcript: false,
    evidence: false,
    feedback: true,
    findings: false,
  });

  function toggleSection(
    key: "audio" | "transcript" | "evidence" | "feedback" | "findings"
  ) {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isSavingTranscript, setIsSavingTranscript] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [transcriptSavedMessage, setTranscriptSavedMessage] = useState<
    string | null
  >(null);

  const [transcriptError, setTranscriptError] =
    useState<ScopedErrorState | null>(null);
  const [analyzeError, setAnalyzeError] = useState<ScopedErrorState | null>(
    null
  );

  const savedServerTranscript = interview.verified_transcript ?? "";
  const isTranscriptDirty = draftTranscript !== savedServerTranscript;
  const hasVerifiedTranscript = savedServerTranscript.trim().length > 0;

  async function handleLoadReferenceTranscript() {
    setTranscriptError(null);
    setTranscriptSavedMessage(null);
    setIsTranscribing(true);
    try {
      const updated = await onTranscribe(interview.id);
      setDraftTranscript(updated.verified_transcript ?? "");
      setTranscriptSavedMessage("Verified reference transcript loaded.");
    } catch (err) {
      setTranscriptError(
        extractErrorState(err, "Unable to load verified reference transcript.")
      );
    } finally {
      setIsTranscribing(false);
    }
  }

  async function handleSaveTranscript() {
    setTranscriptError(null);
    setTranscriptSavedMessage(null);

    const normalized = draftTranscript.trim();
    if (normalized.length < 20) {
      setTranscriptError({
        code: "VALIDATION_ERROR",
        message:
          "Verified transcript must contain at least 20 characters before saving.",
      });
      return;
    }

    setIsSavingTranscript(true);
    try {
      const updated = await onSaveTranscript(interview.id, {
        verified_transcript: draftTranscript,
        edited_by: editedBy.trim() || "HR Reviewer",
      });
      setDraftTranscript(updated.verified_transcript ?? "");
      setTranscriptSavedMessage("Transcript edits saved.");
    } catch (err) {
      setTranscriptError(
        extractErrorState(err, "Unable to save verified transcript.")
      );
    } finally {
      setIsSavingTranscript(false);
    }
  }

  async function handleAnalyzeInterview() {
    setAnalyzeError(null);
    setIsAnalyzing(true);
    try {
      await onAnalyze(interview.id);
    } catch (err) {
      setAnalyzeError(
        extractErrorState(
          err,
          "Unable to extract competency evidence from transcript."
        )
      );
    } finally {
      setIsAnalyzing(false);
    }
  }

  const transcriptFindings = interview.findings.filter(
    (finding) => finding.source_type === "interview_transcript"
  );

  const isOrangeTheme = accentTheme === "orange";

  return (
    <article
      className={`overflow-hidden rounded-[20px] border bg-[#FFFFFF] shadow-[0_14px_34px_-12px_rgba(20,20,20,0.12)] transition-all duration-200 hover:-translate-y-0.5 ${
        isOrangeTheme ? "border-[#EF6131]/50" : "border-[#141414]"
      }`}
    >
      {/* Distinct Black / Orange Candidate Header */}
      <header
        className={`space-y-3 p-5 ${
          isOrangeTheme ? "bg-[#EF6131] text-white" : "bg-[#141414] text-white"
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-semibold tracking-tight text-white">
                {interview.candidate.display_name}
              </h2>
              <code className="rounded-full border border-white/25 bg-white/15 px-2.5 py-0.5 font-mono text-[11px] text-white">
                {interview.candidate.candidate_code}
              </code>
              {interview.candidate.is_demo ? (
                <span className="rounded-full border border-white/20 px-2.5 py-0.5 text-[11px] text-white/90">
                  Synthetic Demo
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-xs text-white/85">
              {interview.role_title} · Rubric v{interview.rubric_version}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge
              variant={isOrangeTheme ? "black" : "orange"}
              label={INTERVIEW_STATUS_LABELS[interview.status]}
              showDot
            />
            <span className="rounded-full border border-white/25 bg-white/10 px-2.5 py-0.5 text-xs font-medium text-white">
              Rubric v{interview.rubric_version}
            </span>
          </div>
        </div>
      </header>

      <div className="space-y-4 p-5">
        {/* Compact Profile Card */}
        <div className="rounded-2xl border border-[#E7E7E7] bg-[#F6F6F6] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A7A7A]">
              Candidate Profile &amp; Qualifications
            </p>
            {interview.interview_round || interview.department ? (
              <span className="text-[11px] font-medium text-[#7A7A7A]">
                {[interview.department, interview.interview_round]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            ) : null}
          </div>
          <p className="mt-1 line-clamp-2 text-xs leading-5 text-[#141414]">
            {interview.candidate.qualifications_summary}
          </p>
        </div>

        {/* Collapsible Audio Recording Card */}
        <div className="rounded-2xl border border-[#E7E7E7] bg-[#FFFFFF]">
          <button
            type="button"
            onClick={() => toggleSection("audio")}
            className="flex w-full items-center justify-between px-4 py-3 text-left"
          >
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[#141414]">
                Audio Recording
              </span>
              <StatusBadge
                variant={interview.audio_url ? "black" : "neutral"}
                label={interview.audio_url ? "Audio Attached" : "No Audio"}
              />
            </div>
            <span className="text-[11px] font-semibold text-[#EF6131]">
              {openSections.audio ? "Hide" : "Expand"}
            </span>
          </button>
          {openSections.audio ? (
            <div className="border-t border-[#E7E7E7] p-3.5">
              <DemoAudioPlayer
                audioUrl={interview.audio_url}
                candidateName={interview.candidate.display_name}
              />
            </div>
          ) : null}
        </div>

        {/* Collapsible Verified Reference Transcript */}
        <section
          className="rounded-2xl border border-[#E7E7E7] bg-[#FFFFFF]"
          aria-label="Verified Reference Transcript"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <button
              type="button"
              onClick={() => toggleSection("transcript")}
              className="flex items-center gap-2 text-left"
            >
              <h3 className="text-xs font-semibold text-[#141414]">
                Transcript
              </h3>
              <StatusBadge
                variant={hasVerifiedTranscript ? "ok" : "neutral"}
                label={
                  hasVerifiedTranscript
                    ? `${interview.transcript_turns.length} Turns Verified`
                    : "Pending"
                }
              />
              <span className="text-[11px] font-semibold text-[#EF6131]">
                {openSections.transcript ? "Hide" : "Expand"}
              </span>
            </button>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={isTranscribing || isSavingTranscript}
                onClick={() => {
                  setOpenSections((prev) => ({ ...prev, transcript: true }));
                  void handleLoadReferenceTranscript();
                }}
                className="rounded-full border border-[#E7E7E7] bg-[#F6F6F6] px-2.5 py-1 text-[11px] font-medium text-[#141414] transition-colors hover:border-[#141414] disabled:opacity-50"
              >
                {isTranscribing ? "Loading..." : "Load Reference"}
              </button>
              <button
                type="button"
                disabled={isSavingTranscript || isTranscribing}
                onClick={() => void handleSaveTranscript()}
                className="rounded-full bg-[#141414] px-3 py-1 text-[11px] font-medium text-white transition-colors hover:bg-[#EF6131] disabled:opacity-50"
              >
                {isSavingTranscript ? "Saving..." : "Save Transcript"}
              </button>
            </div>
          </div>

          {openSections.transcript ? (
            <div className="space-y-3 border-t border-[#E7E7E7] p-4">
              {transcriptError ? (
                <ErrorBanner
                  title="Transcript Action Failed"
                  code={transcriptError.code}
                  message={transcriptError.message}
                  detail={transcriptError.detail}
                />
              ) : null}

              {transcriptSavedMessage && !isTranscriptDirty ? (
                <p className="text-xs font-medium text-[#141414]">
                  {transcriptSavedMessage}
                </p>
              ) : null}

              <textarea
                aria-label={`${interview.candidate.display_name} verified reference transcript`}
                rows={7}
                value={draftTranscript}
                onChange={(e) => {
                  setDraftTranscript(e.target.value);
                  setTranscriptSavedMessage(null);
                }}
                placeholder="Click 'Load Reference' or enter transcript text..."
                className="w-full rounded-xl border border-[#E7E7E7] bg-[#FFFFFF] p-3 font-mono text-xs leading-5 text-[#141414] focus:border-[#141414] focus:outline-none"
              />

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#7A7A7A]">
                <div className="flex items-center gap-2">
                  <label
                    htmlFor={`editor-${interview.id}`}
                    className="text-xs text-[#7A7A7A]"
                  >
                    Edited by
                  </label>
                  <input
                    id={`editor-${interview.id}`}
                    type="text"
                    value={editedBy}
                    onChange={(e) => setEditedBy(e.target.value)}
                    className="w-36 rounded-lg border border-[#E7E7E7] bg-[#FFFFFF] px-2.5 py-1 text-xs text-[#141414]"
                  />
                  {isTranscriptDirty ? (
                    <StatusBadge variant="warning" label="Unsaved edits" />
                  ) : null}
                </div>

                <button
                  type="button"
                  onClick={() => setShowStructure((prev) => !prev)}
                  className="text-xs font-medium text-[#141414] underline-offset-2 hover:underline"
                >
                  {showStructure
                    ? "Hide Question Set & Parsed Turns"
                    : `View Question Set (${interview.question_set.length}) & Turns (${interview.transcript_turns.length})`}
                </button>
              </div>

        {showStructure ? (
          <div className="space-y-3 rounded-md border border-[#E7E7E7] bg-[#F6F6F6] p-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A7A7A]">
                Rubric-Aligned Interview Questions ({interview.question_set.length})
              </p>
              <ol className="mt-2 space-y-1.5">
                {interview.question_set.map((q) => (
                  <li
                    key={`${q.question_index}-${q.competency_key}`}
                    className="rounded border border-[#E7E7E7] bg-[#FFFFFF] p-2 text-xs"
                  >
                    <span className="font-semibold text-[#141414]">
                      Q{q.question_index} · {q.competency_name}:
                    </span>{" "}
                    <span className="text-[#141414]">{q.prompt}</span>
                  </li>
                ))}
              </ol>
            </div>

            {interview.transcript_turns.length > 0 ? (
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A7A7A]">
                  Parsed Transcript Turns ({interview.transcript_turns.length})
                </p>
                <div className="mt-2 max-h-56 space-y-1.5 overflow-y-auto pr-1">
                  {interview.transcript_turns.map((turn, idx) => (
                    <div
                      key={`${idx}-${turn.char_start}-${turn.char_end}`}
                      className="rounded border border-[#E7E7E7] bg-[#FFFFFF] p-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[#141414]">
                          {turn.speaker}
                          {turn.question_index !== null
                            ? ` · Q${turn.question_index}`
                            : ""}
                          {turn.competency_key ? ` (${turn.competency_key})` : ""}
                        </span>
                        <span className="font-mono text-[11px] text-[#7A7A7A]">
                          chars {turn.char_start}–{turn.char_end}
                        </span>
                      </div>
                      <p className="mt-1 text-[#141414]">{turn.text}</p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
            </div>
          ) : null}
      </section>

      {/* Collapsible Competency Evidence */}
      <section
        className="rounded-2xl border border-[#E7E7E7] bg-[#FFFFFF]"
        aria-label="Competency Evidence Extraction"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <button
            type="button"
            onClick={() => toggleSection("evidence")}
            className="flex flex-wrap items-center gap-2 text-left"
          >
            <h3 className="text-xs font-semibold text-[#141414]">
              Competency Evidence
            </h3>
            <StatusBadge
              variant={interview.extracted_evidence.length > 0 ? "black" : "neutral"}
              label={`${interview.extracted_evidence.length} Items`}
            />
            {transcriptFindings.length > 0 ? (
              <StatusBadge
                variant="orange"
                label={`${transcriptFindings.length} Flagged`}
              />
            ) : null}
            <span className="text-[11px] font-semibold text-[#EF6131]">
              {openSections.evidence ? "Hide" : "Expand"}
            </span>
          </button>
          <button
            type="button"
            disabled={isAnalyzing || !hasVerifiedTranscript || isTranscriptDirty}
            onClick={() => {
              setOpenSections((prev) => ({ ...prev, evidence: true }));
              void handleAnalyzeInterview();
            }}
            className="rounded-full bg-[#141414] px-3 py-1 text-[11px] font-medium text-white transition-colors hover:bg-[#EF6131] disabled:opacity-50"
          >
            {isAnalyzing ? "Extracting..." : "Extract Evidence"}
          </button>
        </div>

        {openSections.evidence ? (
          <div className="space-y-3 border-t border-[#E7E7E7] p-4">

        {!hasVerifiedTranscript ? (
          <p className="text-xs text-[#7A7A7A]">
            Load or save the verified transcript above before running evidence
            extraction.
          </p>
        ) : isTranscriptDirty ? (
          <p className="text-xs text-[#EF6131]">
            Save your transcript edits before extracting competency evidence.
          </p>
        ) : null}

        {isAnalyzing ? (
          <LoadingState
            label={`Analyzing ${interview.candidate.display_name}'s transcript`}
            description="Extracting rubric-mapped competency evidence and verifying verbatim character spans via Groq."
          />
        ) : null}

        {analyzeError ? (
          <ErrorBanner
            title={
              analyzeError.code === "CONFIGURATION_ERROR"
                ? "AI Provider Configuration Required"
                : "Competency Evidence Extraction Failed"
            }
            code={analyzeError.code}
            message={analyzeError.message}
            detail={
              analyzeError.code === "CONFIGURATION_ERROR"
                ? "Configure GROQ_API_KEY in backend/.env to run transcript analysis. No fabricated results are shown."
                : analyzeError.detail
            }
            onRetry={
              hasVerifiedTranscript && !isTranscriptDirty
                ? () => void handleAnalyzeInterview()
                : undefined
            }
          />
        ) : null}

        {interview.extracted_evidence.length === 0 ? (
          <div className="rounded-md border border-[#E7E7E7] bg-[#F6F6F6] p-3 text-xs text-[#7A7A7A]">
            No extracted competency evidence persisted yet. Run{" "}
            <span className="font-medium text-[#141414]">
              Extract Competency Evidence
            </span>{" "}
            after loading the verified transcript.
          </div>
        ) : (
          <div className="space-y-2.5">
            {interview.extracted_evidence.map((item, idx) => (
              <div
                key={`${item.competency_key}-${item.question_index}-${idx}`}
                className="rounded-md border border-[#E7E7E7] bg-[#F6F6F6] p-3 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-[#141414]">
                      Q{item.question_index} · {item.competency_name}
                    </span>
                    <StatusBadge
                      variant={EVIDENCE_BADGE_VARIANTS[item.strength_or_gap]}
                      label={item.strength_or_gap}
                    />
                  </div>
                  <span className="font-mono text-[11px] text-[#7A7A7A]">
                    chars {item.char_start}–{item.char_end}
                  </span>
                </div>
                <p className="text-xs leading-5 text-[#141414]">
                  {item.summary}
                </p>
                <blockquote className="rounded border-l-2 border-[#141414] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#141414]">
                  &ldquo;{item.excerpt}&rdquo;
                </blockquote>
              </div>
            ))}
          </div>
        )}

        {transcriptFindings.length > 0 ? (
          <div className="space-y-2 pt-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#7A7A7A]">
              Transcript-Level Findings ({transcriptFindings.length})
            </p>
            {transcriptFindings.map((finding) => (
              <div
                key={finding.id}
                className="rounded-md border border-[#E7E7E7] bg-[#FFFFFF] p-3 space-y-1.5"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge
                    variant={SEVERITY_VARIANTS[finding.severity]}
                    label={`${finding.severity.toUpperCase()} severity`}
                    showDot
                  />
                  <StatusBadge
                    variant="navy"
                    label={
                      STAGE2_CATEGORY_LABELS[finding.category] ??
                      finding.category.replace(/_/g, " ")
                    }
                  />
                  <span className="font-mono text-[11px] text-[#7A7A7A]">
                    chars {finding.char_start}–{finding.char_end}
                  </span>
                </div>
                <p className="text-xs text-[#141414]">{finding.rationale}</p>
                <blockquote className="rounded border-l-2 border-[#EF6131] bg-[#F6F6F6] px-2.5 py-1.5 text-xs text-[#141414]">
                  &ldquo;{finding.excerpt}&rdquo;
                </blockquote>
              </div>
            ))}
          </div>
        ) : null}
          </div>
        ) : null}
      </section>

      {/* Collapsible Evaluator Feedback & Scores */}
      <section
        className="rounded-2xl border border-[#E7E7E7] bg-[#FFFFFF]"
        aria-label="Human Evaluator Feedback and Scores"
      >
        <button
          type="button"
          onClick={() => toggleSection("feedback")}
          className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left"
        >
          <div className="flex items-center gap-2">
            <h3 className="text-xs font-semibold text-[#141414]">
              Evaluator Feedback &amp; Scores
            </h3>
            <StatusBadge
              variant={interview.evaluations.length > 0 ? "black" : "neutral"}
              label={`${interview.evaluations.length} evaluation${interview.evaluations.length === 1 ? "" : "s"}`}
            />
          </div>
          <span className="text-[11px] font-semibold text-[#EF6131]">
            {openSections.feedback ? "Hide" : "Expand"}
          </span>
        </button>

        {openSections.feedback ? (
          <div className="border-t border-[#E7E7E7] p-4">

        {interview.evaluations.length === 0 ? (
          <div className="rounded-md border border-[#E7E7E7] bg-[#F6F6F6] p-3 text-xs text-[#7A7A7A]">
            No evaluator feedback recorded for this interview.
          </div>
        ) : (
          <div className="space-y-3">
            {interview.evaluations.map((evaluation) => (
              <div
                key={evaluation.id}
                className="rounded-md border border-[#E7E7E7] bg-[#F6F6F6] p-3.5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E7E7]/70 pb-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-[#141414]">
                      Evaluator: {evaluation.evaluator_name}
                    </span>
                    <StatusBadge
                      variant="neutral"
                      label={`Rubric v${evaluation.rubric_version}`}
                    />
                  </div>
                  {evaluation.submitted_at ? (
                    <span className="text-[11px] text-[#7A7A7A]">
                      Submitted{" "}
                      {new Date(evaluation.submitted_at).toLocaleDateString()}
                    </span>
                  ) : null}
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {evaluation.scores.map((scoreEntry) => (
                    <div
                      key={scoreEntry.competency_key}
                      className="rounded border border-[#E7E7E7] bg-[#FFFFFF] p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[#141414]">
                          {scoreEntry.competency_name}
                        </span>
                        <span className="rounded border border-[#141414]/25 bg-[#141414]/8 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#141414]">
                          {scoreEntry.score} / 4
                        </span>
                      </div>
                      {scoreEntry.notes ? (
                        <p className="mt-1 text-[11px] text-[#7A7A7A]">
                          {scoreEntry.notes}
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>

                <div className="rounded border border-[#E7E7E7] bg-[#FFFFFF] p-3 space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A7A7A]">
                    Narrative Evaluator Comment
                  </p>
                  <p className="text-xs leading-5 text-[#141414]">
                    {renderHighlightedComment(
                      evaluation.comments,
                      highlightedExcerpts
                    )}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
          </div>
        ) : null}
      </section>
      </div>
    </article>
  );
}
