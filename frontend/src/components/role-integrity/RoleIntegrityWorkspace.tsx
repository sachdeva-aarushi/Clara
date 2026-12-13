"use client";

import { useCallback, useEffect, useState } from "react";
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
} from "@/components/shared";
import { PlusIcon } from "@/components/shared/icons";
import {
  ApiClientError,
  approveRole,
  auditRole,
  getRole,
  getRoleWorkspace,
  regenerateRoleAudit,
  reviewFinding,
  saveRoleDraft,
} from "@/lib/api/client";
import type {
  FindingReviewRequest,
  RoleApproveRequest,
  RoleAuditRequest,
  RoleDetailResponse,
  RoleDraftSaveRequest,
  RoleWorkspaceResponse,
} from "@/types/api";
import { RoleImprovementStudio } from "./RoleImprovementStudio";
import { RoleIntakeForm } from "./RoleIntakeForm";
import { RoleManagementSection } from "./RoleManagementSection";
import { RoleOverviewCards } from "./RoleOverviewCards";

interface ErrorState {
  code?: string;
  message: string;
  detail?: string | null;
}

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
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");

  const [isLoadingWorkspace, setIsLoadingWorkspace] = useState<boolean>(true);
  const [isLoadingDetail, setIsLoadingDetail] = useState<boolean>(false);
  const [isAuditing, setIsAuditing] = useState<boolean>(false);
  const [isSavingDraft, setIsSavingDraft] = useState<boolean>(false);
  const [isRegenerating, setIsRegenerating] = useState<boolean>(false);
  const [isApproving, setIsApproving] = useState<boolean>(false);
  const [errorState, setErrorState] = useState<ErrorState | null>(null);

  const loadRoleDetail = useCallback(async (roleId: string) => {
    setIsLoadingDetail(true);
    try {
      const detail = await getRole(roleId);
      setSelectedRole(detail);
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
          ws.priority_queue[0]?.role_id ??
          ws.roles[0]?.role_id ??
          null;
        if (targetId) {
          await loadRoleDetail(targetId);
        } else {
          setSelectedRole(null);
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
    const controller = new AbortController();
    let active = true;

    getRoleWorkspace(controller.signal)
      .then((ws) => {
        if (!active) return;
        setWorkspace(ws);
        setErrorState(null);
        const firstId =
          ws.priority_queue[0]?.role_id ?? ws.roles[0]?.role_id ?? null;
        if (firstId) {
          return getRole(firstId, controller.signal).then((detail) => {
            if (active) setSelectedRole(detail);
          });
        }
        return undefined;
      })
      .catch((err) => {
        if (!active || controller.signal.aborted) return;
        setErrorState(
          toErrorState(err, "Unable to load Role Integrity workspace.")
        );
      })
      .finally(() => {
        if (active) setIsLoadingWorkspace(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  async function handleAuditNewRole(payload: RoleAuditRequest) {
    setIsAuditing(true);
    setErrorState(null);
    try {
      const created = await auditRole(payload);
      setSelectedRole(created);
      setShowNewAuditForm(false);
      await refreshWorkspace(created.id);
    } catch (err) {
      setErrorState(toErrorState(err, "Role audit could not complete."));
    } finally {
      setIsAuditing(false);
    }
  }

  async function handleSaveDraft(payload: RoleDraftSaveRequest) {
    if (!selectedRole) return;
    setIsSavingDraft(true);
    setErrorState(null);
    try {
      const updated = await saveRoleDraft(selectedRole.id, payload);
      setSelectedRole(updated);
      const ws = await getRoleWorkspace();
      setWorkspace(ws);
    } catch (err) {
      setErrorState(toErrorState(err, "Unable to save draft edits."));
    } finally {
      setIsSavingDraft(false);
    }
  }

  async function handleRegenerate() {
    if (!selectedRole) return;
    setIsRegenerating(true);
    setErrorState(null);
    try {
      const regenerated = await regenerateRoleAudit(selectedRole.id);
      setSelectedRole(regenerated);
      const ws = await getRoleWorkspace();
      setWorkspace(ws);
    } catch (err) {
      setErrorState(toErrorState(err, "Unable to regenerate role audit."));
    } finally {
      setIsRegenerating(false);
    }
  }

  async function handleApprove(payload: RoleApproveRequest) {
    if (!selectedRole) return;
    setIsApproving(true);
    setErrorState(null);
    try {
      const approved = await approveRole(selectedRole.id, payload);
      setSelectedRole(approved);
      const ws = await getRoleWorkspace();
      setWorkspace(ws);
    } catch (err) {
      setErrorState(toErrorState(err, "Unable to approve role rubric."));
    } finally {
      setIsApproving(false);
    }
  }

  async function handleReviewFinding(
    findingId: string,
    payload: FindingReviewRequest
  ) {
    if (!selectedRole) return;
    setErrorState(null);
    try {
      await reviewFinding(findingId, payload);
      await loadRoleDetail(selectedRole.id);
      const ws = await getRoleWorkspace();
      setWorkspace(ws);
    } catch (err) {
      setErrorState(toErrorState(err, "Unable to update finding disposition."));
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[#7A7A7A]">
          Monochrome document intelligence workspace · Original descriptions and
          version history preserved
        </p>
        <button
          type="button"
          onClick={() => setShowNewAuditForm((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#141414] px-4 py-2 text-xs font-medium text-white shadow-[0_8px_20px_-6px_rgba(20,20,20,0.3)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#141414]"
        >
          <PlusIcon className="h-3.5 w-3.5" />
          <span>{showNewAuditForm ? "Close New JD Form" : "Audit New JD"}</span>
        </button>
      </div>

      {errorState ? (
        <ErrorBanner
          title="Role Integrity Action Error"
          code={errorState.code}
          message={errorState.message}
          detail={errorState.detail}
          onRetry={() => void refreshWorkspace(selectedRole?.id)}
        />
      ) : null}

      {showNewAuditForm ? (
        <div className="rounded-[20px] border border-[#E7E7E7] bg-[#FFFFFF] p-6 shadow-[0_14px_34px_-12px_rgba(20,20,20,0.10)]">
          <RoleIntakeForm
            isSubmitting={isAuditing}
            error={errorState}
            onSubmit={handleAuditNewRole}
            onClearError={() => setErrorState(null)}
          />
        </div>
      ) : null}

      {isLoadingWorkspace && !workspace ? (
        <LoadingState label="Loading Role Integrity workspace..." />
      ) : null}

      {workspace ? (
        <>
          <RoleOverviewCards
            summary={workspace.summary}
            onFilterStatus={setStatusFilter}
          />

          <RoleManagementSection
            roles={workspace.roles}
            priorityQueue={workspace.priority_queue}
            selectedRoleId={selectedRole?.id ?? null}
            searchQuery={searchQuery}
            statusFilter={statusFilter}
            onSearchChange={setSearchQuery}
            onStatusFilterChange={setStatusFilter}
            onSelectRole={(roleId) => void loadRoleDetail(roleId)}
          />
        </>
      ) : null}

      {isLoadingDetail ? (
        <LoadingState label="Loading job description studio..." />
      ) : selectedRole ? (
        <RoleImprovementStudio
          key={`${selectedRole.id}-${selectedRole.rubric_version}-${selectedRole.updated_at}`}
          role={selectedRole}
          isSavingDraft={isSavingDraft}
          isRegenerating={isRegenerating}
          isApproving={isApproving}
          onSaveDraft={handleSaveDraft}
          onRegenerate={handleRegenerate}
          onApprove={handleApprove}
          onReviewFinding={handleReviewFinding}
        />
      ) : !isLoadingWorkspace ? (
        <EmptyState
          title="No job descriptions audited yet"
          description="Click Audit New JD above to paste or upload a .txt job description for Stage 1 criteria extraction and rubric generation."
          actions={[]}
        />
      ) : null}
    </div>
  );
}
