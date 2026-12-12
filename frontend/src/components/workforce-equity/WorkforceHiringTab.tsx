"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { StatusBadge } from "@/components/shared";
import { ShieldCheckIcon } from "@/components/shared/icons";
import type { RepresentationAnalyticsResponse } from "@/types/api";

interface WorkforceHiringTabProps {
  representation: RepresentationAnalyticsResponse;
}

const GROUP_COLORS: Record<string, string> = {
  Men: "#183B63",
  Women: "#0F766E",
  "Non-binary / Other": "#B45309",
};

export function WorkforceHiringTab({
  representation,
}: WorkforceHiringTabProps) {
  const unsuppressedFunnel = representation.hiring_funnel.filter(
    (item) => !item.is_suppressed
  );

  const stageChartData = [
    { key: "applied_count", label: "Applications" },
    { key: "screen_count", label: "Screening" },
    { key: "onsite_count", label: "Interviews" },
    { key: "offer_count", label: "Offers" },
    { key: "hired_count", label: "Hires" },
  ].map((stage) => {
    const row: Record<string, string | number> = { stage: stage.label };
    for (const grp of unsuppressedFunnel) {
      row[grp.demographic_group] = Number(
        grp[stage.key as keyof typeof grp] ?? 0
      );
    }
    return row;
  });

  return (
    <div className="space-y-6">
      <section className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="font-serif text-lg font-normal text-[#0F172A]">
              Recruitment Funnel Progression
            </h2>
            <p className="mt-0.5 text-xs text-[#526987]">
              Applications → Screening → Interviews → Offers → Hires across voluntarily reported demographic groups
            </p>
          </div>
          <div className="flex items-center gap-2">
            <StatusBadge
              variant="teal"
              label={`Coverage ${representation.funnel_coverage.coverage_pct}%`}
            />
            <StatusBadge
              variant="navy"
              label={`Min cohort ${representation.min_cohort_size}`}
            />
          </div>
        </div>

        <div className="mt-4 h-64 w-full">
          {unsuppressedFunnel.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart
                data={stageChartData}
                margin={{ top: 8, right: 16, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  dataKey="stage"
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
                  contentStyle={{
                    borderRadius: "6px",
                    borderColor: "#CBD5E1",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                {unsuppressedFunnel.map((grp) => (
                  <Bar
                    key={grp.demographic_group}
                    dataKey={grp.demographic_group}
                    fill={GROUP_COLORS[grp.demographic_group] ?? "#526987"}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={36}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center rounded border border-dashed border-[#CBD5E1] bg-[#F8FAFC] text-xs text-[#526987]">
              No unsuppressed hiring funnel cohorts match the selected filters.
            </div>
          )}
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#CBD5E1] bg-[#F8FAFC] text-[11px] font-semibold tracking-wide text-[#526987] uppercase">
                <th className="px-3 py-2.5">Group</th>
                <th className="px-3 py-2.5 text-right">Applied</th>
                <th className="px-3 py-2.5 text-right">Screen (%)</th>
                <th className="px-3 py-2.5 text-right">Interview (%)</th>
                <th className="px-3 py-2.5 text-right">Offer (%)</th>
                <th className="px-3 py-2.5 text-right">Hired (%)</th>
                <th className="px-3 py-2.5 text-right">Overall Hire Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {representation.hiring_funnel.map((row) => (
                <tr key={row.demographic_group}>
                  <td className="px-3 py-2.5 font-medium text-[#0F172A]">
                    <div>{row.demographic_group}</div>
                    {row.is_suppressed ? (
                      <div className="text-[11px] text-[#B45309]">
                        {row.suppression_reason ?? "Suppressed (< min cohort)"}
                      </div>
                    ) : null}
                  </td>
                  <td className="px-3 py-2.5 text-right text-[#0F172A]">
                    {row.applied_count}
                  </td>
                  <td className="px-3 py-2.5 text-right text-[#0F172A]">
                    {row.is_suppressed
                      ? "Suppressed"
                      : `${row.screen_count} (${row.applied_to_screen_pct?.toFixed(1) ?? "—"}%)`}
                  </td>
                  <td className="px-3 py-2.5 text-right text-[#0F172A]">
                    {row.is_suppressed
                      ? "Suppressed"
                      : `${row.onsite_count} (${row.screen_to_onsite_pct?.toFixed(1) ?? "—"}%)`}
                  </td>
                  <td className="px-3 py-2.5 text-right text-[#0F172A]">
                    {row.is_suppressed
                      ? "Suppressed"
                      : `${row.offer_count} (${row.onsite_to_offer_pct?.toFixed(1) ?? "—"}%)`}
                  </td>
                  <td className="px-3 py-2.5 text-right text-[#0F172A]">
                    {row.is_suppressed
                      ? "Suppressed"
                      : `${row.hired_count} (${row.offer_to_hired_pct?.toFixed(1) ?? "—"}%)`}
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold text-[#0F766E]">
                    {row.is_suppressed || row.applied_to_hired_pct === null
                      ? "Suppressed"
                      : `${row.applied_to_hired_pct.toFixed(1)}%`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex items-start gap-2 rounded border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2.5 text-[11px] leading-5 text-[#526987]">
          <ShieldCheckIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F766E]" />
          <span>
            Aggregate funnel metrics are computed strictly from voluntarily
            self-reported demographic records ({representation.funnel_coverage.reported_count} of{" "}
            {representation.funnel_coverage.total_records} records) and are
            completely isolated from individual Stage 2 candidate evaluations.
          </span>
        </div>
      </section>
    </div>
  );
}
