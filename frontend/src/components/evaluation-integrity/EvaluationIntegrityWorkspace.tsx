"use client";

import { useCallback, useEffect, useState } from "react";
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  StatusBadge,
} from "@/components/shared";
import {
  ClipboardCheckIcon,
  PlusIcon,
  RefreshCwIcon,
} from "@/components/shared/icons";
import {
  ApiClientError,
  analyzeInterview,
  archiveInterview,
  compareEvaluations,
  deleteInterview,
  listInterviews,
  loadHeroDemo,
  reviewFinding,
  transcribeInterview,
  transcribeInterviewAudio,
  updateInterviewTranscript,
  uploadInterviewAudio,
} from "@/lib/api/client";
import type {
  EvaluationComparisonResponse,
  FindingReviewRequest,
  InterviewDetailResponse,
  TranscriptUpdateRequest,
} from "@/types/api";
import { AddInterviewModal } from "./AddInterviewModal";
import { CandidateInterviewCard } from "./CandidateInterviewCard";
import { ComparisonPanel } from "./ComparisonPanel";
import { EvaluationOverviewCards } from "./EvaluationOverviewCards";
import { InterviewManagementTable } from "./InterviewManagementTable";

interface WorkspaceErrorState {
  code?: string;
  message: string;
  detail?: string | null;
}

function toWorkspaceError(
  err: unknown,
  fallbackMessage: string
): WorkspaceErrorState {
  if (err instanceof ApiClientError) {
    return {
      code: err.code,
      message: err.message,
      detail: typeof err.details === "string" ? err.details : null,
    };
  }
  return {
    code: "UNKNOWN_ERROR",
    message: err instanceof Error ? err.message : fallbackMessage,
  };
}

function selectCandidatePair(
  interviews: ReadonlyArray<InterviewDetailResponse>
): [InterviewDetailResponse | null, InterviewDetailResponse | null] {
  if (interviews.length === 0) {
    return [null, null];
  }
  if (interviews.length === 1) {
    return [interviews[0], null];
  }

  const daniel = interviews.find(
    (item) =>
      item.candidate.candidate_code === "CAND-DANIEL-01" ||
      item.candidate.display_name.toLowerCase() === "daniel"
  );
  const maya = interviews.find(
    (item) =>
      item.candidate.candidate_code === "CAND-MAYA-02" ||
      item.candidate.display_name.toLowerCase() === "maya"
  );

  if (daniel && maya && daniel.role_id === maya.role_id) {
    return [daniel, maya];
  }

  for (let i = 0; i < interviews.length; i += 1) {
    const first = interviews[i];
    const match = interviews.find(
      (second, idx) => idx !== i && second.role_id === first.role_id
    );
    if (match) {
      return [first, match];
    }
  }

  return [interviews[0], interviews[1]];
}

