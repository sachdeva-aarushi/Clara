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
import type { PayGapAnalyticsResponse } from "@/types/api";

interface PayGapSectionProps {
  data: PayGapAnalyticsResponse;
}

function formatCurrency(val: number | null): string {
  if (val === null) {
    return "Suppressed";
  }
  return `$${Math.round(val).toLocaleString("en-US")}`;
}

function formatGapPct(val: number | null): string {
  if (val === null) {
    return "—";
  }
  const sign = val > 0 ? "+" : "";
  return `${sign}${val.toFixed(2)}%`;
}

export function PayGapSection({ data }: PayGapSectionProps) {
  const nonRefRaw = data.raw_groups.filter(
    (g) => !g.is_reference && !g.is_suppressed && g.mean_total_gap_pct !== null
  );
  const primaryRawGap = nonRefRaw[0] ?? null;
  const primaryWeighted = data.weighted_like_for_like_gaps[0] ?? null;

  const chartData = data.raw_groups
    .filter((g) => !g.is_suppressed && g.mean_total_compensation !== null)
    .map((g) => ({
      group: g.demographic_group,
      meanTotal: g.mean_total_compensation ?? 0,
      medianTotal: g.median_total_compensation ?? 0,
    }));

  return (
    <section
      aria-labelledby="pay-gap-heading"
      className="rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08)] transition-all duration-200 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E7E7] pb-3">
        <div>
          <h2
            id="pay-gap-heading"
            className="font-sans text-lg font-normal text-[#141414]"
          >
            Compensation Analysis (Raw &amp; Like-for-Like)
          </h2>
          <p className="mt-0.5 text-xs text-[#7A7A7A]">
            Deterministic Python/Pandas mean &amp; median comparisons against{" "}
            <span className="font-semibold text-[#141414]">
              {data.reference_group ?? "None"}
            </span>{" "}
            (min_cohort_size={data.min_cohort_size}).
          </p>
        </div>
        <StatusBadge
          variant={
            data.data_coverage.suppressed_cohort_count > 0 ? "warning" : "teal"
          }
          label={`${data.data_coverage.suppressed_cohort_count} Suppressed Cohort(s)`}
          showDot
        />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded border border-[#E7E7E7] bg-[#F6F6F6] p-4 space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#7A7A7A]">
            Reference Group
          </p>
          <p className="font-sans text-lg text-[#141414]">
            {data.reference_group ?? "N/A"}
          </p>
          <p className="text-xs text-[#7A7A7A]">
            Baseline for descriptive pay ratios &amp; deltas
          </p>
        </div>

        <div className="rounded border border-[#E7E7E7] bg-[#F6F6F6] p-4 space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#7A7A7A]">
            Raw Total Comp Gap
          </p>
          <p className="font-sans text-lg text-[#141414]">
            {primaryRawGap
              ? `${primaryRawGap.demographic_group}: ${formatGapPct(
                  primaryRawGap.mean_total_gap_pct
                )}`
              : "Insufficient cohort size"}
          </p>
          <p className="text-xs text-[#7A7A7A]">
            {primaryRawGap
              ? `Median gap: ${formatGapPct(primaryRawGap.median_total_gap_pct)}`
              : "Minimum cohort threshold not met"}
          </p>
        </div>

        <div className="rounded border border-[#E7E7E7] bg-[#F6F6F6] p-4 space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#7A7A7A]">
            Weighted Like-for-Like Gap
          </p>
          <p className="font-sans text-lg text-[#141414]">
            {primaryWeighted &&
            primaryWeighted.weighted_mean_total_gap_pct !== null
              ? `${primaryWeighted.demographic_group}: ${formatGapPct(
                  primaryWeighted.weighted_mean_total_gap_pct
                )}`
              : "No eligible cells"}
          </p>
          <p className="text-xs text-[#7A7A7A]">
            {primaryWeighted
              ? `Across ${primaryWeighted.eligible_cell_count} eligible cell(s) (n=${primaryWeighted.eligible_headcount}); ${primaryWeighted.suppressed_cell_count} suppressed`
              : "Within job family & level"}
          </p>
        </div>
      </div>

      {chartData.length > 0 ? (
        <div className="rounded border border-[#E7E7E7] bg-[#FFFFFF] p-4">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-[#7A7A7A]">
            Mean vs. Median Total Compensation (Unsuppressed Groups, USD)
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart
                data={chartData}
                margin={{ top: 8, right: 16, left: 16, bottom: 8 }}
              >
                <CartesianGrid stroke="#E7E7E7" strokeDasharray="3 3" />
                <XAxis dataKey="group" tick={{ fontSize: 12, fill: "#141414" }} />
                <YAxis
                  tick={{ fontSize: 11, fill: "#7A7A7A" }}
                  tickFormatter={(v: number) => `$${Math.round(v / 1000)}k`}
                />
                <Tooltip
                  formatter={(value) =>
                    typeof value === "number"
                      ? `$${Math.round(value).toLocaleString("en-US")}`
                      : String(value ?? "")
                  }
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar
                  dataKey="meanTotal"
                  name="Mean Total Comp"
                  fill="#141414"
                  radius={[3, 3, 0, 0]}
                />
                <Bar
                  dataKey="medianTotal"
                  name="Median Total Comp"
                  fill="#525252"
                  radius={[3, 3, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      ) : null}

      <div className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[#7A7A7A]">
          Raw Compensation Summary by Group
        </h3>
        <div className="overflow-x-auto rounded border border-[#E7E7E7]">
          <table className="min-w-full divide-y divide-[#E7E7E7] text-left text-xs">
            <thead className="bg-[#F6F6F6] text-[#7A7A7A]">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Group</th>
                <th className="px-3 py-2.5 font-semibold">Headcount (Comp n)</th>
                <th className="px-3 py-2.5 font-semibold">Mean Total</th>
                <th className="px-3 py-2.5 font-semibold">Median Total</th>
                <th className="px-3 py-2.5 font-semibold">Mean Gap %</th>
                <th className="px-3 py-2.5 font-semibold">Median Gap %</th>
                <th className="px-3 py-2.5 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E7E7] bg-[#FFFFFF]">
              {data.raw_groups.map((grp) => (
                <tr key={grp.demographic_group}>
                  <td className="px-3 py-2.5 font-medium text-[#141414]">
                    {grp.demographic_group}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[#141414]">
                    {grp.headcount} ({grp.comp_sample_count})
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[#141414]">
                    {formatCurrency(grp.mean_total_compensation)}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[#141414]">
                    {formatCurrency(grp.median_total_compensation)}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[#141414]">
                    {grp.is_reference ? "Reference" : formatGapPct(grp.mean_total_gap_pct)}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[#141414]">
                    {grp.is_reference
                      ? "Reference"
                      : formatGapPct(grp.median_total_gap_pct)}
                  </td>
                  <td className="px-3 py-2.5">
                    {grp.is_suppressed ? (
                      <StatusBadge
                        variant="warning"
                        label={`Suppressed (n < ${data.min_cohort_size})`}
                      />
                    ) : grp.is_reference ? (
                      <StatusBadge variant="navy" label="Reference" />
                    ) : (
                      <StatusBadge variant="teal" label="Disclosed" />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {data.like_for_like_cells.length > 0 ? (
        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[#7A7A7A]">
            Like-for-Like Cells (Job Family × Level)
          </h3>
          <div className="overflow-x-auto rounded border border-[#E7E7E7]">
            <table className="min-w-full divide-y divide-[#E7E7E7] text-left text-xs">
              <thead className="bg-[#F6F6F6] text-[#7A7A7A]">
                <tr>
                  <th className="px-3 py-2 font-semibold">Job Family</th>
                  <th className="px-3 py-2 font-semibold">Level</th>
                  <th className="px-3 py-2 font-semibold">Group</th>
                  <th className="px-3 py-2 font-semibold">Sample n</th>
                  <th className="px-3 py-2 font-semibold">Mean Total</th>
                  <th className="px-3 py-2 font-semibold">Mean Gap %</th>
                  <th className="px-3 py-2 font-semibold">Cell Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E7E7] bg-[#FFFFFF]">
                {data.like_for_like_cells.flatMap((cell) =>
                  cell.groups.map((grp) => (
                    <tr
                      key={`${cell.job_family}-${cell.level}-${grp.demographic_group}`}
                    >
                      <td className="px-3 py-2 font-medium text-[#141414]">
                        {cell.job_family}
                      </td>
                      <td className="px-3 py-2 text-[#141414]">{cell.level}</td>
                      <td className="px-3 py-2 text-[#141414]">
                        {grp.demographic_group}
                      </td>
                      <td className="px-3 py-2 font-mono text-[#141414]">
                        {grp.comp_sample_count}
                      </td>
                      <td className="px-3 py-2 font-mono text-[#141414]">
                        {formatCurrency(grp.mean_total_compensation)}
                      </td>
                      <td className="px-3 py-2 font-mono text-[#141414]">
                        {grp.is_reference
                          ? "Reference"
                          : formatGapPct(grp.mean_total_gap_pct)}
                      </td>
                      <td className="px-3 py-2">
                        {grp.is_suppressed ? (
                          <StatusBadge variant="warning" label="Suppressed" />
                        ) : grp.is_reference ? (
                          <StatusBadge variant="navy" label="Reference" />
                        ) : (
                          <StatusBadge variant="ok" label="Eligible" />
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </section>
  );
}
