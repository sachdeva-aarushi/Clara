import { EmptyState, PageHeader, StatusBadge } from "@/components/shared";
import { BarChart3Icon } from "@/components/shared/icons";

export default function WorkforceEquityPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        stageLabel="Cross-Cutting — Aggregate Analytics"
        stageVariant="teal"
        title="Workforce Equity"
        subtitle="Inspect deterministic Python/SQL pay-gap comparisons, leadership representation by organizational level, and hiring-funnel progression with cohort safeguards."
        actions={<StatusBadge variant="teal" label="MIN_COHORT_SIZE=10" />}
      />

      <EmptyState
        icon={<BarChart3Icon className="h-5 w-5" />}
        badgeLabel="Workforce Equity Shell"
        badgeVariant="teal"
        title="Deterministic compensation & representation analytics"
        description="This workspace will present aggregate compensation, leadership representation, promotion, retention, and hiring-funnel metrics calculated deterministically in Python/SQL from Northstar Technologies synthetic records."
        details={[
          "Compute raw mean/median and like-for-like compensation comparisons within job family and level without LLM-generated arithmetic.",
          "Display leadership representation by level alongside promotion rates, retention, and hiring-funnel conversion.",
          "Enforce cohort count disclosure, data coverage notes, and small-cell warning/suppression rules (MIN_COHORT_SIZE=10).",
          "Clearly distinguish descriptive workforce gaps from evidence of causation or unlawful discrimination.",
          "Planned backend endpoints: POST /api/workforce/pay-gap and POST /api/workforce/representation.",
        ]}
        actions={[
          { label: "Return to Overview", href: "/", variant: "primary" },
          {
            label: "View Decision Records",
            href: "/decision-records",
            variant: "secondary",
          },
        ]}
      />
    </div>
  );
}
