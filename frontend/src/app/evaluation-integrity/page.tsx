import { EvaluationIntegrityWorkspace } from "@/components/evaluation-integrity";
import { PageHeader, StatusBadge } from "@/components/shared";

export default function EvaluationIntegrityPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        stageLabel="Stage 2 — During Recruitment"
        stageVariant="navy"
        title="Evaluation Integrity"
        subtitle="Review verified interview transcripts against the approved role rubric and surface potential inconsistencies in evaluator feedback for human review."
        actions={<StatusBadge variant="teal" label="Stage 2 Active" showDot />}
      />

      <EvaluationIntegrityWorkspace />
    </div>
  );
}
