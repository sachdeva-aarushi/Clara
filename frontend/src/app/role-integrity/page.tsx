import { EmptyState, PageHeader, StatusBadge } from "@/components/shared";
import { FileCheckIcon } from "@/components/shared/icons";

export default function RoleIntegrityPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        stageLabel="Stage 1 — Before Recruitment"
        stageVariant="navy"
        title="Role Integrity"
        subtitle="Audit job descriptions, separate essential from preferred criteria, map requirements to observable competencies, and approve a structured interview rubric."
        actions={<StatusBadge variant="neutral" label="Foundation Ready" />}
      />

      <EmptyState
        icon={<FileCheckIcon className="h-5 w-5" />}
        badgeLabel="Stage 1 Workflow Shell"
        badgeVariant="navy"
        title="Job description audit & rubric approval"
        description="This workspace will ingest pasted or .txt job descriptions for Northstar Technologies roles, run structured extraction and requirement audits, and preserve exact source wording spans before human approval."
        details={[
          "Separate essential qualifications from preferred requirements and flag vague, duplicated, or inflated wording.",
          "Map each verified requirement to observable competencies and a structured interview rubric.",
          "Require human reviewer sign-off on the revised role brief and rubric version prior to Stage 2 interviews.",
          "Planned backend endpoints: POST /api/roles/audit and GET /api/roles/{role_id}.",
        ]}
        actions={[
          { label: "Return to Overview", href: "/", variant: "primary" },
          {
            label: "Next: Evaluation Integrity",
            href: "/evaluation-integrity",
            variant: "secondary",
          },
        ]}
      />
    </div>
  );
}
