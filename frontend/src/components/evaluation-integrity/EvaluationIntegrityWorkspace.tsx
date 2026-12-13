"use client";

import { useCallback, useEffect, useState } from "react";
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
} from "@/components/shared";
import {
  ClipboardCheckIcon,
  PlusIcon,
  RefreshCwIcon,
} from "@/components/shared/icons";
import {
  ApiClientError,
  compareEvaluations,
  getSuggestedComparisons,
  listInterviews,
  listRoles,
  reviewFinding,
  seedNorthstarInterviews,
  transcribeInterview,
  uploadInterviewAudio,
} from "@/lib/api/client";
import type {
  EvaluationComparisonResponse,
  FindingReviewRequest,
  InterviewDetailResponse,
  RoleSummary,
  SuggestedComparisonItem,
} from "@/types/api";
import { AddInterviewModal } from "./AddInterviewModal";
import {
  CandidateInterviewCard,
  type CandidateResumeData,
} from "./CandidateInterviewCard";
import { ComparisonPanel } from "./ComparisonPanel";
import { UnifiedIntakeModal } from "./UnifiedIntakeModal";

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
  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(
    null
  );
  const [selectedPrimaryId, setSelectedPrimaryId] = useState<string | null>(
    null
  );
  const [selectedSecondaryId, setSelectedSecondaryId] = useState<string | null>(
    null
  );
  const [resumesByInterview, setResumesByInterview] = useState<
    Record<string, CandidateResumeData>
  >({});

  function handleUploadResume(
    interviewId: string,
    resume: CandidateResumeData,
    updatedInterview?: InterviewDetailResponse
  ) {
    setResumesByInterview((prev) => ({ ...prev, [interviewId]: resume }));
    if (updatedInterview) {
      replaceInterview(updatedInterview);
    }
  }
  const [roles, setRoles] = useState<RoleSummary[]>([]);
  const [suggestions, setSuggestions] = useState<SuggestedComparisonItem[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState<string>("");
  const [roundFilter, setRoundFilter] = useState<string>("");
  const [interviewerFilter, setInterviewerFilter] = useState<string>("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isIntakeOpen, setIsIntakeOpen] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);
  const [editingInterview, setEditingInterview] =
    useState<InterviewDetailResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [workspaceError, setWorkspaceError] =
    useState<WorkspaceErrorState | null>(null);

  const fetchWorkspace = useCallback(
    async (_includeArchived: boolean, signal?: AbortSignal) => {
      const [res, rolesRes, sugRes] = await Promise.all([
        listInterviews({ include_archived: false }, signal),
        listRoles(signal),
        getSuggestedComparisons(undefined, 8, signal).catch(() => ({
          suggestions: [],
          total: 0,
        })),
      ]);
      setInterviews(res.items);
      setComparisons(res.comparisons);
      setRoles(rolesRes.items);
      setSuggestions(sugRes.suggestions);
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    Promise.all([
      listInterviews({ include_archived: false }, controller.signal),
      listRoles(controller.signal),
      getSuggestedComparisons(undefined, 8, controller.signal).catch(() => ({
        suggestions: [],
        total: 0,
      })),
    ])
      .then(([res, rolesRes, sugRes]) => {
        if (!active) return;
        setInterviews(res.items);
        setComparisons(res.comparisons);
        setRoles(rolesRes.items);
        setSuggestions(sugRes.suggestions);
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
  }, []);

  // Real backend polling while any interview is actively transcribing or analyzing
  useEffect(() => {
    const hasInFlight = interviews.some(
      (iv) =>
        iv.processing_stage === "transcribing" ||
        iv.processing_stage === "analyzing"
    );
    if (!hasInFlight) return;
    const timer = setInterval(() => {
      void fetchWorkspace(false).catch(() => undefined);
    }, 3000);
    return () => clearInterval(timer);
  }, [interviews, fetchWorkspace]);

  async function refreshWorkspace() {
    setIsLoading(true);
    setWorkspaceError(null);
    try {
      await fetchWorkspace(false);
    } catch (err) {
      setWorkspaceError(
        toWorkspaceError(err, "Unable to refresh Stage 2 interviews.")
      );
    } finally {
      setIsLoading(false);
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

  async function handleUploadAudio(interviewId: string, file: File) {
    const updated = await uploadInterviewAudio(interviewId, file);
    replaceInterview(updated);
  }

  const availableRounds = Array.from(
    new Set(interviews.map((i) => i.interview_round).filter(Boolean))
  ) as string[];
  const availableInterviewers = Array.from(
    new Set(interviews.map((i) => i.interviewer_name).filter(Boolean))
  ) as string[];

  const scopedInterviews = interviews.filter((item) => {
    if (selectedRoleId && item.role_id !== selectedRoleId) return false;
    if (roundFilter && item.interview_round !== roundFilter) return false;
    if (interviewerFilter && item.interviewer_name !== interviewerFilter) return false;
    return true;
  });

  async function handleSeedNorthstar() {
    setIsSeeding(true);
    setWorkspaceError(null);
    try {
      await seedNorthstarInterviews(false);
      await fetchWorkspace(false);
    } catch (err) {
      setWorkspaceError(
        toWorkspaceError(err, "Unable to seed Northstar example interviews.")
      );
    } finally {
      setIsSeeding(false);
    }
  }

  const [defaultPrimary, defaultSecondary] = selectCandidatePair(scopedInterviews);
  const primaryInterview =
    scopedInterviews.find((item) => item.id === selectedPrimaryId) ?? defaultPrimary;
  const secondaryInterview =
    scopedInterviews.find(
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
      {/* Create Candidate Comparison Bar */}
      <section className="space-y-4 rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] px-5 py-4 shadow-[0_6px_20px_rgba(20,20,20,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7A7A7A]">
                Create Candidate Comparison
              </p>
              <h2 className="text-sm font-semibold text-[#141414]">
                Select Approved Role &amp; Candidate Pair
              </h2>
            </div>
            <select
              aria-label="Filter by Approved Role and Rubric"
              value={selectedRoleId}
              onChange={(e) => {
                setSelectedRoleId(e.target.value);
                setSelectedPrimaryId(null);
                setSelectedSecondaryId(null);
              }}
              className="rounded-xl border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#141414] focus:border-[#141414] focus:outline-none"
            >
              <option value="">All Published / Approved Roles</option>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title} ({r.seniority} · Rubric v{r.rubric_version})
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by Interview Round"
              value={roundFilter}
              onChange={(e) => setRoundFilter(e.target.value)}
              className="rounded-xl border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#141414] focus:border-[#141414] focus:outline-none"
            >
              <option value="">All Rounds</option>
              {availableRounds.map((rnd) => (
                <option key={rnd} value={rnd}>
                  {rnd}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by Interviewer"
              value={interviewerFilter}
              onChange={(e) => setInterviewerFilter(e.target.value)}
              className="rounded-xl border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#141414] focus:border-[#141414] focus:outline-none"
            >
              <option value="">All Interviewers</option>
              {availableInterviewers.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsIntakeOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#141414] px-4 py-2 text-xs font-semibold text-[#FFFFFF] transition-colors hover:bg-[#2A2A2A]"
            >
              <PlusIcon className="h-3.5 w-3.5" />
              <span>Import Interview Data</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingInterview(null);
                setIsModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E7E7E7] bg-[#FFFFFF] px-4 py-2 text-xs font-medium text-[#141414] transition-colors hover:border-[#141414]"
            >
              <PlusIcon className="h-3.5 w-3.5" />
              <span>Add Candidate</span>
            </button>
            <button
              type="button"
              disabled={isSeeding}
              onClick={() => void handleSeedNorthstar()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E7E7E7] bg-[#FFFFFF] px-3.5 py-2 text-xs font-medium text-[#141414] transition-colors hover:border-[#141414] disabled:opacity-50"
            >
              <span>{isSeeding ? "Seeding..." : "Load Northstar Examples"}</span>
            </button>
            <button
              type="button"
              disabled={isLoading}
              onClick={() => void refreshWorkspace()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E7E7E7] bg-[#FFFFFF] px-4 py-2 text-xs font-medium text-[#141414] transition-colors hover:border-[#141414] disabled:opacity-50"
            >
              <RefreshCwIcon className="h-3.5 w-3.5" />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Suggested Comparisons & Explicit Slot Selectors */}
        {scopedInterviews.length >= 2 || suggestions.length > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E7E7E7] pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-[#7A7A7A]">
                Candidate Slots:
              </span>
              <select
                aria-label="Select Candidate 1"
                value={primaryInterview?.id ?? ""}
                onChange={(e) => setSelectedPrimaryId(e.target.value || null)}
                className="rounded-lg border border-[#E7E7E7] bg-[#FFFFFF] px-2.5 py-1 text-xs font-medium text-[#141414]"
              >
                {scopedInterviews.map((iv) => (
                  <option key={iv.id} value={iv.id}>
                    Candidate 1: {iv.candidate.display_name} ({iv.interview_round ?? "Round 1"})
                  </option>
                ))}
              </select>
              <span className="text-xs text-[#7A7A7A]">vs.</span>
              <select
                aria-label="Select Candidate 2"
                value={secondaryInterview?.id ?? ""}
                onChange={(e) => setSelectedSecondaryId(e.target.value || null)}
                className="rounded-lg border border-[#E7E7E7] bg-[#FFFFFF] px-2.5 py-1 text-xs font-medium text-[#141414]"
              >
                {scopedInterviews
                  .filter((iv) => iv.id !== primaryInterview?.id)
                  .map((iv) => (
                    <option key={iv.id} value={iv.id}>
                      Candidate 2: {iv.candidate.display_name} ({iv.interview_round ?? "Round 1"})
                    </option>
                  ))}
              </select>
            </div>

            {suggestions.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-[#7A7A7A]">
                  Suggested Pairs:
                </span>
                {suggestions.slice(0, 3).map((sug) => (
                  <button
                    key={`${sug.primary_interview_id}-${sug.secondary_interview_id}`}
                    type="button"
                    onClick={() => {
                      setSelectedRoleId(sug.role_id);
                      setRoundFilter("");
                      setInterviewerFilter("");
                      setSelectedPrimaryId(sug.primary_interview_id);
                      setSelectedSecondaryId(sug.secondary_interview_id);
                    }}
                    title={sug.pairing_reason}
                    className="rounded-full border border-[#E7E7E7] bg-[#F6F6F6] px-3 py-1 text-[11px] font-medium text-[#141414] transition-colors hover:border-[#141414] hover:bg-[#141414] hover:text-[#FFFFFF]"
                  >
                    {sug.primary_candidate_name} vs. {sug.secondary_candidate_name}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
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
      ) : scopedInterviews.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheckIcon className="h-5 w-5" />}
          badgeLabel="Stage 2 Intake"
          badgeVariant="navy"
          title="No candidate interviews added yet"
          description="Add two candidate interviews for an approved job description and rubric version to upload resumes, transcribe recordings, map evidence to rubric criteria, and run comparison checks."
          details={[
            "Candidate names are extracted from uploaded resumes and confirmed before evaluation.",
            "Every candidate's resume and transcript excerpts are mapped against the exact same approved rubric.",
            "Clara compares evaluation language and evidence standards without ranking or selecting candidates.",
          ]}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            {primaryInterview ? (
              <CandidateInterviewCard
                key={primaryInterview.id}
                interview={primaryInterview}
                accentTheme="black"
                highlightedExcerpts={getHighlightedExcerptsForInterview(
                  primaryInterview.id
                )}
                resumeData={resumesByInterview[primaryInterview.id] ?? null}
                onUploadAudio={handleUploadAudio}
                onUploadResume={handleUploadResume}
                onTranscribe={handleTranscribe}
              />
            ) : null}

            {secondaryInterview ? (
              <CandidateInterviewCard
                key={secondaryInterview.id}
                interview={secondaryInterview}
                accentTheme="black"
                highlightedExcerpts={getHighlightedExcerptsForInterview(
                  secondaryInterview.id
                )}
                resumeData={resumesByInterview[secondaryInterview.id] ?? null}
                onUploadAudio={handleUploadAudio}
                onUploadResume={handleUploadResume}
                onTranscribe={handleTranscribe}
              />
            ) : null}
          </div>

          {primaryInterview && secondaryInterview ? (
            <ComparisonPanel
              primaryInterview={primaryInterview}
              secondaryInterview={secondaryInterview}
              comparison={activeComparison}
              primaryResume={resumesByInterview[primaryInterview.id] ?? null}
              secondaryResume={resumesByInterview[secondaryInterview.id] ?? null}
              selectedFindingId={selectedFindingId}
              onSelectFinding={setSelectedFindingId}
              onCompare={handleCompareEvaluations}
              onReviewFinding={handleReviewFinding}
            />
          ) : (
            <div className="rounded-xl border border-[#E7E7E7] bg-[#FFFFFF] p-4 text-xs text-[#7A7A7A]">
              At least two candidate interviews for the same role and rubric version are required to run a cross-candidate comparison. Use{" "}
              <span className="font-semibold text-[#141414]">
                Add Candidate / Interview
              </span>{" "}
              above to add a second candidate.
            </div>
          )}
        </>
      )}

      {isIntakeOpen ? (
        <UnifiedIntakeModal
          isOpen={isIntakeOpen}
          roles={roles}
          defaultRoleId={selectedRoleId || roles[0]?.id}
          onClose={() => setIsIntakeOpen(false)}
          onCompleted={async (interviewId) => {
            if (interviewId) {
              if (!selectedPrimaryId) {
                setSelectedPrimaryId(interviewId);
              } else if (selectedPrimaryId !== interviewId) {
                setSelectedSecondaryId(interviewId);
              }
            }
            await fetchWorkspace(false);
          }}
        />
      ) : null}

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
            if (!selectedPrimaryId) {
              setSelectedPrimaryId(saved.id);
            } else {
              setSelectedSecondaryId(saved.id);
            }
            await fetchWorkspace(false);
          }}
        />
      ) : null}
    </div>
  );
}