export function EvaluationIntegrityWorkspace() {
  const [interviews, setInterviews] = useState<InterviewDetailResponse[]>([]);
  const [comparisons, setComparisons] = useState<
    EvaluationComparisonResponse[]
  >([]);
  const [heroDemoRevision, setHeroDemoRevision] = useState(0);
  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(
    null
  );
  const [selectedPrimaryId, setSelectedPrimaryId] = useState<string | null>(
    null
  );
  const [selectedSecondaryId, setSelectedSecondaryId] = useState<string | null>(
    null
  );
  const [showArchived, setShowArchived] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingInterview, setEditingInterview] =
    useState<InterviewDetailResponse | null>(null);
  const [busyInterviewId, setBusyInterviewId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingHeroDemo, setIsLoadingHeroDemo] = useState(false);
  const [workspaceError, setWorkspaceError] =
    useState<WorkspaceErrorState | null>(null);

  const fetchWorkspace = useCallback(
    async (includeArchived: boolean, signal?: AbortSignal) => {
      const res = await listInterviews(
        { include_archived: includeArchived },
        signal
      );
      setInterviews(res.items);
      setComparisons(res.comparisons);
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    listInterviews({ include_archived: showArchived }, controller.signal)
      .then((res) => {
        if (!active) return;
        setInterviews(res.items);
        setComparisons(res.comparisons);
        setWorkspaceError(null);
      })
      .catch((err) => {
        if (!active || controller.signal.aborted) {
          return;
        }
        setWorkspaceError(
          toWorkspaceError(err, "Unable to load Stage 2 interviews.")
        );
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [showArchived]);

  // Real backend polling while any interview is actively transcribing or analyzing
  useEffect(() => {
    const hasInFlight = interviews.some(
      (iv) =>
        iv.processing_stage === "transcribing" ||
        iv.processing_stage === "analyzing"
    );
    if (!hasInFlight) return;
    const timer = setInterval(() => {
      void fetchWorkspace(showArchived).catch(() => undefined);
    }, 3000);
    return () => clearInterval(timer);
  }, [interviews, fetchWorkspace, showArchived]);

  async function refreshWorkspace() {
    setIsLoading(true);
    setWorkspaceError(null);
    try {
      await fetchWorkspace(showArchived);
    } catch (err) {
      setWorkspaceError(
        toWorkspaceError(err, "Unable to refresh Stage 2 interviews.")
      );
    } finally {
      setIsLoading(false);
    }
  }

  async function handleLoadHeroDemo() {
    setWorkspaceError(null);
    setIsLoadingHeroDemo(true);
    try {
      const res = await loadHeroDemo({});
      setInterviews(res.interviews);
      setComparisons(res.comparisons);
      setHeroDemoRevision((prev) => prev + 1);
      setSelectedFindingId(res.comparisons[0]?.findings[0]?.id ?? null);
    } catch (err) {
      setWorkspaceError(
        toWorkspaceError(
          err,
          "Unable to load the Daniel vs. Maya hero scenario."
        )
      );
    } finally {
      setIsLoadingHeroDemo(false);
    }
  }

  function replaceInterview(updated: InterviewDetailResponse) {
    setInterviews((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
  }

  async function handleTranscribe(
    interviewId: string
  ): Promise<InterviewDetailResponse> {
    const updated = await transcribeInterview(interviewId, {
      use_reference_fallback: true,
    });
    replaceInterview(updated);
    return updated;
  }

  async function handleSaveTranscript(
    interviewId: string,
    payload: TranscriptUpdateRequest
  ): Promise<InterviewDetailResponse> {
    const updated = await updateInterviewTranscript(interviewId, payload);
    replaceInterview(updated);
    return updated;
  }

  async function handleAnalyze(
    interviewId: string
  ): Promise<InterviewDetailResponse> {
    setBusyInterviewId(interviewId);
    try {
      const updated = await analyzeInterview(interviewId);
      replaceInterview(updated);
      return updated;
    } finally {
      setBusyInterviewId(null);
    }
  }

  async function handleUploadAudio(interviewId: string, file: File) {
    setBusyInterviewId(interviewId);
    try {
      const updated = await uploadInterviewAudio(interviewId, file);
      replaceInterview(updated);
    } finally {
      setBusyInterviewId(null);
    }
  }

  async function handleTranscribeAudio(interviewId: string) {
    setWorkspaceError(null);
    setBusyInterviewId(interviewId);
    try {
      const updated = await transcribeInterviewAudio(interviewId);
      replaceInterview(updated);
    } catch (err) {
      setWorkspaceError(
        toWorkspaceError(
          err,
          "Automatic Groq speech-to-text transcription failed."
        )
      );
    } finally {
      setBusyInterviewId(null);
    }
  }

  async function handleArchiveInterview(
    interviewId: string,
    archived: boolean
  ) {
    setWorkspaceError(null);
    setBusyInterviewId(interviewId);
    try {
      await archiveInterview(interviewId, { archived });
      await fetchWorkspace(showArchived);
    } catch (err) {
      setWorkspaceError(
        toWorkspaceError(err, "Unable to update interview archive status.")
      );
    } finally {
      setBusyInterviewId(null);
    }
  }

  async function handleDeleteInterview(interviewId: string) {
    setWorkspaceError(null);
    setBusyInterviewId(interviewId);
    try {
      await deleteInterview(interviewId);
      if (selectedPrimaryId === interviewId) setSelectedPrimaryId(null);
      if (selectedSecondaryId === interviewId) setSelectedSecondaryId(null);
      await fetchWorkspace(showArchived);
    } catch (err) {
      setWorkspaceError(
        toWorkspaceError(err, "Unable to delete interview record.")
      );
    } finally {
      setBusyInterviewId(null);
    }
  }

  function handleSelectFromLibrary(iv: InterviewDetailResponse) {
    if (!selectedPrimaryId || selectedPrimaryId === iv.id) {
      setSelectedPrimaryId(iv.id);
      return;
    }
    setSelectedSecondaryId(iv.id);
  }

  const [defaultPrimary, defaultSecondary] = selectCandidatePair(interviews);
  const primaryInterview =
    interviews.find((item) => item.id === selectedPrimaryId) ?? defaultPrimary;
  const secondaryInterview =
    interviews.find(
      (item) =>
        item.id === selectedSecondaryId && item.id !== primaryInterview?.id
    ) ??
    (defaultSecondary && defaultSecondary.id !== primaryInterview?.id
      ? defaultSecondary
      : null);

  const activeComparison =
    (primaryInterview &&
      secondaryInterview &&
      comparisons.find(
        (cmp) =>
          (cmp.primary_interview_id === primaryInterview.id &&
            cmp.secondary_interview_id === secondaryInterview.id) ||
          (cmp.primary_interview_id === secondaryInterview.id &&
            cmp.secondary_interview_id === primaryInterview.id)
      )) ??
    comparisons[0] ??
    null;

  async function handleCompareEvaluations() {
    if (!primaryInterview || !secondaryInterview) {
      return;
    }
    const created = await compareEvaluations({
      role_id: primaryInterview.role_id,
      primary_interview_id: primaryInterview.id,
      secondary_interview_id: secondaryInterview.id,
      primary_evaluation_id: primaryInterview.evaluations[0]?.id ?? null,
      secondary_evaluation_id: secondaryInterview.evaluations[0]?.id ?? null,
    });
    setComparisons((prev) => [
      created,
      ...prev.filter((item) => item.id !== created.id),
    ]);
    setSelectedFindingId(created.findings[0]?.id ?? null);
  }

  async function handleReviewFinding(
    findingId: string,
    payload: FindingReviewRequest
  ) {
    const updatedFinding = await reviewFinding(findingId, payload);
    setComparisons((prev) =>
      prev.map((cmp) => ({
        ...cmp,
        findings: cmp.findings.map((finding) =>
          finding.id === updatedFinding.id ? updatedFinding : finding
        ),
      }))
    );
    const refreshed = await listInterviews();
    setInterviews(refreshed.items);
    setComparisons(refreshed.comparisons);
  }

  const selectedFinding =
    activeComparison?.findings.find((f) => f.id === selectedFindingId) ?? null;

  function getHighlightedExcerptsForInterview(interviewId: string): string[] {
    if (!selectedFinding?.paired_evidence) {
      return [];
    }
    return selectedFinding.paired_evidence
      .filter(
        (ref) =>
          ref.interview_id === interviewId &&
          ref.source_type === "evaluator_comment"
      )
      .map((ref) => ref.excerpt);
  }

  return (
    <div className="space-y-6">
      {/* Workspace Controls & Synthetic Demo Banner */}
      <section
        aria-label="Evaluation Integrity Controls"
        className="rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08)]"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-[#7A7A7A]">
                Northstar Technologies · Candidate Pair Workspace
              </h2>
              <StatusBadge variant="neutral" label="Synthetic Demo Data" />
              {primaryInterview ? (
                <StatusBadge
                  variant="black"
                  label={`${primaryInterview.role_title} (Rubric v${primaryInterview.rubric_version})`}
                />
              ) : null}
            </div>
            <p className="text-xs text-[#7A7A7A]">
              Synthetic demo candidates, interviews, and evaluator notes only.
              Protected demographic attributes are excluded from candidate
              evaluation.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setEditingInterview(null);
                setIsModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#EF6131] px-4 py-2 text-xs font-semibold text-[#FFFFFF] shadow-[0_8px_18px_-8px_rgba(239,97,49,0.65)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#141414]"
            >
              <PlusIcon className="h-3.5 w-3.5" />
              <span>Add New Interview</span>
            </button>
            <button
              type="button"
              disabled={isLoading || isLoadingHeroDemo}
              onClick={() => void refreshWorkspace()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E7E7E7] bg-[#FFFFFF] px-4 py-2 text-xs font-medium text-[#141414] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#141414] disabled:opacity-50"
            >
              <RefreshCwIcon className="h-3.5 w-3.5" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              disabled={isLoadingHeroDemo}
              onClick={() => void handleLoadHeroDemo()}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#141414] px-4 py-2 text-xs font-medium text-white shadow-[0_8px_20px_-6px_rgba(20,20,20,0.3)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#EF6131] disabled:opacity-50"
            >
              <span>
                {isLoadingHeroDemo
                  ? "Loading Hero Scenario..."
                  : "Load Hero Scenario (Daniel vs. Maya)"}
              </span>
            </button>
          </div>
        </div>
      </section>

      {workspaceError ? (
        <ErrorBanner
          title="Unable to Load Evaluation Integrity Workspace"
          code={workspaceError.code}
          message={workspaceError.message}
          detail={workspaceError.detail}
          onRetry={() => void refreshWorkspace()}
        />
      ) : null}

      {isLoading ? (
        <LoadingState
          label="Loading candidate interviews and evaluations"
          description="Retrieving persisted interview transcripts, rubric scores, and comparison findings."
        />
      ) : interviews.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheckIcon className="h-5 w-5" />}
          badgeLabel="Stage 2 Ready"
          badgeVariant="navy"
          title="No candidate interviews loaded yet"
          description="Load the Northstar Technologies synthetic hero scenario (Daniel and Maya) to inspect identical scripted technical answers, audio-unavailable fallback, competency evidence extraction, and contrasting evaluator feedback."
          details={[
            "Daniel (CAND-DANIEL-01) and Maya (CAND-MAYA-02) share equivalent qualifications and identical scripted answers across 5 rubric competencies.",
            "Transcript-first analysis works reliably whether synthetic demo audio files are present or unavailable.",
            "Cross-candidate comparison surfaces potential evaluation inconsistencies with paired verbatim excerpts for human review.",
          ]}
        />
      ) : (
        <>
          <EvaluationOverviewCards
            interviews={interviews}
            comparisons={comparisons}
          />

          <InterviewManagementTable
            interviews={interviews}
            selectedInterviewIds={[
              ...(primaryInterview ? [primaryInterview.id] : []),
              ...(secondaryInterview ? [secondaryInterview.id] : []),
            ]}
            showArchived={showArchived}
            busyInterviewId={busyInterviewId}
            onToggleArchived={setShowArchived}
            onAddInterview={() => {
              setEditingInterview(null);
              setIsModalOpen(true);
            }}
            onEditInterview={(iv) => {
              setEditingInterview(iv);
              setIsModalOpen(true);
            }}
            onSelectInterview={handleSelectFromLibrary}
            onUploadAudio={handleUploadAudio}
            onTranscribeAudio={handleTranscribeAudio}
            onAnalyzeInterview={async (id) => {
              await handleAnalyze(id);
            }}
            onArchiveInterview={handleArchiveInterview}
            onDeleteInterview={handleDeleteInterview}
          />

          {interviews.length > 1 ? (
            <section
              aria-label="Interview Pair Selector"
              className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[#E7E7E7] bg-[#F6F6F6] px-4 py-3 text-xs"
            >
              <span className="font-semibold text-[#141414]">
                Active Inspection &amp; Comparison Pair
              </span>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2">
                  <span className="font-medium text-[#7A7A7A]">Primary:</span>
                  <select
                    value={primaryInterview?.id ?? ""}
                    onChange={(e) => setSelectedPrimaryId(e.target.value)}
                    className="rounded-full border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-1 text-xs font-semibold text-[#141414] focus:border-[#141414] focus:outline-none"
                  >
                    {interviews.map((iv) => (
                      <option key={iv.id} value={iv.id}>
                        {iv.candidate.display_name} ({iv.role_title})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-2">
                  <span className="font-medium text-[#7A7A7A]">Secondary:</span>
                  <select
                    value={secondaryInterview?.id ?? ""}
                    onChange={(e) => setSelectedSecondaryId(e.target.value)}
                    className="rounded-full border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-1 text-xs font-semibold text-[#141414] focus:border-[#141414] focus:outline-none"
                  >
                    <option value="">None (Single View)</option>
                    {interviews
                      .filter((iv) => iv.id !== primaryInterview?.id)
                      .map((iv) => (
                        <option key={iv.id} value={iv.id}>
                          {iv.candidate.display_name} ({iv.role_title})
                        </option>
                      ))}
                  </select>
                </label>
              </div>
            </section>
          ) : null}

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            {primaryInterview ? (
              <CandidateInterviewCard
                key={`${primaryInterview.id}:${heroDemoRevision}`}
                interview={primaryInterview}
                accentTheme="black"
                highlightedExcerpts={getHighlightedExcerptsForInterview(
                  primaryInterview.id
                )}
                onTranscribe={handleTranscribe}
                onSaveTranscript={handleSaveTranscript}
                onAnalyze={handleAnalyze}
              />
            ) : null}

            {secondaryInterview ? (
              <CandidateInterviewCard
                key={`${secondaryInterview.id}:${heroDemoRevision}`}
                interview={secondaryInterview}
                accentTheme="orange"
                highlightedExcerpts={getHighlightedExcerptsForInterview(
                  secondaryInterview.id
                )}
                onTranscribe={handleTranscribe}
                onSaveTranscript={handleSaveTranscript}
                onAnalyze={handleAnalyze}
              />
            ) : null}
          </div>

          {primaryInterview && secondaryInterview ? (
            <ComparisonPanel
              primaryInterview={primaryInterview}
              secondaryInterview={secondaryInterview}
              comparison={activeComparison}
              selectedFindingId={selectedFindingId}
              onSelectFinding={setSelectedFindingId}
              onCompare={handleCompareEvaluations}
              onReviewFinding={handleReviewFinding}
            />
          ) : (
            <div className="rounded-md border border-[#E7E7E7] bg-[#FFFFFF] p-4 text-xs text-[#7A7A7A]">
              At least two candidate interviews for the same role are required
              to run cross-candidate evaluation comparison. Click{" "}
              <span className="font-medium text-[#141414]">
                Load Hero Scenario (Daniel vs. Maya)
              </span>{" "}
              above or add another interview for the same role.
            </div>
          )}
        </>
      )}

      {isModalOpen ? (
        <AddInterviewModal
          key={editingInterview?.id ?? "new"}
          isOpen={isModalOpen}
          editingInterview={editingInterview}
          onClose={() => {
            setIsModalOpen(false);
            setEditingInterview(null);
          }}
          onSaved={async (saved) => {
            setSelectedPrimaryId(saved.id);
            await fetchWorkspace(showArchived);
          }}
        />
      ) : null}
    </div>
  );
}
