"use client";

import { StatusBadge } from "@/components/shared";
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  BarChart3Icon,
  CheckCircleIcon,
  ScaleIcon,
  ShieldCheckIcon,
  UsersIcon,
} from "@/components/shared/icons";
import type {
  PayGapAnalyticsResponse,
  RepresentationAnalyticsResponse,
  WorkforceIntelligenceResponse,
  WorkforceSectionTab,
} from "@/types/api";

interface WorkforceOverviewTabProps {
  payGap: PayGapAnalyticsResponse;
  representation: RepresentationAnalyticsResponse;
  intelligence: WorkforceIntelligenceResponse;
  onSelectTab: (tab: WorkforceSectionTab) => void;
}

export function WorkforceOverviewTab({
  payGap,
  representation,
  intelligence,
  onSelectTab,
}: WorkforceOverviewTabProps) {
  const womenLead = representation.leadership_summary.groups.find(
    (g) => g.demographic_group === "Women" && !g.is_suppressed
  );
  const womenWeighted = payGap.weighted_like_for_like_gaps.find(
    (g) => g.demographic_group === "Women"
  );
  const womenProg = representation.progression_and_retention.find(
    (g) => g.demographic_group === "Women" && !g.is_suppressed
  );
  const highCount = intelligence.finding_counts_by_severity.high ?? 0;
  const totalFindings = intelligence.findings.length;

  const kpiCards = [
    {
      label: "Total Workforce",
      sublabel: `${payGap.available_filters.departments.length} departments`,
      value: `${payGap.data_coverage.total_records}`,
      progress: 100,
      barColor: "bg-[#183B63]",
      footer: `${payGap.data_coverage.reported_count} reported · ${payGap.data_coverage.undisclosed_count} undisclosed`,
      icon: UsersIcon,
      tab: "representation" as WorkforceSectionTab,
    },
    {
      label: "Demographic Coverage",
      sublabel: "Voluntary self-ID",
      value: `${payGap.data_coverage.coverage_pct.toFixed(1)}%`,
      progress: Math.min(100, Math.max(0, payGap.data_coverage.coverage_pct)),
      barColor: "bg-[#0F766E]",
      footer: `${payGap.data_coverage.suppressed_cohort_count} small cohort(s) suppressed`,
      icon: ShieldCheckIcon,
      tab: "representation" as WorkforceSectionTab,
    },
    {
      label: "Weighted Like-for-Like Gap",
      sublabel: "Women vs. Reference",
      value:
        womenWeighted?.weighted_median_total_gap_pct !== null &&
        womenWeighted?.weighted_median_total_gap_pct !== undefined
          ? `${womenWeighted.weighted_median_total_gap_pct >= 0 ? "+" : ""}${womenWeighted.weighted_median_total_gap_pct.toFixed(1)}%`
          : "N/A",
      progress: Math.min(
        100,
        Math.max(
          15,
          100 - Math.abs(womenWeighted?.weighted_median_total_gap_pct ?? 0) * 3
        )
      ),
      barColor:
        Math.abs(womenWeighted?.weighted_median_total_gap_pct ?? 0) >= 5
          ? "bg-[#B45309]"
          : "bg-[#059669]",
      footer: `${womenWeighted?.eligible_cell_count ?? 0} comparable job-level cells`,
      icon: ScaleIcon,
      tab: "compensation" as WorkforceSectionTab,
    },
    {
      label: "Women in Leadership",
      sublabel: "Levels L6–L7+",
      value:
        womenLead?.share_of_level_pct !== null &&
        womenLead?.share_of_level_pct !== undefined
          ? `${womenLead.share_of_level_pct.toFixed(1)}%`
          : "Suppressed",
      progress: womenLead?.share_of_level_pct ?? 0,
      barColor: "bg-[#183B63]",
      footer: `${womenLead?.headcount ?? 0} of ${representation.leadership_summary.reported_leadership_headcount} reported leaders`,
      icon: BarChart3Icon,
      tab: "leadership" as WorkforceSectionTab,
    },
    {
      label: "Women Promotion Rate",
      sublabel: "Current snapshot period",
      value:
        womenProg?.promotion_rate_pct !== null &&
        womenProg?.promotion_rate_pct !== undefined
          ? `${womenProg.promotion_rate_pct.toFixed(1)}%`
          : "Suppressed",
      progress: Math.min(100, (womenProg?.promotion_rate_pct ?? 0) * 3),
      barColor: "bg-[#0F766E]",
      footer:
        womenProg?.retention_rate_pct !== null &&
        womenProg?.retention_rate_pct !== undefined
          ? `${womenProg.retention_rate_pct.toFixed(1)}% cohort retention`
          : "Retention cohort tracked",
      icon: CheckCircleIcon,
      tab: "leadership" as WorkforceSectionTab,
    },
    {
      label: "Clara Findings",
      sublabel: `${highCount} high priority`,
      value: `${totalFindings}`,
      progress: totalFindings > 0 ? Math.min(100, totalFindings * 18) : 100,
      barColor: highCount > 0 ? "bg-[#BE123C]" : "bg-[#B45309]",
      footer: "Click to inspect evidence & actions",
      icon: AlertTriangleIcon,
      tab: "findings" as WorkforceSectionTab,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Analytical KPI Grid */}
      <section aria-label="Workforce equity key metrics">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {kpiCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.label}
                type="button"
                onClick={() => onSelectTab(card.tab)}
                className="group rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-4 text-left shadow-xs transition-colors hover:border-[#183B63]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold tracking-wide text-[#526987] uppercase">
                      {card.label}
                    </p>
                    <p className="mt-0.5 text-xs text-[#64748B]">
                      {card.sublabel}
                    </p>
                  </div>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#CBD5E1] bg-[#F8FAFC] text-[#183B63]">
                    <Icon className="h-4 w-4" />
                  </span>
                </div>

                <div className="mt-3 flex items-baseline justify-between gap-2">
                  <span className="font-serif text-2xl font-normal text-[#0F172A]">
                    {card.value}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#183B63] opacity-80 group-hover:opacity-100">
                    <span>Inspect</span>
                    <ArrowRightIcon className="h-3 w-3" />
                  </span>
                </div>

                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                  <div
                    className={`h-full rounded-full ${card.barColor}`}
                    style={{ width: `${Math.max(4, Math.min(100, card.progress))}%` }}
                  />
                </div>

                <p className="mt-2 text-xs text-[#526987]">{card.footer}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Top Findings Preview + Data Quality Guardrails */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-lg font-normal text-[#0F172A]">
                Priority Workforce Signals
              </h2>
              <p className="mt-0.5 text-xs text-[#526987]">
                Top deterministic findings requiring human investigation
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectTab("findings")}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#183B63] hover:text-[#152F4D]"
            >
              <span>All Findings ({totalFindings})</span>
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </button>
          </div>

          <ul className="mt-4 space-y-2.5">
            {intelligence.findings.slice(0, 4).map((finding) => (
              <li key={finding.id}>
                <button
                  type="button"
                  onClick={() => onSelectTab("findings")}
                  className="w-full rounded-md border border-[#CBD5E1] bg-[#F8FAFC] p-3 text-left transition-colors hover:border-[#183B63]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <StatusBadge
                        variant={
                          finding.severity === "high"
                            ? "critical"
                            : finding.severity === "medium"
                              ? "warning"
                              : "neutral"
                        }
                        label={finding.severity.toUpperCase()}
                        showDot
                      />
                      <span className="text-xs font-semibold text-[#0F172A]">
                        {finding.title}
                      </span>
                    </div>
                    <span className="text-xs font-medium text-[#183B63]">
                      {finding.metric_value}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-[#526987]">
                    Cohort: {finding.affected_cohort} (n={finding.sample_size})
                  </p>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-5 shadow-xs">
          <h2 className="font-serif text-lg font-normal text-[#0F172A]">
            Data Coverage &amp; Guardrails
          </h2>
          <p className="mt-0.5 text-xs text-[#526987]">
            Cohort safeguards applied across all compensation, representation, and funnel calculations
          </p>

          <div className="mt-4 space-y-2.5">
            <div className="rounded-md border border-[#CBD5E1] bg-[#F8FAFC] p-3 text-xs text-[#0F172A]">
              <span className="font-semibold">Descriptive Analytics Only:</span>{" "}
              {payGap.descriptive_disclaimer}
            </div>
            <div className="rounded-md border border-[#CBD5E1] bg-[#F8FAFC] p-3 text-xs text-[#0F172A]">
              <span className="font-semibold">Small-Cohort Suppression:</span>{" "}
              Cohorts with fewer than{" "}
              <span className="font-semibold">{payGap.min_cohort_size}</span>{" "}
              records are suppressed across pay, representation, and funnel
              views.
            </div>
            {payGap.data_coverage.data_quality_notes.map((note) => (
              <div
                key={note}
                className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] px-3 py-2 text-xs text-[#526987]"
              >
                {note}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
