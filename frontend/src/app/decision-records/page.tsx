import { PageHeader, StatusBadge } from "@/components/shared";
import { DecisionRecordsWorkspace } from "@/components/decision-record";

export default function DecisionRecordsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        stageLabel="Stage 3 — Decision Transparency"
        stageVariant="black"
        title="Decision Records"
        subtitle="Compile approved rubrics, transcript evidence, human-entered scores, resolved findings, and auditable human sign-off."
        actions={<StatusBadge variant="orange" label="Human Authority Only" showDot />}
      />

      <DecisionRecordsWorkspace />
    </div>
  );
}
