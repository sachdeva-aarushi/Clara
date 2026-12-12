import { HiringOperationsDashboard } from "@/components/overview";
import { PageHeader } from "@/components/shared";

export default function OverviewPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        stageLabel="Northstar Technologies"
        stageVariant="navy"
        title="Hiring Operations Overview"
        subtitle="A consolidated view of recruitment activity, candidate evaluation and hiring integrity."
      />

      <HiringOperationsDashboard />
    </div>
  );
}
