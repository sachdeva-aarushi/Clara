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
import { AlertTriangleIcon } from "@/components/shared/icons";
import type {
  BaseVsBonusGroupMetric,
  PayGapAnalyticsResponse,
  WorkforceIntelligenceFinding,
} from "@/types/api";
import { PayGapSection } from "./PayGapSection";

interface WorkforceCompensationTabProps {
  payGap: PayGapAnalyticsResponse;
  baseVsBonus: BaseVsBonusGroupMetric[];
  compensationFindings: WorkforceIntelligenceFinding[];
  onInspectFindings: () => void;
}

function formatCurrency(val: number | null): string {
  if (val === null || val === undefined) return "Suppressed";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(val);
}

export function WorkforceCompensationTab({
  payGap,
  baseVsBonus,
  compensationFindings,
  onInspectFindings,
}: WorkforceCompensationTabProps) {
  const chartData = baseVsBonus
    .filter((item) => !item.is_suppressed)
    .map((item) => ({
      group: item.demographic_group,
      base: item.mean_base_salary ?? 0,
      bonus: item.mean_bonus ?? 0,
    }));

  return (
    <div className="space-y-6">
      {compensationFindings.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#EF6131/35] bg-[#FFF5F2] p-4">
          <div className="flex items-start gap-2.5">
            <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#EF6131]" />
            <div>
              <p className="text-xs font-semibold text-[#141414]">
                {compensationFindings.length} Comparable-Cohort Compensation Signal(s) Detected
              </p>
              <p className="mt-0.5 text-xs text-[#141414]">
                {compensationFindings[0].title} ({compensationFindings[0].metric_value})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onInspectFindings}
            className="rounded-md border border-[#EF6131] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#141414] hover:bg-[#FFF5F2]"
          >
            Inspect in Anomalies &amp; Findings
          </button>
        </div>
      ) : null}

      {/* Base Salary vs. Variable Bonus */}
      <section className="rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08)] transition-all duration-200">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="font-sans text-lg font-normal text-[#141414]">
              Base Salary vs. Bonus Composition
            </h2>
            <p className="mt-0.5 text-xs text-[#7A7A7A]">
              Mean base salary and variable bonus component (total compensation minus base) by reported group
            </p>
          </div>
          <StatusBadge
            variant="navy"
            label={`Min cohort ${payGap.min_cohort_size}`}
          />
        </div>

        <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="h-60 w-full">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart
                  data={chartData}
                  margin={{ top: 8, right: 16, left: 8, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7E7E7" />
                  <XAxis
                    dataKey="group"
                    tick={{ fill: "#7A7A7A", fontSize: 12 }}
                    axisLine={{ stroke: "#E7E7E7" }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: "#7A7A7A", fontSize: 12 }}
                    axisLine={{ stroke: "#E7E7E7" }}
                    tickLine={false}
                    tickFormatter={(v) => `$${Math.round(Number(v) / 1000)}k`}
                  />
                  <Tooltip
                    formatter={(value) => formatCurrency(Number(value))}
                    contentStyle={{
                      borderRadius: "6px",
                      borderColor: "#E7E7E7",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Bar
                    dataKey="base"
                    name="Mean Base Salary"
                    stackId="comp"
                    fill="#141414"
                    radius={[0, 0, 0, 0]}
                    maxBarSize={48}
                  />
                  <Bar
                    dataKey="bonus"
                    name="Mean Bonus"
                    stackId="comp"
                    fill="#EF6131"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={48}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded border border-dashed border-[#E7E7E7] bg-[#F6F6F6] text-xs text-[#7A7A7A]">
                No unsuppressed cohorts available for base vs. bonus comparison.
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E7E7E7] bg-[#F6F6F6] text-[11px] font-semibold tracking-wide text-[#7A7A7A] uppercase">
                  <th className="px-3 py-2">Group</th>
                  <th className="px-3 py-2 text-right">n</th>
                  <th className="px-3 py-2 text-right">Mean Base</th>
                  <th className="px-3 py-2 text-right">Mean Bonus</th>
                  <th className="px-3 py-2 text-right">Bonus Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E7E7]">
                {baseVsBonus.map((row) => (
                  <tr key={row.demographic_group}>
                    <td className="px-3 py-2.5 font-medium text-[#141414]">
                      {row.demographic_group}
                    </td>
                    <td className="px-3 py-2.5 text-right text-[#7A7A7A]">
                      {row.comp_sample_count}
                    </td>
                    <td className="px-3 py-2.5 text-right text-[#141414]">
                      {row.is_suppressed
                        ? "Suppressed"
                        : formatCurrency(row.mean_base_salary)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-[#141414]">
                      {row.is_suppressed
                        ? "Suppressed"
                        : formatCurrency(row.mean_bonus)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-[#EF6131]">
                      {row.is_suppressed || row.bonus_share_pct === null
                        ? "—"
                        : `${row.bonus_share_pct.toFixed(1)}%`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Existing Raw & Like-for-Like Pay Gap Section */}
      <PayGapSection data={payGap} />
    </div>
  );
}
