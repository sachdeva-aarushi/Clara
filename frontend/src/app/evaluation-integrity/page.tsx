import { EmptyState, PageHeader, StatusBadge } from "@/components/shared";
import { ClipboardCheckIcon } from "@/components/shared/icons";

export default function EvaluationIntegrityPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        stageLabel="Stage 2 — During Recruitment"
        stageVariant="navy"
        title="Evaluation Integrity"
        subtitle="Inspect transcript-grounded interview evidence against the approved rubric and surface potential inconsistencies in evaluator feedback for human resolution."
        actions={<StatusBadge variant="neutral" label="Foundation Ready" />}
      />

      <EmptyState
        icon={<ClipboardCheckIcon className="h-5 w-5" />}
        badgeLabel="Stage 2 Workflow Shell"
        badgeVariant="navy"
        title="Transcript-first review & evaluator consistency"
        description="This workspace will display paired synthetic candidate interviews (Daniel and Maya), support synthetic audio playback with verified reference transcripts, and compare interviewer comments against shared rubric evidence."
        details={[
          "Competence is assessed strictly from verified transcript evidence mapped to the approved rubric — never from voice pitch, accent, or inferred traits.",
          "Surface paired source excerpts where comparable technical evidence receives inconsistent evaluator labels (e.g., confident vs. aggressive).",
          "Record human review actions (accept, dismiss, or request more evidence) with mandatory rationale.",
          "Planned backend endpoints: POST /api/interviews, /transcribe, /analyze, POST /api/evaluations/compare, and PATCH /api/findings/{finding_id}.",
        ]}
        actions={[
          {
            label: "Back: Role Integrity",
            href: "/role-integrity",
            variant: "secondary",
          },
          {
            label: "Next: Decision Records",
            href: "/decision-records",
            variant: "primary",
          },
        ]}
      />
    </div>
  );
}
