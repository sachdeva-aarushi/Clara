import { DecisionRecordsWorkspace } from "@/components/decision-record";
import { PageHeader, StatusBadge } from "@/components/shared";

export default function DecisionRecordsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        stageLabel="Stage 3 — After Evaluation"
        stageVariant="navy"
        title="Decision Records"
        subtitle="Compile role criteria, rubric version, transcript evidence, human scores, and finding resolutions into an auditable, human-approved decision record."
        actions={<StatusBadge variant="teal" label="Stage 3 Active" showDot />}
      />

      <DecisionRecordsWorkspace />
    </div>
  );
}
