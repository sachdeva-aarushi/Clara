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
        <section className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-5 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-serif text-lg font-normal text-[#0F172A]">
                Management &amp; Executive Representation
              </h2>
              <p className="mt-0.5 text-xs text-[#526987]">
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
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis
                    dataKey="tier"
                    tick={{ fill: "#526987", fontSize: 11 }}
                    axisLine={{ stroke: "#CBD5E1" }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fill: "#526987", fontSize: 11 }}
                    axisLine={{ stroke: "#CBD5E1" }}
                    tickLine={false}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip
                    formatter={(val) => `${Number(val).toFixed(1)}%`}
                    contentStyle={{
                      borderRadius: "6px",
                      borderColor: "#CBD5E1",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Bar dataKey="Women" stackId="tier" fill="#0F766E" maxBarSize={48} />
                  <Bar dataKey="Men" stackId="tier" fill="#183B63" maxBarSize={48} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded border border-dashed border-[#CBD5E1] bg-[#F8FAFC] text-xs text-[#526987]">
                No leadership tier data matches the current filters.
              </div>
            )}
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#CBD5E1] bg-[#F8FAFC] text-[11px] font-semibold tracking-wide text-[#526987] uppercase">
                  <th className="px-3 py-2">Tier</th>
                  <th className="px-3 py-2 text-right">Total n</th>
                  <th className="px-3 py-2">Reported Breakdown</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {managementVsExecutive.map((tier) => (
                  <tr key={tier.tier_key}>
                    <td className="px-3 py-2.5 font-medium text-[#0F172A]">
                      {tier.tier_label}
                    </td>
                    <td className="px-3 py-2.5 text-right text-[#526987]">
                      {tier.total_headcount}
                    </td>
                    <td className="px-3 py-2.5 text-[#0F172A]">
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
        <section className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-5 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-serif text-lg font-normal text-[#0F172A]">
                Promotion &amp; Retention Rates
              </h2>
              <p className="mt-0.5 text-xs text-[#526987]">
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
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis
                    dataKey="group"
                    tick={{ fill: "#526987", fontSize: 12 }}
                    axisLine={{ stroke: "#CBD5E1" }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fill: "#526987", fontSize: 12 }}
                    axisLine={{ stroke: "#CBD5E1" }}
                    tickLine={false}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip
                    formatter={(val) => `${Number(val).toFixed(1)}%`}
                    contentStyle={{
                      borderRadius: "6px",
                      borderColor: "#CBD5E1",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Bar
                    dataKey="promotion"
                    name="Promotion Rate %"
                    fill="#0F766E"
                    maxBarSize={40}
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="retention"
                    name="Retention Rate %"
                    fill="#183B63"
                    maxBarSize={40}
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded border border-dashed border-[#CBD5E1] bg-[#F8FAFC] text-xs text-[#526987]">
                No unsuppressed cohorts available for promotion/retention rates.
              </div>
            )}
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#CBD5E1] bg-[#F8FAFC] text-[11px] font-semibold tracking-wide text-[#526987] uppercase">
                  <th className="px-3 py-2">Group</th>
                  <th className="px-3 py-2 text-right">n</th>
                  <th className="px-3 py-2 text-right">Promoted</th>
                  <th className="px-3 py-2 text-right">Promo Rate</th>
                  <th className="px-3 py-2 text-right">Retention</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {representation.progression_and_retention.map((row) => (
                  <tr key={row.demographic_group}>
                    <td className="px-3 py-2.5 font-medium text-[#0F172A]">
                      {row.demographic_group}
                    </td>
                    <td className="px-3 py-2.5 text-right text-[#526987]">
                      {row.headcount}
                    </td>
                    <td className="px-3 py-2.5 text-right text-[#0F172A]">
                      {row.is_suppressed ? "Suppressed" : row.promoted_count}
                    </td>
                    <td className="px-3 py-2.5 text-right font-medium text-[#0F766E]">
                      {row.is_suppressed || row.promotion_rate_pct === null
                        ? "Suppressed"
                        : `${row.promotion_rate_pct.toFixed(1)}%`}
                    </td>
                    <td className="px-3 py-2.5 text-right text-[#0F172A]">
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
