"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { EmptyState, ErrorBanner, LoadingState } from "@/components/shared";
import { PlusIcon, XIcon } from "@/components/shared/icons";
import {
  ApiClientError,
  auditRole,
  getRole,
  getRoleExportUrl,
  getRoleWorkspace,
  regenerateRoleAudit,
} from "@/lib/api/client";
import type {
  RoleAuditRequest,
  RoleDetailResponse,
  RoleWorkspaceResponse,
} from "@/types/api";
import { RoleIntakeForm } from "./RoleIntakeForm";

interface ErrorState {
  code?: string;
  message: string;
  detail?: string | null;
}

type ProcessingStage =
  | "idle"
  | "analyzing"
  | "identifying"
  | "modifying"
  | "ready";

const STAGES: Array<{ key: ProcessingStage; label: string }> = [
  { key: "analyzing", label: "Analyzing JD" },
  { key: "identifying", label: "Identifying issues" },
  { key: "modifying", label: "Modifying" },
  { key: "ready", label: "Updated description ready" },
];

function toErrorState(err: unknown, fallback: string): ErrorState {
  if (err instanceof ApiClientError) {
    return {
      code: err.code,
      message: err.message,
      detail: typeof err.details === "string" ? err.details : null,
    };
  }
  return {
    code: "UNKNOWN_ERROR",
    message: err instanceof Error ? err.message : fallback,
  };
}

