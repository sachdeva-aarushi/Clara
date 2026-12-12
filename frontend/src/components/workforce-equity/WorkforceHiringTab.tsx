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
  Men: "#141414",
  Women: "#EF6131",
  "Non-binary / Other": "#EF6131",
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
      <section className="rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08)] transition-all duration-200">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="font-sans text-lg font-normal text-[#141414]">
              Recruitment Funnel Progression
            </h2>
            <p className="mt-0.5 text-xs text-[#7A7A7A]">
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
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E7E7" />
                <XAxis
                  dataKey="stage"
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
                  contentStyle={{
                    borderRadius: "6px",
                    borderColor: "#E7E7E7",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                {unsuppressedFunnel.map((grp) => (
                  <Bar
                    key={grp.demographic_group}
                    dataKey={grp.demographic_group}
                    fill={GROUP_COLORS[grp.demographic_group] ?? "#7A7A7A"}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={36}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center rounded border border-dashed border-[#E7E7E7] bg-[#F6F6F6] text-xs text-[#7A7A7A]">
              No unsuppressed hiring funnel cohorts match the selected filters.
            </div>
          )}
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E7E7E7] bg-[#F6F6F6] text-[11px] font-semibold tracking-wide text-[#7A7A7A] uppercase">
                <th className="px-3 py-2.5">Group</th>
                <th className="px-3 py-2.5 text-right">Applied</th>
                <th className="px-3 py-2.5 text-right">Screen (%)</th>
                <th className="px-3 py-2.5 text-right">Interview (%)</th>
                <th className="px-3 py-2.5 text-right">Offer (%)</th>
                <th className="px-3 py-2.5 text-right">Hired (%)</th>
                <th className="px-3 py-2.5 text-right">Overall Hire Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E7E7]">
              {representation.hiring_funnel.map((row) => (
                <tr key={row.demographic_group}>
                  <td className="px-3 py-2.5 font-medium text-[#141414]">
                    <div>{row.demographic_group}</div>
                    {row.is_suppressed ? (
                      <div className="text-[11px] text-[#EF6131]">
                        {row.suppression_reason ?? "Suppressed (< min cohort)"}
                      </div>
                    ) : null}
                  </td>
                  <td className="px-3 py-2.5 text-right text-[#141414]">
                    {row.applied_count}
                  </td>
                  <td className="px-3 py-2.5 text-right text-[#141414]">
                    {row.is_suppressed
                      ? "Suppressed"
                      : `${row.screen_count} (${row.applied_to_screen_pct?.toFixed(1) ?? "—"}%)`}
                  </td>
                  <td className="px-3 py-2.5 text-right text-[#141414]">
                    {row.is_suppressed
                      ? "Suppressed"
                      : `${row.onsite_count} (${row.screen_to_onsite_pct?.toFixed(1) ?? "—"}%)`}
                  </td>
                  <td className="px-3 py-2.5 text-right text-[#141414]">
                    {row.is_suppressed
                      ? "Suppressed"
                      : `${row.offer_count} (${row.onsite_to_offer_pct?.toFixed(1) ?? "—"}%)`}
                  </td>
                  <td className="px-3 py-2.5 text-right text-[#141414]">
                    {row.is_suppressed
                      ? "Suppressed"
                      : `${row.hired_count} (${row.offer_to_hired_pct?.toFixed(1) ?? "—"}%)`}
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold text-[#EF6131]">
                    {row.is_suppressed || row.applied_to_hired_pct === null
                      ? "Suppressed"
                      : `${row.applied_to_hired_pct.toFixed(1)}%`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex items-start gap-2 rounded border border-[#E7E7E7] bg-[#F6F6F6] px-3 py-2.5 text-[11px] leading-5 text-[#7A7A7A]">
          <ShieldCheckIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#EF6131]" />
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
