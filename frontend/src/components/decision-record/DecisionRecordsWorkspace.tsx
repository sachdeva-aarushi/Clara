"use client";

import { useEffect, useState } from "react";
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  StatusBadge,
} from "@/components/shared";
import { FileTextIcon, RefreshCwIcon } from "@/components/shared/icons";
import {
  ApiClientError,
  createDecisionRecord,
  getDecisionRecord,
  listDecisionRecords,
  listInterviews,
  reviewFinding,
  saveDecisionReviewDraft,
  signOffDecisionRecord,
} from "@/lib/api/client";
import type {
  DecisionRecordDetailResponse,
  DecisionRecordDraftUpdateRequest,
  DecisionRecordSignOffRequest,
  DecisionRecordSummary,
  FindingReviewRequest,
  InterviewDetailResponse,
} from "@/types/api";
import { DecisionRecordView } from "./DecisionRecordView";

interface ErrorState {
  code?: string;
  message: string;
  detail?: string | null;
}

function formatApiError(err: unknown, fallback: string): ErrorState {
  if (err instanceof ApiClientError) {
    let detail: string | null = null;
    if (typeof err.details === "string") {
      detail = err.details;
    } else if (
      err.details &&
      !Array.isArray(err.details) &&
      Array.isArray(err.details.blocking_reasons)
    ) {
      detail = err.details.blocking_reasons.map(String).join(" ");
    }
    return {
      code: err.code,
      message: err.message,
      detail,
    };
  }
  return {
    code: "UNKNOWN_ERROR",
    message: err instanceof Error ? err.message : fallback,
  };
}