export function RoleIntegrityWorkspace() {
  const [workspace, setWorkspace] = useState<RoleWorkspaceResponse | null>(null);
  const [selectedRole, setSelectedRole] = useState<RoleDetailResponse | null>(
    null
  );
  const [showNewAuditForm, setShowNewAuditForm] = useState<boolean>(false);
  const [showPreviewModal, setShowPreviewModal] = useState<boolean>(false);
  const [modifyPrompt, setModifyPrompt] = useState<string>("");

  const [isLoadingWorkspace, setIsLoadingWorkspace] = useState<boolean>(true);
  const [isLoadingDetail, setIsLoadingDetail] = useState<boolean>(false);
  const [stage, setStage] = useState<ProcessingStage>("idle");
  const [errorState, setErrorState] = useState<ErrorState | null>(null);

  const loadRoleDetail = useCallback(async (roleId: string) => {
    setIsLoadingDetail(true);
    try {
      const detail = await getRole(roleId);
      setSelectedRole(detail);
      setStage("ready");
    } catch (err) {
      setErrorState(toErrorState(err, "Unable to load selected role."));
    } finally {
      setIsLoadingDetail(false);
    }
  }, []);

  const refreshWorkspace = useCallback(
    async (preferredRoleId?: string) => {
      setIsLoadingWorkspace(true);
      setErrorState(null);
      try {
        const ws = await getRoleWorkspace();
        setWorkspace(ws);
        const targetId =
          preferredRoleId ??
          ws.roles[0]?.role_id ??
          ws.priority_queue[0]?.role_id ??
          null;
        if (targetId) {
          await loadRoleDetail(targetId);
        } else {
          setSelectedRole(null);
          setStage("idle");
        }
      } catch (err) {
        setErrorState(
          toErrorState(err, "Unable to load Role Integrity workspace.")
        );
      } finally {
        setIsLoadingWorkspace(false);
      }
    },
    [loadRoleDetail]
  );

  useEffect(() => {
    let active = true;
    getRoleWorkspace()
      .then(async (ws) => {
        if (!active) return;
        setWorkspace(ws);
        const targetId =
          ws.roles[0]?.role_id ?? ws.priority_queue[0]?.role_id ?? null;
        if (targetId) {
          const detail = await getRole(targetId);
          if (!active) return;
          setSelectedRole(detail);
          setStage("ready");
        } else {
          setSelectedRole(null);
          setStage("idle");
        }
        setErrorState(null);
      })
      .catch((err) => {
        if (!active) return;
        setErrorState(
          toErrorState(err, "Unable to load Role Integrity workspace.")
        );
      })
      .finally(() => {
        if (active) setIsLoadingWorkspace(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function runWithStages(action: () => Promise<RoleDetailResponse>) {
    setErrorState(null);
    setStage("analyzing");
    const t1 = setTimeout(() => setStage("identifying"), 700);
    const t2 = setTimeout(() => setStage("modifying"), 1500);
    try {
      const result = await action();
      clearTimeout(t1);
      clearTimeout(t2);
      setSelectedRole(result);
      setStage("ready");
      setShowNewAuditForm(false);
      const ws = await getRoleWorkspace();
      setWorkspace(ws);
    } catch (err) {
      clearTimeout(t1);
      clearTimeout(t2);
      setStage(selectedRole ? "ready" : "idle");
      setErrorState(toErrorState(err, "Unable to process job description."));
    }
  }

  async function handleAuditNewRole(payload: RoleAuditRequest) {
    await runWithStages(() => auditRole(payload));
  }

  async function handleModifyMore(e: FormEvent) {
    e.preventDefault();
    if (!selectedRole) return;
    const instruction = modifyPrompt.trim();
    setModifyPrompt("");
    if (!instruction) {
      await runWithStages(() => regenerateRoleAudit(selectedRole.id));
      return;
    }
    const baseText =
      selectedRole.revised_description?.trim() ||
      selectedRole.original_description;
    await runWithStages(() =>
      auditRole({
        title: selectedRole.title,
        seniority: selectedRole.seniority,
        role_family: selectedRole.role_family,
        job_description: `${baseText}\n\nAdditional Modification Request: ${instruction}`,
      })
    );
  }

  const activeStageIndex = STAGES.findIndex((s) => s.key === stage);
  const isBusy = stage === "analyzing" || stage === "identifying" || stage === "modifying";

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] px-5 py-4 shadow-[0_6px_20px_rgba(20,20,20,0.04)]">
        <div className="flex flex-wrap items-center gap-3">
          {workspace && workspace.roles.length > 0 ? (
            <select
              aria-label="Select Job Description"
              value={selectedRole?.id ?? ""}
              onChange={(e) => {
                if (e.target.value) void loadRoleDetail(e.target.value);
              }}
              className="rounded-xl border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#141414] focus:border-[#141414] focus:outline-none"
            >
              {workspace.roles.map((r) => (
                <option key={r.role_id} value={r.role_id}>
                  {r.title} ({r.seniority})
                </option>
              ))}
            </select>
          ) : (
            <span className="text-xs font-medium text-[#7A7A7A]">
              Upload or paste a job description to begin.
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowNewAuditForm((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#141414] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#2A2A2A]"
        >
          <PlusIcon className="h-3.5 w-3.5" />
          <span>{showNewAuditForm ? "Close JD Input" : "Audit New JD"}</span>
        </button>
      </div>

      {errorState ? (
        <ErrorBanner
          title="Role Integrity Error"
          code={errorState.code}
          message={errorState.message}
          detail={errorState.detail}
          onRetry={() => void refreshWorkspace(selectedRole?.id)}
        />
      ) : null}

      {showNewAuditForm ? (
        <div className="rounded-[20px] border border-[#E7E7E7] bg-[#FFFFFF] p-6 shadow-[0_12px_30px_rgba(20,20,20,0.06)]">
          <RoleIntakeForm
            isSubmitting={isBusy}
            error={errorState}
            onSubmit={handleAuditNewRole}
            onClearError={() => setErrorState(null)}
          />
        </div>
      ) : null}

      {/* 4-State Processing Progress */}
      {stage !== "idle" ? (
        <section
          aria-label="JD Processing Status"
          className="rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_6px_20px_rgba(20,20,20,0.04)]"
        >
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {STAGES.map((item, idx) => {
              const reached = activeStageIndex >= idx;
              const current = activeStageIndex === idx && stage !== "ready";
              return (
                <div
                  key={item.key}
                  className={`rounded-xl border px-3.5 py-3 text-xs transition-all ${
                    reached
                      ? "border-[#141414] bg-[#141414] text-white"
                      : "border-[#E7E7E7] bg-[#FFFFFF] text-[#7A7A7A]"
                  }`}
                >
                  <p className="text-[10px] font-semibold uppercase tracking-wider opacity-75">
                    Step {idx + 1}
                  </p>
                  <p className="mt-1 font-semibold">
                    {item.label}
                    {current ? "..." : ""}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {isLoadingWorkspace && !workspace ? (
        <LoadingState label="Loading Role Integrity..." />
      ) : isLoadingDetail ? (
        <LoadingState label="Loading updated job description..." />
      ) : !selectedRole && !showNewAuditForm ? (
        <EmptyState
          title="No job description analyzed yet"
          description="Click Audit New JD to paste or upload a job description. Clara will analyze it, identify issues, modify the wording, and prepare a downloadable PDF."
        />
      ) : selectedRole && stage === "ready" ? (
        <div className="space-y-6">
          {/* Header Card with View & Download Updated JD */}
          <section className="flex flex-wrap items-center justify-between gap-4 rounded-[20px] border border-[#141414] bg-[#141414] p-6 text-white shadow-[0_14px_34px_rgba(20,20,20,0.16)]">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/70">
                Updated Description Ready
              </p>
              <h2 className="mt-1 text-xl font-semibold text-white">
                {selectedRole.title} ({selectedRole.seniority})
              </h2>
              <p className="mt-1 text-xs text-white/75">
                {selectedRole.role_family} · Rubric v{selectedRole.rubric_version}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowPreviewModal(true)}
                className="rounded-full border border-white/25 bg-transparent px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white hover:text-[#141414]"
              >
                View Updated JD
              </button>
              <a
                href={getRoleExportUrl(selectedRole.id, "pdf")}
                download
                className="rounded-full bg-[#FFFFFF] px-4 py-2 text-xs font-semibold text-[#141414] transition-colors hover:bg-[#E7E7E7]"
              >
                Download PDF
              </a>
            </div>
          </section>

          {/* ONE Card of Simple Text Explaining What Changed and Why (Highlighting Changes) */}
          <section className="rounded-[20px] border border-[#E7E7E7] bg-[#FFFFFF] p-6 shadow-[0_8px_24px_rgba(20,20,20,0.04)]">
            <h3 className="text-sm font-semibold text-[#141414]">
              Clara&apos;s Changes Summary
            </h3>
            <div className="mt-3 space-y-3 text-sm leading-6 text-[#141414]">
              {selectedRole.findings.length === 0 ? (
                <p>
                  No exclusionary or vague requirements were flagged in this job description. The updated PDF preserves the role requirements and structured competency rubric.
                </p>
              ) : (
                selectedRole.findings.map((finding) => (
                  <p key={finding.id}>
                    Replaced{" "}
                    <span className="rounded bg-[#141414] px-1.5 py-0.5 text-xs font-medium text-white">
                      {finding.excerpt}
                    </span>
                    {finding.suggested_revision ? (
                      <>
                        {" "}
                        with{" "}
                        <span className="rounded border border-[#141414] bg-[#FFFFFF] px-1.5 py-0.5 text-xs font-semibold text-[#141414]">
                          {finding.suggested_revision}
                        </span>
                      </>
                    ) : null}{" "}
                    because {finding.rationale.charAt(0).toLowerCase()}
                    {finding.rationale.slice(1)}
                  </p>
                ))
              )}
            </div>

            {/* Ask Clara to modify it more */}
            <form
              onSubmit={handleModifyMore}
              className="mt-6 flex flex-wrap items-center gap-2 border-t border-[#E7E7E7] pt-5"
            >
              <input
                type="text"
                value={modifyPrompt}
                onChange={(e) => setModifyPrompt(e.target.value)}
                placeholder="Ask Clara to modify it more (e.g. emphasize distributed systems, soften years requirement)..."
                className="min-w-[260px] flex-1 rounded-full border border-[#E7E7E7] bg-[#FFFFFF] px-4 py-2 text-xs text-[#141414] placeholder:text-[#7A7A7A] focus:border-[#141414] focus:outline-none"
              />
              <button
                type="submit"
                disabled={isBusy}
                className="rounded-full bg-[#141414] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#2A2A2A] disabled:opacity-50"
              >
                {isBusy ? "Modifying..." : "Ask Clara to Modify"}
              </button>
            </form>
          </section>
        </div>
      ) : null}

      {/* View Updated JD Modal */}
      {showPreviewModal && selectedRole ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-[20px] border border-[#E7E7E7] bg-[#FFFFFF] shadow-[0_24px_60px_rgba(20,20,20,0.25)]">
            <div className="flex items-center justify-between bg-[#141414] px-6 py-4 text-white">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-white/70">
                  Updated Job Description
                </p>
                <h3 className="text-base font-semibold">
                  {selectedRole.title} ({selectedRole.seniority})
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close preview"
                onClick={() => setShowPreviewModal(false)}
                className="rounded-full border border-white/25 p-1.5 text-white hover:bg-white hover:text-[#141414]"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto whitespace-pre-wrap p-6 text-sm leading-6 text-[#141414]">
              {selectedRole.revised_description || selectedRole.original_description}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-[#E7E7E7] px-6 py-3">
              <button
                type="button"
                onClick={() => setShowPreviewModal(false)}
                className="rounded-full border border-[#E7E7E7] bg-[#FFFFFF] px-4 py-1.5 text-xs font-medium text-[#141414]"
              >
                Close
              </button>
              <a
                href={getRoleExportUrl(selectedRole.id, "pdf")}
                download
                className="rounded-full bg-[#141414] px-4 py-1.5 text-xs font-semibold text-white"
              >
                Download PDF
              </a>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
