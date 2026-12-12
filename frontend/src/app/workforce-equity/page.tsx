import { PageHeader, StatusBadge } from "@/components/shared";
import { WorkforceEquityWorkspace } from "@/components/workforce-equity";

export default function WorkforceEquityPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        stageLabel="Cross-Cutting — Aggregate Intelligence"
        stageVariant="teal"
        title="Workforce Equity & Intelligence"
        subtitle="Inspect deterministic compensation parity, demographic representation, leadership progression, hiring funnel conversion, and evidence-grounded workforce findings."
        actions={<StatusBadge variant="teal" label="Deterministic Analytics" showDot />}
      />

      <WorkforceEquityWorkspace />
    </div>
  );
}
