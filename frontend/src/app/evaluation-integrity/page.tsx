import { PageHeader, StatusBadge } from "@/components/shared";
import { EvaluationIntegrityWorkspace } from "@/components/evaluation-integrity";

export default function EvaluationIntegrityPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        stageLabel="Stage 2 — During Recruitment"
        stageVariant="black"
        title="Evaluation Integrity"
        subtitle="Inspect interview recordings, verified transcripts, competency evidence, and evaluator feedback inconsistencies side by side."
        actions={<StatusBadge variant="orange" label="Stage 2 Active" showDot />}
      />

      <EvaluationIntegrityWorkspace />
    </div>
  );
}
