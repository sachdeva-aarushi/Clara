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
import type {
  ManagementVsExecutiveRow,
  RepresentationAnalyticsResponse,
} from "@/types/api";

interface WorkforceLeadershipTabProps {
  representation: RepresentationAnalyticsResponse;
  managementVsExecutive: ManagementVsExecutiveRow[];
}

export function WorkforceLeadershipTab({
  representation,
  managementVsExecutive,
}: WorkforceLeadershipTabProps) {
  const tierChartData = managementVsExecutive.map((tier) => {
    const women = tier.groups.find(
      (g) => g.demographic_group === "Women" && !g.is_suppressed
    );
    const men = tier.groups.find(
      (g) => g.demographic_group === "Men" && !g.is_suppressed
    );
    return {
      tier: tier.tier_label.replace("Individual Contributors ", "IC "),
      Women: women?.share_pct ?? 0,
      Men: men?.share_pct ?? 0,
      total: tier.total_headcount,
    };
  });

  const progressionData = representation.progression_and_retention
    .filter((p) => !p.is_suppressed)
    .map((p) => ({
      group: p.demographic_group,
      promotion: p.promotion_rate_pct ?? 0,
      retention: p.retention_rate_pct ?? 0,
    }));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Management vs Executive Representation */}
        <section className="rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08)] transition-all duration-200">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-sans text-lg font-normal text-[#141414]">
                Management &amp; Executive Representation
              </h2>
              <p className="mt-0.5 text-xs text-[#7A7A7A]">
                Comparing Individual Contributors (L3–L5), Management (L6), and Executive Leadership (L7+)
              </p>
            </div>
            <StatusBadge
              variant="navy"
              label={`${representation.leadership_summary.leadership_share_of_workforce_pct}% leadership`}
            />
          </div>

          <div className="mt-4 h-60 w-full">
            {tierChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart
                  data={tierChartData}
                  margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7E7E7" />
                  <XAxis
                    dataKey="tier"
                    tick={{ fill: "#7A7A7A", fontSize: 11 }}
                    axisLine={{ stroke: "#E7E7E7" }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fill: "#7A7A7A", fontSize: 11 }}
                    axisLine={{ stroke: "#E7E7E7" }}
                    tickLine={false}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip
                    formatter={(val) => `${Number(val).toFixed(1)}%`}
                    contentStyle={{
                      borderRadius: "6px",
                      borderColor: "#E7E7E7",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Bar dataKey="Women" stackId="tier" fill="#EF6131" maxBarSize={48} />
                  <Bar dataKey="Men" stackId="tier" fill="#141414" maxBarSize={48} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded border border-dashed border-[#E7E7E7] bg-[#F6F6F6] text-xs text-[#7A7A7A]">
                No leadership tier data matches the current filters.
              </div>
            )}
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E7E7E7] bg-[#F6F6F6] text-[11px] font-semibold tracking-wide text-[#7A7A7A] uppercase">
                  <th className="px-3 py-2">Tier</th>
                  <th className="px-3 py-2 text-right">Total n</th>
                  <th className="px-3 py-2">Reported Breakdown</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E7E7]">
                {managementVsExecutive.map((tier) => (
                  <tr key={tier.tier_key}>
                    <td className="px-3 py-2.5 font-medium text-[#141414]">
                      {tier.tier_label}
                    </td>
                    <td className="px-3 py-2.5 text-right text-[#7A7A7A]">
                      {tier.total_headcount}
                    </td>
                    <td className="px-3 py-2.5 text-[#141414]">
                      {tier.groups.map((g) => (
                        <span key={g.demographic_group} className="mr-3 inline-block">
                          {g.demographic_group}:{" "}
                          {g.is_suppressed
                            ? "Suppressed"
                            : `${g.headcount} (${g.share_pct?.toFixed(1)}%)`}
                        </span>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Promotion & Retention Patterns */}
        <section className="rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08)] transition-all duration-200">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-sans text-lg font-normal text-[#141414]">
                Promotion &amp; Retention Rates
              </h2>
              <p className="mt-0.5 text-xs text-[#7A7A7A]">
                Period promotion and retention percentages across reported demographic cohorts
              </p>
            </div>
            <StatusBadge
              variant="teal"
              label={`Min cohort ${representation.min_cohort_size}`}
            />
          </div>

          <div className="mt-4 h-60 w-full">
            {progressionData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart
                  data={progressionData}
                  margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7E7E7" />
                  <XAxis
                    dataKey="group"
                    tick={{ fill: "#7A7A7A", fontSize: 12 }}
                    axisLine={{ stroke: "#E7E7E7" }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fill: "#7A7A7A", fontSize: 12 }}
                    axisLine={{ stroke: "#E7E7E7" }}
                    tickLine={false}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip
                    formatter={(val) => `${Number(val).toFixed(1)}%`}
                    contentStyle={{
                      borderRadius: "6px",
                      borderColor: "#E7E7E7",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Bar
                    dataKey="promotion"
                    name="Promotion Rate %"
                    fill="#EF6131"
                    maxBarSize={40}
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="retention"
                    name="Retention Rate %"
                    fill="#141414"
                    maxBarSize={40}
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded border border-dashed border-[#E7E7E7] bg-[#F6F6F6] text-xs text-[#7A7A7A]">
                No unsuppressed cohorts available for promotion/retention rates.
              </div>
            )}
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E7E7E7] bg-[#F6F6F6] text-[11px] font-semibold tracking-wide text-[#7A7A7A] uppercase">
                  <th className="px-3 py-2">Group</th>
                  <th className="px-3 py-2 text-right">n</th>
                  <th className="px-3 py-2 text-right">Promoted</th>
                  <th className="px-3 py-2 text-right">Promo Rate</th>
                  <th className="px-3 py-2 text-right">Retention</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E7E7]">
                {representation.progression_and_retention.map((row) => (
                  <tr key={row.demographic_group}>
                    <td className="px-3 py-2.5 font-medium text-[#141414]">
                      {row.demographic_group}
                    </td>
                    <td className="px-3 py-2.5 text-right text-[#7A7A7A]">
                      {row.headcount}
                    </td>
                    <td className="px-3 py-2.5 text-right text-[#141414]">
                      {row.is_suppressed ? "Suppressed" : row.promoted_count}
                    </td>
                    <td className="px-3 py-2.5 text-right font-medium text-[#EF6131]">
                      {row.is_suppressed || row.promotion_rate_pct === null
                        ? "Suppressed"
                        : `${row.promotion_rate_pct.toFixed(1)}%`}
                    </td>
                    <td className="px-3 py-2.5 text-right text-[#141414]">
                      {row.is_suppressed || row.retention_rate_pct === null
                        ? "Suppressed"
                        : `${row.retention_rate_pct.toFixed(1)}%`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
