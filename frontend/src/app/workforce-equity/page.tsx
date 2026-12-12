import { PageHeader, StatusBadge } from "@/components/shared";
import { WorkforceEquityWorkspace } from "@/components/workforce-equity";

export default function WorkforceEquityPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        stageLabel="Cross-Cutting — Aggregate Analytics"
        stageVariant="teal"
        title="Workforce Equity"
        subtitle="Inspect deterministic Python/Pandas pay-gap comparisons, leadership representation by organizational level, and hiring-funnel progression with cohort safeguards."
        actions={<StatusBadge variant="teal" label="Deterministic Analytics" showDot />}
      />

      <WorkforceEquityWorkspace />
    </div>
  );
}