export function DecisionRecordsWorkspace() {
  const [records, setRecords] = useState<DecisionRecordSummary[]>([]);
  const [interviews, setInterviews] = useState<InterviewDetailResponse[]>([]);
  const [selectedInterviewId, setSelectedInterviewId] = useState<string>("");
  const [generatedBy, setGeneratedBy] = useState<string>("HR Lead");
  const [activeRecord, setActiveRecord] =
    useState<DecisionRecordDetailResponse | null>(null);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isLoadingDetail, setIsLoadingDetail] = useState<boolean>(false);
  const [isCompiling, setIsCompiling] = useState<boolean>(false);
  const [isSigningOff, setIsSigningOff] = useState<boolean>(false);

  const [loadError, setLoadError] = useState<ErrorState | null>(null);
  const [compileError, setCompileError] = useState<ErrorState | null>(null);
  const [signOffError, setSignOffError] = useState<ErrorState | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    Promise.all([
      listDecisionRecords(undefined, controller.signal),
      listInterviews(undefined, controller.signal),
    ])
      .then(async ([recordsRes, interviewsRes]) => {
        if (!active) {
          return;
        }
        setRecords(recordsRes.items);
        setInterviews(interviewsRes.items);
        if (interviewsRes.items.length > 0) {
          setSelectedInterviewId(interviewsRes.items[0].id);
        }
        setLoadError(null);

        if (recordsRes.items.length > 0) {
          const firstDetail = await getDecisionRecord(
            recordsRes.items[0].id,
            controller.signal
          );
          if (active) {
            setActiveRecord(firstDetail);
          }
        }
      })
      .catch((err) => {
        if (!active || controller.signal.aborted) {
          return;
        }
        setLoadError(
          formatApiError(err, "Unable to load decision records workspace.")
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

  async function refreshWorkspace(targetRecordId?: string) {
    setLoadError(null);
    setIsLoading(true);
    try {
      const [recordsRes, interviewsRes] = await Promise.all([
        listDecisionRecords(),
        listInterviews(),
      ]);
      setRecords(recordsRes.items);
      setInterviews(interviewsRes.items);
      if (!selectedInterviewId && interviewsRes.items.length > 0) {
        setSelectedInterviewId(interviewsRes.items[0].id);
      }

      const idToLoad = targetRecordId ?? activeRecord?.id ?? recordsRes.items[0]?.id;
      if (idToLoad) {
        const detail = await getDecisionRecord(idToLoad);
        setActiveRecord(detail);
      } else {
        setActiveRecord(null);
      }
    } catch (err) {
      setLoadError(
        formatApiError(err, "Unable to refresh decision records.")
      );
    } finally {
      setIsLoading(false);
    }
  }

  async function handleSelectRecord(recordId: string) {
    setSignOffError(null);
    setCompileError(null);
    setIsLoadingDetail(true);
    try {
      const detail = await getDecisionRecord(recordId);
      setActiveRecord(detail);
    } catch (err) {
      setCompileError(formatApiError(err, "Unable to load decision record."));
    } finally {
      setIsLoadingDetail(false);
    }
  }

  async function handleCompile() {
    if (!selectedInterviewId) {
      setCompileError({
        code: "VALIDATION_ERROR",
        message: "Select a candidate interview before compiling a decision record.",
      });
      return;
    }

    setCompileError(null);
    setSignOffError(null);
    setIsCompiling(true);
    try {
      const created = await createDecisionRecord({
        interview_id: selectedInterviewId,
        generated_by: generatedBy.trim() || "HR Lead",
      });
      setActiveRecord(created);
      const listRes = await listDecisionRecords();
      setRecords(listRes.items);
    } catch (err) {
      setCompileError(
        formatApiError(err, "Unable to compile decision record.")
      );
    } finally {
      setIsCompiling(false);
    }
  }

  async function handleReviewFinding(
    findingId: string,
    payload: FindingReviewRequest
  ) {
    if (!activeRecord) {
      return;
    }
    setSignOffError(null);
    await reviewFinding(findingId, payload);
    const refreshed = await getDecisionRecord(activeRecord.id);
    setActiveRecord(refreshed);
    const listRes = await listDecisionRecords();
    setRecords(listRes.items);
  }

  async function handleSaveDraft(payload: DecisionRecordDraftUpdateRequest) {
    if (!activeRecord) {
      return;
    }
    setSignOffError(null);
    setIsSigningOff(true);
    try {
      const updated = await saveDecisionReviewDraft(activeRecord.id, payload);
      setActiveRecord(updated);
      const listRes = await listDecisionRecords();
      setRecords(listRes.items);
    } catch (err) {
      setSignOffError(
        formatApiError(err, "Unable to save decision review draft.")
      );
    } finally {
      setIsSigningOff(false);
    }
  }

  async function handleSignOff(payload: DecisionRecordSignOffRequest) {
    if (!activeRecord) {
      return;
    }
    setSignOffError(null);
    setIsSigningOff(true);
    try {
      const updated = await signOffDecisionRecord(activeRecord.id, payload);
      setActiveRecord(updated);
      const listRes = await listDecisionRecords();
      setRecords(listRes.items);
    } catch (err) {
      setSignOffError(
        formatApiError(err, "Unable to complete sign-off action.")
      );
    } finally {
      setIsSigningOff(false);
    }
  }

  return (
    <div className="space-y-6">
      <section
        aria-label="Compile and Select Decision Records"
        className="no-print rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-4 shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08)] transition-all duration-200 space-y-4 print:hidden"
      >
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => void refreshWorkspace()}
            disabled={isLoading || isCompiling}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#E7E7E7] bg-[#F6F6F6] px-3 py-1.5 text-xs font-medium text-[#141414] hover:border-[#141414] disabled:opacity-50"
          >
            <RefreshCwIcon className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-4 md:items-end">
          <div className="md:col-span-2">
            <label
              htmlFor="compile-interview-select"
              className="block text-xs font-semibold uppercase tracking-wide text-[#7A7A7A]"
            >
              Candidate Interview
            </label>
            <select
              id="compile-interview-select"
              value={selectedInterviewId}
              onChange={(e) => setSelectedInterviewId(e.target.value)}
              disabled={interviews.length === 0 || isCompiling}
              className="mt-1 w-full rounded-md border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141414]"
            >
              {interviews.length === 0 ? (
                <option value="">No candidate interviews found</option>
              ) : (
                interviews.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.candidate.display_name} ({item.candidate.candidate_code}) —{" "}
                    {item.role_title} [{item.status}]
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label
              htmlFor="compile-generated-by"
              className="block text-xs font-semibold uppercase tracking-wide text-[#7A7A7A]"
            >
              Compiler / Reviewer
            </label>
            <input
              id="compile-generated-by"
              type="text"
              value={generatedBy}
              onChange={(e) => setGeneratedBy(e.target.value)}
              disabled={isCompiling}
              className="mt-1 w-full rounded-md border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-2 text-sm text-[#141414]"
            />
          </div>

          <div>
            <button
              type="button"
              onClick={() => void handleCompile()}
              disabled={interviews.length === 0 || isCompiling}
              className="w-full rounded-md border border-[#141414] bg-[#141414] px-4 py-2 text-sm font-medium text-white hover:bg-[#141414] disabled:opacity-50"
            >
              {isCompiling ? "Compiling..." : "Compile Decision Record"}
            </button>
          </div>
        </div>

        {records.length > 0 ? (
          <div className="border-t border-[#E7E7E7] pt-3 space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#7A7A7A]">
              Persisted Decision Records ({records.length})
            </p>
            <div className="flex flex-wrap gap-2">
              {records.map((rec) => {
                const isSelected = activeRecord?.id === rec.id;
                return (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => void handleSelectRecord(rec.id)}
                    className={`flex flex-wrap items-center gap-2 rounded-md border px-3 py-2 text-left text-xs transition-colors ${
                      isSelected
                        ? "border-[#141414] bg-[#141414] text-white"
                        : "border-[#E7E7E7] bg-[#F6F6F6] text-[#141414] hover:border-[#141414]"
                    }`}
                  >
                    <span className="font-medium">
                      {rec.candidate_name} · {rec.role_title}
                    </span>
                    <StatusBadge
                      variant={
                        rec.status === "approved"
                          ? "ok"
                          : rec.status === "changes_requested"
                          ? "critical"
                          : "warning"
                      }
                      label={`v${rec.record_version} ${rec.status.replace(/_/g, " ")}`}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </section>

      {loadError ? (
        <ErrorBanner
          title="Unable to load decision records"
          code={loadError.code}
          message={loadError.message}
          detail={loadError.detail}
          onRetry={() => void refreshWorkspace()}
        />
      ) : null}

      {compileError ? (
        <ErrorBanner
          title={
            compileError.code === "CONFIGURATION_ERROR"
              ? "Groq AI Provider Not Configured"
              : "Decision Record Compilation Failed"
          }
          code={compileError.code}
          message={compileError.message}
          detail={compileError.detail}
        />
      ) : null}

      {isLoading || isCompiling || isLoadingDetail ? (
        <LoadingState
          label={
            isCompiling
              ? "Compiling evidence-grounded decision record with Groq"
              : "Loading decision record"
          }
          description="Gathering approved role criteria, verified transcript evidence, human scores, findings, and audit trail."
        />
      ) : activeRecord ? (
        <DecisionRecordView
          record={activeRecord}
          isSigningOff={isSigningOff}
          signOffError={signOffError}
          onReviewFinding={handleReviewFinding}
          onSaveDraft={handleSaveDraft}
          onSignOff={handleSignOff}
        />
      ) : (
        <EmptyState
          icon={<FileTextIcon className="h-5 w-5" />}
          badgeLabel="Stage 3 — Decision Transparency"
          badgeVariant="navy"
          title="No decision records compiled yet"
          description={
            interviews.length === 0
              ? "Load or analyze candidate interviews in Evaluation Integrity (Stage 2) first, then compile an auditable decision record here."
              : "Select a candidate interview above and click Compile Decision Record to assemble evidence, detect missing items or open findings, and draft an evidence-grounded rationale."
          }
          actions={[
            {
              label: "Open Evaluation Integrity",
              href: "/evaluation-integrity",
              variant: "secondary",
            },
            {
              label: "Open Workforce Equity",
              href: "/workforce-equity",
              variant: "primary",
            },
          ]}
        />
      )}
    </div>
  );
}
