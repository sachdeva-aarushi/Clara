import Link from "next/link";
import type { ComponentType, SVGProps } from "react";
import { HealthStatusCard, PageHeader, StatusBadge } from "@/components/shared";
import {
  ArrowRightIcon,
  BarChart3Icon,
  ClipboardCheckIcon,
  FileCheckIcon,
  FileTextIcon,
  ShieldCheckIcon,
} from "@/components/shared/icons";

interface WorkflowStageCard {
  stage: string;
  timing: string;
  title: string;
  href: string;
  summary: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
}

const WORKFLOW_STAGES: ReadonlyArray<WorkflowStageCard> = [
  {
    stage: "Stage 1",
    timing: "Before recruitment",
    title: "Role Integrity",
    href: "/role-integrity",
    summary:
      "Audit job descriptions for vague, duplicated, or inflated criteria, separate essential from preferred requirements, and approve a structured rubric.",
    icon: FileCheckIcon,
  },
  {
    stage: "Stage 2",
    timing: "During recruitment",
    title: "Evaluation Integrity",
    href: "/evaluation-integrity",
    summary:
      "Review verified interview transcripts against the approved rubric and flag unsupported judgments or inconsistent evaluator characterizations.",
    icon: ClipboardCheckIcon,
  },
  {
    stage: "Stage 3",
    timing: "After evaluation",
    title: "Decision Records",
    href: "/decision-records",
    summary:
      "Compile evidence, human scores, and resolved findings into an auditable rationale draft requiring explicit human sign-off.",
    icon: FileTextIcon,
  },
  {
    stage: "Cross-cutting",
    timing: "Aggregate analytics",
    title: "Workforce Equity",
    href: "/workforce-equity",
    summary:
      "Inspect deterministic Python/SQL pay-gap metrics, leadership representation by level, and hiring-funnel conversion with small-cell rules.",
    icon: BarChart3Icon,
  },
];

export default function OverviewPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        stageLabel="Northstar Technologies"
        stageVariant="navy"
        title="Hiring Integrity Overview"
        subtitle="Make hiring criteria explicit, evaluations evidence-based, decision records traceable, and workforce disparities visible enough to investigate."
      />

      <HealthStatusCard />

      <section aria-labelledby="workflow-stages-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="workflow-stages-heading"
            className="font-serif text-lg font-normal text-[#0F172A]"
          >
            Four-Stage Assurance Workflow
          </h2>
          <span className="text-xs text-[#526987]">
            Every finding links to its source requirement, excerpt, or metric
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {WORKFLOW_STAGES.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="group flex flex-col justify-between rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-5 shadow-xs transition-colors hover:border-[#183B63]"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <StatusBadge variant="navy" label={item.stage} />
                      <span className="text-xs text-[#526987]">
                        {item.timing}
                      </span>
                    </div>
                    <div className="flex h-8 w-8 items-center justify-center rounded border border-[#CBD5E1] bg-[#F8FAFC] text-[#183B63]">
                      <Icon className="h-4 w-4" />
                    </div>
                  </div>
                  <div>
                    <h3 className="font-serif text-base font-normal text-[#0F172A] group-hover:text-[#183B63]">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 text-sm leading-6 text-[#526987]">
                      {item.summary}
                    </p>
                  </div>
                </div>
                <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#183B63]">
                  <span>Open {item.title}</span>
                  <ArrowRightIcon className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-5 shadow-xs">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#CBD5E1] bg-[#F8FAFC] text-[#0F766E]">
            <ShieldCheckIcon className="h-5 w-5" />
          </div>
          <div className="space-y-1.5">
            <h2 className="font-serif text-base font-normal text-[#0F172A]">
              Product Boundaries &amp; Evidence Grounding
            </h2>
            <p className="text-sm leading-6 text-[#526987]">
              Clara operates strictly as a review and assurance layer around
              human decisions. It does not select, reject, rank, or recommend
              candidates, does not infer protected attributes from names,
              voices, or speaking styles, and separates voluntarily reported
              demographic data for aggregate workforce analysis only. All
              Northstar Technologies records, candidates, voices, and metrics in
              this workspace are{" "}
              <span className="font-semibold text-[#0F172A]">
                Synthetic demo data
              </span>
              ; Clara does not claim production certification, live ATS/HRIS
              integration, or legal compliance.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
