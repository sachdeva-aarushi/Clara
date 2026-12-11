import { EmptyState, PageHeader, StatusBadge } from "@/components/shared";
import { FileTextIcon } from "@/components/shared/icons";

export default function DecisionRecordsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        stageLabel="Stage 3 — After Evaluation"
        stageVariant="navy"
        title="Decision Records"
        subtitle="Compile role criteria, rubric version, transcript evidence, human scores, and finding resolutions into an auditable, human-approved decision record."
        actions={<StatusBadge variant="neutral" label="Foundation Ready" />}
      />

      <EmptyState
        icon={<FileTextIcon className="h-5 w-5" />}
        badgeLabel="Stage 3 Workflow Shell"
        badgeVariant="navy"
        title="Traceable rationale & human approval gate"
        description="This workspace will assemble a complete decision record strictly from stored evidence, highlight missing evidence or unresolved flags, and persist an append-only audit trail of human reviewer actions."
        details={[
          "Compile approved role/rubric version, transcript excerpts, human-entered scores, and interviewer comments.",
          "Block or flag incomplete records when evidence is missing or Stage 2 consistency findings remain unresolved.",
          "Require explicit human approval before finalizing or exporting a candidate-facing rationale.",
          "Planned backend endpoints: POST /api/decision-records and GET /api/decision-records/{record_id}.",
        ]}
        actions={[
          {
            label: "Back: Evaluation Integrity",
            href: "/evaluation-integrity",
            variant: "secondary",
          },
          {
            label: "Open Workforce Equity",
            href: "/workforce-equity",
            variant: "primary",
          },
        ]}
      />
    </div>
  );
}
