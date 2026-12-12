"use client";

import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { openTalkToClara } from "@/components/layout/TalkToClaraWidget";
import { StatusBadge } from "@/components/shared";
import { XIcon } from "@/components/shared/icons";
import type {
  PayGapAnalyticsResponse,
  RepresentationAnalyticsResponse,
  WorkforceExplainResponse,
  WorkforceIntelligenceFinding,
  WorkforceIntelligenceResponse,
} from "@/types/api";

interface WorkforceUnifiedDashboardProps {
  payGap: PayGapAnalyticsResponse;
  representation: RepresentationAnalyticsResponse;
  intelligence: WorkforceIntelligenceResponse;
  explanation: WorkforceExplainResponse | null;
  isExplaining: boolean;
  onExplain: () => void;
}

function formatCurrency(val: number | null | undefined): string {
  if (val === null || val === undefined) return "Suppressed";
  return `$${Math.round(val).toLocaleString()}`;
}

function formatPct(val: number | null | undefined): string {
  if (val === null || val === undefined) return "Suppressed";
  return `${val.toFixed(1)}%`;
}

export function WorkforceUnifiedDashboard({
  payGap,
  representation,
  intelligence,
  explanation,
  isExplaining,
  onExplain,
}: WorkforceUnifiedDashboardProps) {
  const [selectedFinding, setSelectedFinding] =
    useState<WorkforceIntelligenceFinding | null>(null);
  const [showLikeForLikeTable, setShowLikeForLikeTable] = useState(false);

  const compFinding = useMemo(
    () =>
      intelligence.findings.find(
        (f) => f.category === "compensation_difference"
      ) ?? null,
    [intelligence.findings]
  );
  const leadershipFinding = useMemo(
    () =>
      intelligence.findings.find(
        (f) =>
          f.category === "leadership_underrepresentation" ||
          f.category === "promotion_disparity"
      ) ?? null,
    [intelligence.findings]
  );
  const hiringFinding = useMemo(
    () =>
      intelligence.findings.find(
        (f) => f.category === "hiring_conversion_difference"
      ) ?? null,
    [intelligence.findings]
  );

  // Compensation chart data (Mean vs Median Total Compensation)
  const compChartData = useMemo(
    () =>
      payGap.raw_groups
        .filter((g) => !g.is_suppressed && g.mean_total_compensation !== null)
        .map((g) => ({
          group: g.demographic_group,
          Mean: Math.round(g.mean_total_compensation ?? 0),
          Median: Math.round(g.median_total_compensation ?? 0),
          headcount: g.headcount,
        })),
    [payGap.raw_groups]
  );

  // Department stacked representation data
  const deptChartData = useMemo(
    () =>
      intelligence.department_representation.map((row) => {
        const entry: Record<string, string | number> = {
          department: row.dimension_value,
        };
        row.groups.forEach((g) => {
          if (!g.is_suppressed && g.share_pct !== null) {
            entry[g.demographic_group] = Number(g.share_pct.toFixed(1));
          }
        });
        return entry;
      }),
    [intelligence.department_representation]
  );

  const deptGroupKeys = useMemo(() => {
    const keys = new Set<string>();
    intelligence.department_representation.forEach((r) =>
      r.groups.forEach((g) => {
        if (!g.is_suppressed) keys.add(g.demographic_group);
      })
    );
    return Array.from(keys);
  }, [intelligence.department_representation]);

  // Leadership progression data (IC -> Management -> Executive)
  const leadershipChartData = useMemo(
    () =>
      intelligence.management_vs_executive.map((tier) => {
        const womenGroup = tier.groups.find((g) =>
          g.demographic_group.toLowerCase().includes("women")
        );
        const menGroup = tier.groups.find((g) =>
          g.demographic_group.toLowerCase().includes("men")
        );
        return {
          tier: tier.tier_label.replace("Individual Contributor", "IC"),
          Women: womenGroup?.share_pct ?? 0,
          Men: menGroup?.share_pct ?? 0,
        };
      }),
    [intelligence.management_vs_executive]
  );

  // Promotion & Retention data
  const progressionData = useMemo(
    () =>
      representation.progression_and_retention
        .filter((p) => !p.is_suppressed)
        .map((p) => ({
          group: p.demographic_group,
          Promotion: p.promotion_rate_pct ?? 0,
          Retention: p.retention_rate_pct ?? 0,
          headcount: p.headcount,
        })),
    [representation.progression_and_retention]
  );

  // Hiring funnel conversion chart data (Stage conversion by group)
  const funnelStagesData = useMemo(() => {
    const groups = representation.hiring_funnel.filter((g) => !g.is_suppressed);
    const stages = [
      { key: "applied", label: "Applied" },
      { key: "screen", label: "Screen" },
      { key: "onsite", label: "Onsite" },
      { key: "offer", label: "Offer" },
      { key: "hired", label: "Hired" },
    ] as const;

    return stages.map((st) => {
      const row: Record<string, string | number> = { stage: st.label };
      groups.forEach((g) => {
        const base = g.applied_count || 1;
        const count =
          st.key === "applied"
            ? g.applied_count
            : st.key === "screen"
              ? g.screen_count
              : st.key === "onsite"
                ? g.onsite_count
                : st.key === "offer"
                  ? g.offer_count
                  : g.hired_count;
        row[g.demographic_group] = Number(((count / base) * 100).toFixed(1));
      });
      return row;
    });
  }, [representation.hiring_funnel]);

  const funnelGroupKeys = useMemo(
    () =>
      representation.hiring_funnel
        .filter((g) => !g.is_suppressed)
        .map((g) => g.demographic_group),
    [representation.hiring_funnel]
  );

  const highCount = intelligence.finding_counts_by_severity.high ?? 0;

  return (
    <div className="space-y-6">
      {/* 1. Interactive Gap Cards */}
      <section aria-label="Key Equity Gap Signals">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#EF6131]">
              Priority Disparity Signals
            </p>
            <h2 className="text-lg font-bold tracking-tight text-[#141414]">
              Interactive Gap Cards
            </h2>
          </div>
          <span className="text-xs text-[#7A7A7A]">
            Min cohort threshold: {payGap.min_cohort_size} · Descriptive metrics only
          </span>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* Compensation Gap Card */}
          <article className="flex flex-col justify-between rounded-[20px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_12px_30px_-10px_rgba(20,20,20,0.08)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#141414]">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A7A7A]">
                    Compensation Gap
                  </p>
                  <p className="mt-1 text-2xl font-bold text-[#141414]">
                    {compFinding?.metric_value ??
                      (payGap.weighted_like_for_like_gaps[0]?.weighted_mean_total_gap_pct !== null &&
                      payGap.weighted_like_for_like_gaps[0]?.weighted_mean_total_gap_pct !== undefined
                        ? `${payGap.weighted_like_for_like_gaps[0].weighted_mean_total_gap_pct.toFixed(1)}%`
                        : "Within Parity")}
                  </p>
                </div>
                <StatusBadge
                  variant={
                    compFinding?.severity === "high"
                      ? "orange"
                      : compFinding
                        ? "black"
                        : "neutral"
                  }
                  label={compFinding ? compFinding.severity.toUpperCase() : "MONITORED"}
                  showDot
                />
              </div>

              <div className="mt-3 h-24 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={compChartData}
                    layout="vertical"
                    margin={{ top: 0, right: 8, left: 0, bottom: 0 }}
                  >
                    <XAxis type="number" hide />
                    <YAxis
                      type="category"
                      dataKey="group"
                      width={60}
                      tick={{ fontSize: 10, fill: "#141414" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      formatter={(value) => formatCurrency(Number(value))}
                      contentStyle={{ fontSize: 11, borderRadius: 10 }}
                    />
                    <Bar dataKey="Mean" fill="#141414" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-[#E7E7E7] pt-3">
              <span className="text-[11px] text-[#7A7A7A]">
                {payGap.data_coverage.reported_count} reported employees
              </span>
              {compFinding ? (
                <button
                  type="button"
                  onClick={() => setSelectedFinding(compFinding)}
                  className="rounded-full bg-[#141414] px-3 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#EF6131]"
                >
                  Explore Finding
                </button>
              ) : null}
            </div>
          </article>

          {/* Leadership Gap Card */}
          <article className="flex flex-col justify-between rounded-[20px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_12px_30px_-10px_rgba(20,20,20,0.08)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#141414]">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A7A7A]">
                    Leadership Gap
                  </p>
                  <p className="mt-1 text-2xl font-bold text-[#141414]">
                    {leadershipFinding?.metric_value ??
                      `${representation.leadership_summary.leadership_share_of_workforce_pct.toFixed(1)}% Workforce`}
                  </p>
                </div>
                <StatusBadge
                  variant={
                    leadershipFinding?.severity === "high"
                      ? "orange"
                      : leadershipFinding
                        ? "black"
                        : "neutral"
                  }
                  label={
                    leadershipFinding
                      ? leadershipFinding.severity.toUpperCase()
                      : "MONITORED"
                  }
                  showDot
                />
              </div>

              <div className="mt-3 h-24 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={leadershipChartData}
                    margin={{ top: 4, right: 4, left: -24, bottom: 0 }}
                  >
                    <XAxis
                      dataKey="tier"
                      tick={{ fontSize: 10, fill: "#7A7A7A" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tick={{ fontSize: 10, fill: "#7A7A7A" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      formatter={(val) => `${Number(val).toFixed(1)}%`}
                      contentStyle={{ fontSize: 11, borderRadius: 10 }}
                    />
                    <Bar dataKey="Women" fill="#EF6131" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="Men" fill="#141414" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-[#E7E7E7] pt-3">
              <span className="text-[11px] text-[#7A7A7A]">
                {representation.leadership_summary.reported_leadership_headcount} leadership records
              </span>
              {leadershipFinding ? (
                <button
                  type="button"
                  onClick={() => setSelectedFinding(leadershipFinding)}
                  className="rounded-full bg-[#141414] px-3 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#EF6131]"
                >
                  Explore Finding
                </button>
              ) : null}
            </div>
          </article>

          {/* Hiring Gap Card */}
          <article className="flex flex-col justify-between rounded-[20px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_12px_30px_-10px_rgba(20,20,20,0.08)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#141414]">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A7A7A]">
                    Hiring Funnel Gap
                  </p>
                  <p className="mt-1 text-2xl font-bold text-[#141414]">
                    {hiringFinding?.metric_value ??
                      `${representation.funnel_coverage.reported_count} Applicants`}
                  </p>
                </div>
                <StatusBadge
                  variant={
                    hiringFinding?.severity === "high"
                      ? "orange"
                      : hiringFinding
                        ? "black"
                        : "neutral"
                  }
                  label={
                    hiringFinding
                      ? hiringFinding.severity.toUpperCase()
                      : "MONITORED"
                  }
                  showDot
                />
              </div>

              <div className="mt-3 h-24 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={funnelStagesData}
                    margin={{ top: 4, right: 4, left: -24, bottom: 0 }}
                  >
                    <XAxis
                      dataKey="stage"
                      tick={{ fontSize: 10, fill: "#7A7A7A" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tick={{ fontSize: 10, fill: "#7A7A7A" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      formatter={(val) => `${Number(val).toFixed(1)}%`}
                      contentStyle={{ fontSize: 11, borderRadius: 10 }}
                    />
                    {funnelGroupKeys.slice(0, 2).map((key, idx) => (
                      <Area
                        key={key}
                        type="monotone"
                        dataKey={key}
                        stroke={idx === 0 ? "#141414" : "#EF6131"}
                        fill={idx === 0 ? "#141414" : "#EF6131"}
                        fillOpacity={0.12}
                        strokeWidth={2}
                      />
                    ))}
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-[#E7E7E7] pt-3">
              <span className="text-[11px] text-[#7A7A7A]">
                {representation.funnel_coverage.reported_count} funnel records
              </span>
              {hiringFinding ? (
                <button
                  type="button"
                  onClick={() => setSelectedFinding(hiringFinding)}
                  className="rounded-full bg-[#141414] px-3 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#EF6131]"
                >
                  Explore Finding
                </button>
              ) : null}
            </div>
          </article>
        </div>
      </section>

      {/* 2. Unified 4-Domain Visual Analytics Grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Compensation Section */}
        <section className="rounded-[20px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_12px_30px_-10px_rgba(20,20,20,0.08)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E7E7] pb-3">
            <div>
              <h3 className="text-sm font-bold text-[#141414]">
                Compensation Analysis
              </h3>
              <p className="text-xs text-[#7A7A7A]">
                Mean vs. median total compensation &amp; like-for-like cohort parity
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowLikeForLikeTable((prev) => !prev)}
              className="rounded-full border border-[#E7E7E7] bg-[#F6F6F6] px-3 py-1 text-[11px] font-semibold text-[#141414] hover:border-[#141414]"
            >
              {showLikeForLikeTable
                ? "Hide Like-for-Like Table"
                : `View Like-for-Like Cells (${payGap.like_for_like_cells.length})`}
            </button>
          </div>

          <div className="mt-4 h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={compChartData}
                margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E7E7" />
                <XAxis
                  dataKey="group"
                  tick={{ fontSize: 11, fill: "#141414" }}
                  axisLine={{ stroke: "#E7E7E7" }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v) => `$${Math.round(Number(v) / 1000)}k`}
                  tick={{ fontSize: 11, fill: "#7A7A7A" }}
                  axisLine={{ stroke: "#E7E7E7" }}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(v) => formatCurrency(Number(v))}
                  contentStyle={{ fontSize: 12, borderRadius: 12 }}
                />
                <Bar dataKey="Mean" fill="#141414" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Median" fill="#EF6131" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {showLikeForLikeTable ? (
            <div className="mt-4 max-h-56 overflow-auto rounded-xl border border-[#E7E7E7]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F6F6F6] text-[10px] font-semibold uppercase text-[#7A7A7A]">
                  <tr>
                    <th className="px-3 py-2">Job Family · Level</th>
                    <th className="px-3 py-2">Group</th>
                    <th className="px-3 py-2">Mean Pay</th>
                    <th className="px-3 py-2">Gap %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E7E7]">
                  {payGap.like_for_like_cells.flatMap((cell) =>
                    cell.groups.map((grp) => (
                      <tr key={`${cell.job_family}-${cell.level}-${grp.demographic_group}`}>
                        <td className="px-3 py-2 font-medium text-[#141414]">
                          {cell.job_family} · {cell.level}
                        </td>
                        <td className="px-3 py-2 text-[#7A7A7A]">
                          {grp.demographic_group} (n={grp.comp_sample_count})
                        </td>
                        <td className="px-3 py-2 text-[#141414]">
                          {grp.is_suppressed
                            ? "Suppressed"
                            : formatCurrency(grp.mean_total_compensation)}
                        </td>
                        <td className="px-3 py-2 font-semibold text-[#EF6131]">
                          {grp.is_suppressed
                            ? "Suppressed"
                            : formatPct(grp.mean_total_gap_pct)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : null}
        </section>

        {/* Representation Section */}
        <section className="rounded-[20px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_12px_30px_-10px_rgba(20,20,20,0.08)]">
          <div className="border-b border-[#E7E7E7] pb-3">
            <h3 className="text-sm font-bold text-[#141414]">
              Department Representation
            </h3>
            <p className="text-xs text-[#7A7A7A]">
              Stacked share of voluntarily reported groups across departments
            </p>
          </div>

          <div className="mt-4 h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={deptChartData}
                margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E7E7" />
                <XAxis
                  dataKey="department"
                  tick={{ fontSize: 11, fill: "#141414" }}
                  axisLine={{ stroke: "#E7E7E7" }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 11, fill: "#7A7A7A" }}
                  axisLine={{ stroke: "#E7E7E7" }}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(v) => `${Number(v).toFixed(1)}%`}
                  contentStyle={{ fontSize: 12, borderRadius: 12 }}
                />
                {deptGroupKeys.map((key, idx) => (
                  <Bar
                    key={key}
                    dataKey={key}
                    stackId="dept"
                    fill={
                      idx === 0
                        ? "#141414"
                        : idx === 1
                          ? "#EF6131"
                          : "#A3A3A3"
                    }
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Progression & Leadership Section */}
        <section className="rounded-[20px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_12px_30px_-10px_rgba(20,20,20,0.08)]">
          <div className="border-b border-[#E7E7E7] pb-3">
            <h3 className="text-sm font-bold text-[#141414]">
              Progression &amp; Retention Rates
            </h3>
            <p className="text-xs text-[#7A7A7A]">
              Annual promotion and retention rates across reported cohorts
            </p>
          </div>

          <div className="mt-4 space-y-4">
            {progressionData.map((row) => (
              <div
                key={row.group}
                className="rounded-xl border border-[#E7E7E7] bg-[#F6F6F6] p-3.5"
              >
                <div className="flex items-center justify-between text-xs font-semibold text-[#141414]">
                  <span>
                    {row.group}{" "}
                    <span className="font-normal text-[#7A7A7A]">
                      (n={row.headcount})
                    </span>
                  </span>
                  <span className="text-[#EF6131]">
                    Promotion {row.Promotion.toFixed(1)}% · Retention{" "}
                    {row.Retention.toFixed(1)}%
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-3">
                  <div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#E7E7E7]">
                      <div
                        className="h-full rounded-full bg-[#EF6131]"
                        style={{ width: `${Math.min(100, row.Promotion * 3)}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#E7E7E7]">
                      <div
                        className="h-full rounded-full bg-[#141414]"
                        style={{ width: `${Math.min(100, row.Retention)}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Hiring Funnel Section */}
        <section className="rounded-[20px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_12px_30px_-10px_rgba(20,20,20,0.08)]">
          <div className="border-b border-[#E7E7E7] pb-3">
            <h3 className="text-sm font-bold text-[#141414]">
              Hiring Conversion Funnel
            </h3>
            <p className="text-xs text-[#7A7A7A]">
              Stage-by-stage progression from application through offer &amp; hire
            </p>
          </div>

          <div className="mt-4 h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={funnelStagesData}
                margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E7E7" />
                <XAxis
                  dataKey="stage"
                  tick={{ fontSize: 11, fill: "#141414" }}
                  axisLine={{ stroke: "#E7E7E7" }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 11, fill: "#7A7A7A" }}
                  axisLine={{ stroke: "#E7E7E7" }}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(v) => `${Number(v).toFixed(1)}%`}
                  contentStyle={{ fontSize: 12, borderRadius: 12 }}
                />
                {funnelGroupKeys.map((key, idx) => (
                  <Area
                    key={key}
                    type="monotone"
                    dataKey={key}
                    stroke={
                      idx === 0
                        ? "#141414"
                        : idx === 1
                          ? "#EF6131"
                          : "#7A7A7A"
                    }
                    fill={
                      idx === 0
                        ? "#141414"
                        : idx === 1
                          ? "#EF6131"
                          : "#7A7A7A"
                    }
                    fillOpacity={0.1}
                    strokeWidth={2}
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* 3. ONE Prominent Clara Workforce Intelligence Card */}
      <section
        aria-label="Clara Workforce Intelligence"
        className="rounded-[20px] border border-[#141414] bg-[#141414] p-6 text-white shadow-[0_18px_40px_-14px_rgba(20,20,20,0.45)]"
      >
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-3 lg:max-w-3xl">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="rounded-full bg-[#EF6131] px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-white">
                Clara Workforce Intelligence
              </span>
              <span className="rounded-full border border-white/20 px-3 py-1 text-[11px] font-medium text-white/90">
                {intelligence.findings.length} Findings Requiring Investigation
                {highCount > 0 ? ` (${highCount} High)` : ""}
              </span>
            </div>

            <h2 className="text-xl font-bold tracking-tight text-white">
              Executive Disparity Summary
            </h2>

            <p className="text-xs leading-6 text-white/85">
              {explanation?.summary ??
                `Deterministic cohort analysis surfaced ${intelligence.findings.length} workforce disparities across compensation, leadership progression, and hiring conversion. All metrics are descriptive and subject to minimum cohort suppression (n ≥ ${payGap.min_cohort_size}).`}
            </p>

            {intelligence.findings.length > 0 ? (
              <div className="flex flex-wrap gap-2 pt-1">
                {intelligence.findings.slice(0, 4).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSelectedFinding(f)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-medium text-white transition-colors hover:border-[#EF6131] hover:bg-[#EF6131]"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-[#EF6131]" />
                    <span>
                      {f.title}: {f.metric_value}
                    </span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={isExplaining}
              onClick={onExplain}
              className="rounded-full border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:border-white hover:bg-white/20 disabled:opacity-50"
            >
              {isExplaining ? "Generating Summary..." : "Refresh AI Summary"}
            </button>
            <button
              type="button"
              onClick={() =>
                openTalkToClara({
                  question:
                    "Summarize the key compensation, leadership, and hiring disparities in the current workforce analytics and what HR should investigate.",
                  autoSend: true,
                })
              }
              className="rounded-full bg-[#EF6131] px-5 py-2.5 text-xs font-semibold text-white shadow-[0_10px_24px_-8px_rgba(239,97,49,0.75)] transition-all hover:-translate-y-0.5 hover:bg-white hover:text-[#141414]"
            >
              Discuss with Clara
            </button>
          </div>
        </div>
      </section>

      {/* 4. Explore Finding Modal */}
      {selectedFinding ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="explore-finding-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-[20px] border border-[#E7E7E7] bg-[#FFFFFF] shadow-[0_24px_60px_-16px_rgba(20,20,20,0.3)]">
            <div className="flex items-center justify-between border-b border-[#E7E7E7] bg-[#141414] px-6 py-4 text-white">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#EF6131]">
                  {selectedFinding.severity.toUpperCase()} ·{" "}
                  {selectedFinding.category.replace(/_/g, " ")}
                </p>
                <h3
                  id="explore-finding-title"
                  className="mt-0.5 text-base font-bold"
                >
                  {selectedFinding.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFinding(null)}
                aria-label="Close finding detail"
                className="rounded-full border border-white/20 p-1.5 text-white hover:border-[#EF6131]"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-6 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-[#E7E7E7] bg-[#F6F6F6] p-3">
                  <p className="text-[10px] font-semibold uppercase text-[#7A7A7A]">
                    Calculated Metric
                  </p>
                  <p className="mt-1 text-base font-bold text-[#EF6131]">
                    {selectedFinding.metric_value}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E7E7E7] bg-[#F6F6F6] p-3">
                  <p className="text-[10px] font-semibold uppercase text-[#7A7A7A]">
                    Affected Cohort &amp; Sample Size
                  </p>
                  <p className="mt-1 font-semibold text-[#141414]">
                    {selectedFinding.affected_cohort} (n={selectedFinding.sample_size})
                  </p>
                </div>
              </div>

              <div>
                <p className="text-[11px] font-semibold uppercase text-[#7A7A7A]">
                  Supporting Evidence &amp; Calculation Basis
                </p>
                <ul className="mt-1.5 space-y-1.5">
                  {selectedFinding.evidence.map((ev, idx) => (
                    <li
                      key={idx}
                      className="rounded-lg border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-2 text-[#141414]"
                    >
                      {ev}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-[#EF6131]/30 bg-[#FFF5F2] p-3.5">
                <p className="text-[11px] font-semibold uppercase text-[#EF6131]">
                  Recommended HR Investigation
                </p>
                <p className="mt-1 leading-5 text-[#141414]">
                  {selectedFinding.recommended_investigation}
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[#E7E7E7] pt-3">
                <button
                  type="button"
                  onClick={() => setSelectedFinding(null)}
                  className="rounded-full border border-[#E7E7E7] px-4 py-1.5 font-semibold text-[#141414] hover:border-[#141414]"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const f = selectedFinding;
                    setSelectedFinding(null);
                    openTalkToClara({
                      question: `Explain the "${f.title}" finding (${f.metric_value}, cohort ${f.affected_cohort}, n=${f.sample_size}) and what HR should investigate without inferring causation.`,
                      autoSend: true,
                    });
                  }}
                  className="rounded-full bg-[#141414] px-4 py-1.5 font-semibold text-white hover:bg-[#EF6131]"
                >
                  Ask Clara About This Gap
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
