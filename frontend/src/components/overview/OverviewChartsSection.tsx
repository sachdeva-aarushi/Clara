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
      <div className="rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_32px_-10px_rgba(20,20,20,0.12)]">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#141414]">
              Hiring Funnel Progression
            </h2>
            <p className="mt-0.5 text-xs text-[#7A7A7A]">
              Aggregate stage volume across reported applicant records (
              {composition.snapshot_period ?? "Current snapshot"})
            </p>
          </div>
          <Link
            href="/workforce-equity"
            className="inline-flex items-center gap-1 rounded-full border border-[#E7E7E7] bg-[#F6F6F6] px-3 py-1 text-xs font-medium text-[#141414] transition-colors hover:border-[#141414] hover:bg-[#141414] hover:text-white"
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
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E7E7" />
                <XAxis
                  dataKey="name"
                  tick={{ fill: "#7A7A7A", fontSize: 12 }}
                  axisLine={{ stroke: "#E7E7E7" }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: "#7A7A7A", fontSize: 12 }}
                  axisLine={{ stroke: "#E7E7E7" }}
                  tickLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  formatter={(value) => [`${value} applicants`, "Volume"]}
                  contentStyle={{
                    borderRadius: "12px",
                    borderColor: "#E7E7E7",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="count" radius={[8, 8, 0, 0]} maxBarSize={48}>
                  {funnelData.map((entry, idx) => (
                    <Cell
                      key={entry.name}
                      fill={idx === funnelData.length - 1 ? "#EF6131" : "#141414"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center rounded-2xl border border-dashed border-[#E7E7E7] bg-[#F6F6F6] text-xs text-[#7A7A7A]">
              No aggregate hiring funnel records match the selected department.
            </div>
          )}
        </div>
      </div>

      <div className="rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_32px_-10px_rgba(20,20,20,0.12)]">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#141414]">
              Aggregate Applicant Pool Composition
            </h2>
            <p className="mt-0.5 text-xs text-[#7A7A7A]">
              Voluntary demographic coverage: {composition.demographic_coverage_pct}% (
              {composition.total_funnel_records} records)
            </p>
          </div>
          <StatusBadge
            variant="orange"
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
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E7E7" />
                <XAxis
                  type="number"
                  tick={{ fill: "#7A7A7A", fontSize: 12 }}
                  axisLine={{ stroke: "#E7E7E7" }}
                  tickLine={false}
                  allowDecimals={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={110}
                  tick={{ fill: "#141414", fontSize: 12 }}
                  axisLine={{ stroke: "#E7E7E7" }}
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
                    borderRadius: "12px",
                    borderColor: "#E7E7E7",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="count" radius={[0, 8, 8, 0]} maxBarSize={28}>
                  {demographicData.map((entry, idx) => (
                    <Cell
                      key={entry.name}
                      fill={
                        entry.suppressed
                          ? "#E7E7E7"
                          : idx % 2 === 0
                            ? "#141414"
                            : "#EF6131"
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center rounded-2xl border border-dashed border-[#E7E7E7] bg-[#F6F6F6] text-xs text-[#7A7A7A]">
              No aggregate demographic records match the selected department.
            </div>
          )}
        </div>

        <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#E7E7E7] bg-[#F6F6F6] px-3 py-2 text-[11px] leading-4 text-[#7A7A7A]">
          <ShieldCheckIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#EF6131]" />
          <span>{composition.privacy_notice}</span>
        </div>
      </div>
    </section>
  );
}
