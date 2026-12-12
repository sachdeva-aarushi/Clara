import { PageHeader, StatusBadge } from "@/components/shared";
import { RoleIntegrityWorkspace } from "@/components/role-integrity";

export default function RoleIntegrityPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        stageLabel="Stage 1 — Job Description Intelligence"
        stageVariant="black"
        title="Role Integrity"
        subtitle="Prioritize, audit, revise, and approve job descriptions with evidence-linked explanations and structured competency rubrics."
        actions={<StatusBadge variant="orange" label="Stage 1 Active" showDot />}
      />

      <RoleIntegrityWorkspace />
    </div>
  );
}
