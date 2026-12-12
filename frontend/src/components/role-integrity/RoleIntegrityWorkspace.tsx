"use client";

import { useEffect, useState } from "react";
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  StatusBadge,
} from "@/components/shared";
import { FileCheckIcon, PlusIcon } from "@/components/shared/icons";
import {
  ApiClientError,
  approveRole,
  auditRole,
  getRole,
  listRoles,
  reviewFinding,
} from "@/lib/api/client";
import type {
  FindingReviewRequest,
  RoleApproveRequest,
  RoleAuditRequest,
  RoleDetailResponse,
  RoleSummary,
} from "@/types/api";
import { ExtractionAndRubricPanel } from "./ExtractionAndRubricPanel";
import { FindingsPanel } from "./FindingsPanel";
import { RoleApprovalPanel } from "./RoleApprovalPanel";
import { RoleComparisonPanel } from "./RoleComparisonPanel";
import { RoleIntakeForm } from "./RoleIntakeForm";

interface ActiveRoleReviewViewProps {
  role: RoleDetailResponse;
  isApproving: boolean;
  onApprove: (payload: RoleApproveRequest) => Promise<void>;
  onReviewFinding: (
    findingId: string,
    payload: FindingReviewRequest
  ) => Promise<void>;
}

function ActiveRoleReviewView({
  role,
  isApproving,
  onApprove,
  onReviewFinding,
}: ActiveRoleReviewViewProps) {
  const [editedRevisedDescription, setEditedRevisedDescription] = useState(
    role.revised_description
  );
  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(
    role.findings[0]?.id ?? null
  );

  const highlightedFinding =
    role.findings.find((item) => item.id === selectedFindingId) ?? null;

  return (
    <div className="space-y-6">
      <div className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-serif text-xl font-normal text-[#0F172A]">
              {role.title}
            </h2>
            <StatusBadge
              variant={role.status === "approved" ? "ok" : "warning"}
              label={role.status === "approved" ? "Approved" : "Draft Audited"}
              showDot
            />
            <StatusBadge variant="navy" label={`Rubric v${role.rubric_version}`} />
            <StatusBadge variant="teal" label="Synthetic demo data" showDot />
          </div>
          <p className="text-xs text-[#526987]">
            {role.role_family} · {role.seniority} · Audited via{" "}
            <code className="font-mono">
              {role.ai_provider}/{role.ai_model}
            </code>
          </p>
        </div>
        <div className="text-right text-xs text-[#526987]">
          <p>{role.finding_count} findings</p>
          <p>{role.open_finding_count} open</p>
        </div>
      </div>

      <RoleComparisonPanel
        originalDescription={role.original_description}
        revisedDescription={editedRevisedDescription}
        onRevisedChange={setEditedRevisedDescription}
        highlightedFinding={highlightedFinding}
      />

      <FindingsPanel
        findings={role.findings}
        selectedFindingId={selectedFindingId}
        onSelectFinding={setSelectedFindingId}
        onReviewFinding={onReviewFinding}
      />

      <ExtractionAndRubricPanel
        extractedData={role.extracted_data}
        competencies={role.competencies}
        rubric={role.rubric}
      />

      <RoleApprovalPanel
        roleStatus={role.status}
        rubricVersion={role.rubric_version}
        revisedDescription={editedRevisedDescription}
        approvedBy={role.approved_by}
        approvedAt={role.approved_at}
        existingNotes={role.approval_notes}
        auditEvents={role.audit_events}
        isApproving={isApproving}
        onApprove={async (payload) => {
          await onApprove({
            ...payload,
            revised_description: editedRevisedDescription,
            rubric: role.rubric,
          });
        }}
      />
    </div>
  );
}

export function RoleIntegrityWorkspace() {
  const [roles, setRoles] = useState<RoleSummary[]>([]);
  const [activeRole, setActiveRole] = useState<RoleDetailResponse | null>(null);
  const [mode, setMode] = useState<"intake" | "detail">("intake");
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [isSubmittingAudit, setIsSubmittingAudit] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [listError, setListError] = useState<{
    code?: string;
    message: string;
    detail?: string | null;
  } | null>(null);
  const [auditError, setAuditError] = useState<{
    code?: string;
    message: string;
    detail?: string | null;
  } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    listRoles(controller.signal)
      .then((res) => {
        if (!active) {
          return;
        }
        setRoles(res.items);
        setListError(null);
      })
      .catch((err) => {
        if (!active || controller.signal.aborted) {
          return;
        }
        if (err instanceof ApiClientError) {
          setListError({
            code: err.code,
            message: err.message,
          });
        } else {
          setListError({
            code: "UNKNOWN_ERROR",
            message: "Unable to load saved roles.",
          });
        }
      })
      .finally(() => {
        if (active) {
          setIsLoadingList(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  async function refreshRolesList() {
    setIsLoadingList(true);
    setListError(null);
    try {
      const res = await listRoles();
      setRoles(res.items);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setListError({ code: err.code, message: err.message });
      } else {
        setListError({
          code: "UNKNOWN_ERROR",
          message: "Unable to refresh saved roles.",
        });
      }
    } finally {
      setIsLoadingList(false);
    }
  }

  async function handleSelectRole(roleId: string) {
    setAuditError(null);
    setIsLoadingDetail(true);
    setMode("detail");
    try {
      const detail = await getRole(roleId);
      setActiveRole(detail);
    } catch (err) {
      setMode("intake");
      if (err instanceof ApiClientError) {
        setAuditError({ code: err.code, message: err.message });
      } else {
        setAuditError({
          code: "UNKNOWN_ERROR",
          message: "Unable to load selected role details.",
        });
      }
    } finally {
      setIsLoadingDetail(false);
    }
  }

  async function handleRunAudit(payload: RoleAuditRequest) {
    setAuditError(null);
    setIsSubmittingAudit(true);
    try {
      const detail = await auditRole(payload);
      setActiveRole(detail);
      setMode("detail");
      const summaryRes = await listRoles();
      setRoles(summaryRes.items);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setAuditError({
          code: err.code,
          message: err.message,
          detail:
            typeof err.details === "string"
              ? err.details
              : Array.isArray(err.details)
              ? err.details
                  .map((d) =>
                    typeof d === "object" && d !== null && "message" in d
                      ? String(d.message)
                      : JSON.stringify(d)
                  )
                  .join(" ")
              : null,
        });
      } else {
        setAuditError({
          code: "UNKNOWN_ERROR",
          message: "Unexpected error while auditing job description.",
        });
      }
    } finally {
      setIsSubmittingAudit(false);
    }
  }

  async function handleApproveRole(payload: RoleApproveRequest) {
    if (!activeRole) {
      return;
    }
    setIsApproving(true);
    try {
      const updated = await approveRole(activeRole.id, payload);
      setActiveRole(updated);
      const summaryRes = await listRoles();
      setRoles(summaryRes.items);
    } finally {
      setIsApproving(false);
    }
  }

  async function handleReviewFinding(
    findingId: string,
    payload: FindingReviewRequest
  ) {
    if (!activeRole) {
      return;
    }
    await reviewFinding(findingId, payload);
    const refreshed = await getRole(activeRole.id);
    setActiveRole(refreshed);
    const summaryRes = await listRoles();
    setRoles(summaryRes.items);
  }

  return (
    <div className="space-y-6">
      <section
        aria-label="Saved Roles"
        className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-4 shadow-xs space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-[#526987]">
              Persisted Roles ({roles.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setAuditError(null);
              setMode("intake");
            }}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
              mode === "intake"
                ? "border-[#183B63] bg-[#183B63] text-white"
                : "border-[#CBD5E1] bg-[#F8FAFC] text-[#183B63] hover:border-[#183B63]"
            }`}
          >
            <PlusIcon className="h-3.5 w-3.5" />
            <span>New Role Audit</span>
          </button>
        </div>

        {isLoadingList ? (
          <p className="text-xs text-[#526987]">Loading saved roles...</p>
        ) : listError ? (
          <ErrorBanner
            title="Unable to load saved roles"
            code={listError.code}
            message={listError.message}
            onRetry={() => void refreshRolesList()}
          />
        ) : roles.length === 0 ? (
          <p className="text-xs text-[#526987]">
            No audited roles persisted yet. Submit a job description below to
            create the first Role Integrity record.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {roles.map((role) => {
              const isSelected =
                mode === "detail" && activeRole?.id === role.id;
              return (
                <button
                  key={role.id}
                  type="button"
                  onClick={() => void handleSelectRole(role.id)}
                  className={`flex items-center gap-2 rounded-md border px-3 py-2 text-left text-xs transition-colors ${
                    isSelected
                      ? "border-[#183B63] bg-[#183B63] text-white"
                      : "border-[#CBD5E1] bg-[#F8FAFC] text-[#0F172A] hover:border-[#183B63]"
                  }`}
                >
                  <span className="font-medium">{role.title}</span>
                  <span
                    className={
                      isSelected ? "text-[#CBD5E1]" : "text-[#526987]"
                    }
                  >
                    v{role.rubric_version} · {role.status === "approved" ? "Approved" : "Draft"}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {mode === "intake" ? (
        <RoleIntakeForm
          isSubmitting={isSubmittingAudit}
          error={auditError}
          onSubmit={handleRunAudit}
          onClearError={() => setAuditError(null)}
        />
      ) : isLoadingDetail ? (
        <LoadingState
          label="Loading audited role record"
          description="Fetching extracted requirements, source-verified findings, and rubric version."
        />
      ) : activeRole ? (
        <ActiveRoleReviewView
          key={`${activeRole.id}:${activeRole.rubric_version}:${activeRole.status}`}
          role={activeRole}
          isApproving={isApproving}
          onApprove={handleApproveRole}
          onReviewFinding={handleReviewFinding}
        />
      ) : (
        <EmptyState
          icon={<FileCheckIcon className="h-5 w-5" />}
          badgeLabel="Stage 1"
          title="Select a saved role or run a new audit"
          description="Choose a persisted role above or start a new job description audit."
          actions={[
            {
              label: "Start New Audit",
              href: "/role-integrity",
              variant: "primary",
            },
          ]}
        />
      )}
    </div>
  );
}
