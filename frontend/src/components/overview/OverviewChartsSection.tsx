"use client";

import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { StatusBadge } from "@/components/shared";
import { ArrowRightIcon, ShieldCheckIcon } from "@/components/shared/icons";
import type { OverviewAggregateComposition } from "@/types/api";

interface OverviewChartsSectionProps {
  composition: OverviewAggregateComposition;
}

export function OverviewChartsSection({
  composition,
}: OverviewChartsSectionProps) {
  const funnelData = composition.funnel_stages.map((stage) => ({
    name: stage.label,
    count: stage.count,
    conversion: stage.conversion_rate_pct,
  }));

  const demographicData = composition.demographic_groups.map((item) => ({
    name: item.group,
    count: item.suppressed ? 0 : (item.count ?? 0),
    suppressed: item.suppressed,
    sharePct: item.share_pct,
    suppressionReason: item.suppression_reason,
  }));

  const hasFunnelData = funnelData.some((d) => d.count > 0);
  const hasDemographicData = demographicData.length > 0;

  return (
    <section
      aria-label="Aggregate hiring funnel and demographic composition"
      className="grid grid-cols-1 gap-5 lg:grid-cols-2"
    >
      <div className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="font-serif text-base font-normal text-[#0F172A]">
              Hiring Funnel Progression
            </h2>
            <p className="mt-0.5 text-xs text-[#526987]">
              Aggregate stage volume across reported applicant records (
              {composition.snapshot_period ?? "Current snapshot"})
            </p>
          </div>
          <Link
            href="/workforce-equity"
            className="inline-flex items-center gap-1 text-xs font-medium text-[#183B63] hover:text-[#152F4D]"
          >
            <span>Full Analytics</span>
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-4 h-56 w-full">
          {hasFunnelData ? (
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart
                data={funnelData}
                margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  dataKey="name"
                  tick={{ fill: "#526987", fontSize: 12 }}
                  axisLine={{ stroke: "#CBD5E1" }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: "#526987", fontSize: 12 }}
                  axisLine={{ stroke: "#CBD5E1" }}
                  tickLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  formatter={(value) => [`${value} applicants`, "Volume"]}
                  contentStyle={{
                    borderRadius: "6px",
                    borderColor: "#CBD5E1",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={48}>
                  {funnelData.map((entry, idx) => (
                    <Cell
                      key={entry.name}
                      fill={idx === funnelData.length - 1 ? "#0F766E" : "#183B63"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center rounded border border-dashed border-[#CBD5E1] bg-[#F8FAFC] text-xs text-[#526987]">
              No aggregate hiring funnel records match the selected department.
            </div>
          )}
        </div>
      </div>

      <div className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="font-serif text-base font-normal text-[#0F172A]">
              Aggregate Applicant Pool Composition
            </h2>
            <p className="mt-0.5 text-xs text-[#526987]">
              Voluntary demographic coverage: {composition.demographic_coverage_pct}% (
              {composition.total_funnel_records} records)
            </p>
          </div>
          <StatusBadge
            variant="teal"
            label={`Min cohort ${composition.min_cohort_size}`}
          />
        </div>

        <div className="mt-4 h-44 w-full">
          {hasDemographicData ? (
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart
                data={demographicData}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 20, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  type="number"
                  tick={{ fill: "#526987", fontSize: 12 }}
                  axisLine={{ stroke: "#CBD5E1" }}
                  tickLine={false}
                  allowDecimals={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={110}
                  tick={{ fill: "#0F172A", fontSize: 12 }}
                  axisLine={{ stroke: "#CBD5E1" }}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value, _name, item) => {
                    const payload = item?.payload as
                      | { suppressed?: boolean; sharePct?: number | null }
                      | undefined;
                    if (payload?.suppressed) {
                      return ["Suppressed (< min cohort)", "Count"];
                    }
                    const pct =
                      payload?.sharePct !== null && payload?.sharePct !== undefined
                        ? ` (${payload.sharePct}%)`
                        : "";
                    return [`${value}${pct}`, "Applicants"];
                  }}
                  contentStyle={{
                    borderRadius: "6px",
                    borderColor: "#CBD5E1",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="count" radius={[0, 4, 4, 0]} maxBarSize={28}>
                  {demographicData.map((entry) => (
                    <Cell
                      key={entry.name}
                      fill={entry.suppressed ? "#CBD5E1" : "#0F766E"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center rounded border border-dashed border-[#CBD5E1] bg-[#F8FAFC] text-xs text-[#526987]">
              No aggregate demographic records match the selected department.
            </div>
          )}
        </div>

        <div className="mt-3 flex items-start gap-2 rounded border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-[11px] leading-4 text-[#526987]">
          <ShieldCheckIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F766E]" />
          <span>{composition.privacy_notice}</span>
        </div>
      </div>
    </section>
  );
}
