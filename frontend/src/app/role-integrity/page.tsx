import { RoleIntegrityWorkspace } from "@/components/role-integrity";
import { PageHeader, StatusBadge } from "@/components/shared";

export default function RoleIntegrityPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        stageLabel="Stage 1 — Before Recruitment"
        stageVariant="navy"
        title="Role Integrity"
        subtitle="Audit job descriptions for vague, duplicated, inflated, or weakly justified criteria, map requirements to observable competencies, and approve a structured rubric."
        actions={<StatusBadge variant="teal" label="Stage 1 Active" showDot />}
      />

      <RoleIntegrityWorkspace />
    </div>
  );
}
