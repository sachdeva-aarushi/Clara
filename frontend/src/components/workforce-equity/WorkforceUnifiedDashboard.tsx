"use client";

import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { openTalkToClara } from "@/components/layout/TalkToClaraWidget";
import type {
  ExpandedWorkforceFinding,
  FullWorkforceIntelligenceResponse,
  PayGapAnalyticsResponse,
  RepresentationAnalyticsResponse,
  WorkforceExplainResponse,
  WorkforceIntelligenceResponse,
} from "@/types/api";

export interface WorkforceFilterSelection {
  period: string;
  department: string;
  jobFamily: string;
  level: string;
  location: string;
}

interface WorkforceUnifiedDashboardProps {
  payGap: PayGapAnalyticsResponse;
  representation: RepresentationAnalyticsResponse;
  intelligence: WorkforceIntelligenceResponse;
  fullIntel: FullWorkforceIntelligenceResponse | null;
  filters: WorkforceFilterSelection;
  onFilterChange: (next: WorkforceFilterSelection) => void;
  explanation: WorkforceExplainResponse | null;
  isExplaining: boolean;
  onExplain: () => void;
}

function formatCurrency(val: number | null | undefined): string {
  if (val === null || val === undefined) return "Suppressed";
  return `$${Math.round(val).toLocaleString()}`;
}

function formatPct(val: number | null | undefined, signed = false): string {
  if (val === null || val === undefined) return "Unavailable";
  if (signed) {
    return `${val >= 0 ? "+" : ""}${val.toFixed(1)}%`;
  }
  return `${val.toFixed(1)}%`;
}

function formatPp(val: number | null | undefined): string {
  if (val === null || val === undefined) return "Unavailable";
  return `${val >= 0 ? "+" : ""}${val.toFixed(1)} pp`;
}

export function WorkforceUnifiedDashboard({
  payGap,
  representation,
  intelligence,
  fullIntel,
  filters,
  explanation,
  isExplaining,
  onExplain,
}: WorkforceUnifiedDashboardProps) {
  const [showLikeForLikeTable, setShowLikeForLikeTable] = useState(false);

  const compChartData = useMemo(() => {
    const groups = fullIntel?.compensation_intelligence.overall_by_gender ?? payGap.raw_groups;
    return groups
      .filter((g) => !g.is_suppressed && g.mean_total_compensation !== null)
      .map((g) => ({
        group: g.demographic_group,
        Mean: Math.round(g.mean_total_compensation ?? 0),
        Median: Math.round(g.median_total_compensation ?? 0),
        headcount: g.headcount,
      }));
  }, [fullIntel, payGap.raw_groups]);

  const variableCompData = useMemo(() => {
    const items = fullIntel?.compensation_intelligence.variable_compensation ?? [];
    return items
      .filter((v) => !v.is_suppressed)
      .map((v) => ({
        group: v.demographic_group,
        Base: Math.round(v.mean_base_salary ?? 0),
        Bonus: Math.round(v.mean_bonus ?? 0),
        Equity: Math.round(v.mean_equity ?? 0),
        compaRatio: v.mean_compa_ratio,
      }));
  }, [fullIntel]);

  const pipelineChartData = useMemo(() => {
    const stages = fullIntel?.leadership_representation.pipeline_stages ?? [];
    return stages.map((s) => ({
      stage: s.stage_label,
      Women: s.is_suppressed ? 0 : Number((s.women_share_pct ?? 0).toFixed(1)),
      Men: s.is_suppressed ? 0 : Number((s.men_share_pct ?? 0).toFixed(1)),
      headcount: s.total_headcount,
      suppressed: s.is_suppressed,
    }));
  }, [fullIntel]);

  const funnelChartData = useMemo(() => {
    const funnel = fullIntel?.hiring_funnel ?? representation.hiring_funnel;
    return funnel
      .filter((f) => !f.is_suppressed)
      .map((f) => ({
        group: f.demographic_group,
        Screen: Number((f.applied_to_screen_pct ?? 0).toFixed(1)),
        Onsite: Number((f.screen_to_onsite_pct ?? 0).toFixed(1)),
        Offer: Number((f.onsite_to_offer_pct ?? 0).toFixed(1)),
        Hire: Number((f.offer_to_hired_pct ?? 0).toFixed(1)),
      }));
  }, [fullIntel, representation.hiring_funnel]);

  const historicalSeries = useMemo(
    () => (fullIntel?.historical_trends.series ?? []).filter((p) => !p.is_suppressed),
    [fullIntel]
  );

  const findings: ExpandedWorkforceFinding[] = useMemo(() => {
    if (fullIntel?.findings) return fullIntel.findings;
    return intelligence.findings.map((f) => ({
      id: f.id,
      category: f.category,
      title: f.title,
      severity: f.severity,
      affected_cohort: f.affected_cohort,
      actual_metric: f.metric_value,
      baseline: "Comparable peer baseline",
      sample_size: f.sample_size,
      evidence: f.evidence,
      recommended_investigation: f.recommended_investigation,
      section_anchor: f.section_tab,
    }));
  }, [fullIntel, intelligence.findings]);

  const kpis = fullIntel?.kpis;

  return (
    <div className="space-y-6 pb-8">
      {/* 7 Prominent Black KPI Cards */}
      <section className="grid grid-cols-2 gap-4 md:grid-cols-4 xl:grid-cols-7">
        <div className="rounded-[16px] bg-[#141414] p-4 text-white shadow-[0_10px_24px_rgba(20,20,20,0.14)] transition duration-200 hover:-translate-y-0.5">
          <p className="text-[11px] uppercase tracking-wider text-white/70">Total Workforce</p>
          <p className="mt-2 text-2xl font-semibold">{kpis?.total_workforce ?? payGap.data_coverage.total_records}</p>
          <p className="mt-1 text-[11px] text-white/60">Matched employees</p>
        </div>

        <div className="rounded-[16px] bg-[#141414] p-4 text-white shadow-[0_10px_24px_rgba(20,20,20,0.14)] transition duration-200 hover:-translate-y-0.5">
          <p className="text-[11px] uppercase tracking-wider text-white/70">Women&apos;s Rep.</p>
          <p className="mt-2 text-2xl font-semibold text-white">
            {formatPct(kpis?.womens_representation_pct)}
          </p>
          <p className="mt-1 text-[11px] text-white/60">Overall share</p>
        </div>

        <div className="rounded-[16px] bg-[#141414] p-4 text-white shadow-[0_10px_24px_rgba(20,20,20,0.14)] transition duration-200 hover:-translate-y-0.5">
          <p className="text-[11px] uppercase tracking-wider text-white/70">Leadership Rep.</p>
          <p className="mt-2 text-2xl font-semibold text-white">
            {formatPct(
              kpis?.leadership_representation_pct ??
                representation.leadership_summary.groups.find((g) => g.demographic_group === "Women")?.share_of_reported_pct
            )}
          </p>
          <p className="mt-1 text-[11px] text-white/60">Women in Manager+</p>
        </div>

        <div className="rounded-[16px] bg-[#141414] p-4 text-white shadow-[0_10px_24px_rgba(20,20,20,0.14)] transition duration-200 hover:-translate-y-0.5">
          <p className="text-[11px] uppercase tracking-wider text-white/70">Raw Pay Gap</p>
          <p className="mt-2 text-2xl font-semibold text-white">
            {formatPct(kpis?.raw_gender_pay_gap_pct, true)}
          </p>
          <p className="mt-1 text-[11px] text-white/60">Unadjusted mean diff</p>
        </div>

        <div className="rounded-[16px] bg-[#141414] p-4 text-white shadow-[0_10px_24px_rgba(20,20,20,0.14)] transition duration-200 hover:-translate-y-0.5">
          <p className="text-[11px] uppercase tracking-wider text-white/70">Adjusted Gap</p>
          <p className="mt-2 text-2xl font-semibold text-white">
            {formatPct(kpis?.adjusted_pay_gap_pct, true)}
          </p>
          <p className="mt-1 text-[11px] text-white/60">Like-for-like</p>
        </div>

        <div className="rounded-[16px] bg-[#141414] p-4 text-white shadow-[0_10px_24px_rgba(20,20,20,0.14)] transition duration-200 hover:-translate-y-0.5">
          <p className="text-[11px] uppercase tracking-wider text-white/70">Promotion Diff</p>
          <p className="mt-2 text-2xl font-semibold text-white">
            {formatPp(kpis?.promotion_rate_diff_pp)}
          </p>
          <p className="mt-1 text-[11px] text-white/60">Women vs Men rate</p>
        </div>

        <div className="rounded-[16px] bg-[#141414] p-4 text-white shadow-[0_10px_24px_rgba(20,20,20,0.14)] transition duration-200 hover:-translate-y-0.5">
          <p className="text-[11px] uppercase tracking-wider text-white/70">Open Findings</p>
          <p className="mt-2 text-2xl font-semibold">{kpis?.open_workforce_findings ?? findings.length}</p>
          <p className="mt-1 text-[11px] text-white/60">Flagged items</p>
        </div>
      </section>

      {/* SECTION 1: COMPENSATION INTELLIGENCE */}
      <section id="compensation" className="rounded-[18px] border border-[#E7E7E7] bg-white p-6 shadow-[0_6px_24px_rgba(20,20,20,0.04)]">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E7E7E7] pb-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7A7A7A]">
              01 · Compensation Intelligence
            </p>
            <h2 className="mt-1 text-lg font-semibold text-[#141414]">
              Overall, Stratified Like-for-Like & Variable Compensation
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setShowLikeForLikeTable((v) => !v)}
            className="rounded-xl border border-[#E7E7E7] bg-[#F6F6F6] px-3 py-1.5 text-xs font-medium text-[#141414] transition hover:border-[#141414]"
          >
            {showLikeForLikeTable ? "Hide Cohort Breakdown" : "Inspect Like-for-Like Cohorts"}
          </button>
        </div>

        <p className="mt-3 rounded-xl border border-[#E7E7E7] bg-[#F6F6F6] px-3.5 py-2 text-xs text-[#7A7A7A]">
          {fullIntel?.compensation_intelligence.methodology_note ??
            "Stratified like-for-like comparison compares employees within identical job family and level cells."}
        </p>

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-[#E7E7E7] bg-white p-4">
            <h3 className="text-sm font-semibold text-[#141414]">
              Mean vs Median Total Compensation by Gender
            </h3>
            <div className="mt-3 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={compChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7E7E7" />
                  <XAxis dataKey="group" tick={{ fill: "#141414", fontSize: 12 }} />
                  <YAxis tick={{ fill: "#7A7A7A", fontSize: 11 }} />
                  <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                  <Legend />
                  <Bar dataKey="Mean" fill="#141414" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Median" fill="#7A7A7A" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E7E7E7] bg-white p-4">
            <h3 className="text-sm font-semibold text-[#141414]">
              Variable Compensation Structure (Base, Bonus & Equity)
            </h3>
            <div className="mt-3 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={variableCompData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7E7E7" />
                  <XAxis dataKey="group" tick={{ fill: "#141414", fontSize: 12 }} />
                  <YAxis tick={{ fill: "#7A7A7A", fontSize: 11 }} />
                  <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                  <Legend />
                  <Bar dataKey="Base" stackId="comp" fill="#141414" />
                  <Bar dataKey="Bonus" stackId="comp" fill="#7A7A7A" />
                  <Bar dataKey="Equity" stackId="comp" fill="#7A7A7A" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Variable Comp & Compa-ratio Summary Table */}
        {(fullIntel?.compensation_intelligence.variable_compensation.length ?? 0) > 0 ? (
          <div className="mt-5 overflow-x-auto rounded-2xl border border-[#E7E7E7]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F6F6F6] text-[#7A7A7A]">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Group</th>
                  <th className="px-4 py-2.5 font-semibold">Employees</th>
                  <th className="px-4 py-2.5 font-semibold">Mean Base</th>
                  <th className="px-4 py-2.5 font-semibold">Mean Bonus</th>
                  <th className="px-4 py-2.5 font-semibold">Mean Equity</th>
                  <th className="px-4 py-2.5 font-semibold">Compa-Ratio</th>
                  <th className="px-4 py-2.5 font-semibold">Bonus Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E7E7]">
                {fullIntel?.compensation_intelligence.variable_compensation.map((row) => (
                  <tr key={row.demographic_group} className="hover:bg-[#F6F6F6]/60">
                    <td className="px-4 py-2.5 font-semibold text-[#141414]">{row.demographic_group}</td>
                    <td className="px-4 py-2.5 text-[#7A7A7A]">{row.headcount}</td>
                    <td className="px-4 py-2.5">{row.is_suppressed ? "Suppressed" : formatCurrency(row.mean_base_salary)}</td>
                    <td className="px-4 py-2.5">{row.is_suppressed ? "Suppressed" : formatCurrency(row.mean_bonus)}</td>
                    <td className="px-4 py-2.5">
                      {row.is_suppressed
                        ? "Suppressed"
                        : row.mean_equity !== null && row.mean_equity !== undefined
                          ? formatCurrency(row.mean_equity)
                          : "N/A"}
                    </td>
                    <td className="px-4 py-2.5">
                      {row.is_suppressed
                        ? "Suppressed"
                        : row.mean_compa_ratio !== null && row.mean_compa_ratio !== undefined
                          ? row.mean_compa_ratio.toFixed(2)
                          : "N/A"}
                    </td>
                    <td className="px-4 py-2.5">{row.is_suppressed ? "Suppressed" : formatPct(row.bonus_share_pct)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {showLikeForLikeTable ? (
          <div className="mt-5 overflow-x-auto rounded-2xl border border-[#E7E7E7]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#141414] text-white">
                <tr>
                  <th className="px-4 py-2.5">Job Family</th>
                  <th className="px-4 py-2.5">Level</th>
                  <th className="px-4 py-2.5">Employees</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Group Means</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E7E7]">
                {payGap.like_for_like_cells.map((cell) => (
                  <tr key={`${cell.job_family}-${cell.level}`}>
                    <td className="px-4 py-2.5 font-medium text-[#141414]">{cell.job_family}</td>
                    <td className="px-4 py-2.5 text-[#7A7A7A]">{cell.level}</td>
                    <td className="px-4 py-2.5">{cell.total_headcount}</td>
                    <td className="px-4 py-2.5">
                      {cell.groups.every((g) => g.is_suppressed) ? "Suppressed (<min cohort)" : "Active"}
                    </td>
                    <td className="px-4 py-2.5 text-[#141414]">
                      {cell.groups
                        .map((g) =>
                          g.is_suppressed
                            ? `${g.demographic_group}: Too small to display`
                            : `${g.demographic_group}: ${formatCurrency(g.mean_total_compensation)}`
                        )
                        .join(" · ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {/* Compensation Anomalies */}
        {(fullIntel?.compensation_intelligence.anomalies.length ?? 0) > 0 ? (
          <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
            {fullIntel?.compensation_intelligence.anomalies.map((anom) => (
              <div
                key={anom.id}
                className="rounded-2xl border border-[#E7E7E7] bg-[#FFFFFF] p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#7A7A7A]">{anom.cohort_label}</span>
                  <span className="rounded-full bg-[#141414] px-2.5 py-0.5 text-[11px] font-medium text-white">
                    {anom.sample_size} employees
                  </span>
                </div>
                <p className="mt-1.5 text-sm font-semibold text-[#141414]">{anom.observed_difference}</p>
                <p className="mt-1 text-xs text-[#7A7A7A]">{anom.comparison_baseline}</p>
                <p className="mt-1.5 text-[11px] text-[#7A7A7A]">Method: {anom.detection_method}</p>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      {/* SECTION 2: LEADERSHIP & REPRESENTATION INTELLIGENCE */}
      <section id="representation" className="rounded-[18px] border border-[#E7E7E7] bg-white p-6 shadow-[0_6px_24px_rgba(20,20,20,0.04)]">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E7E7E7] pb-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7A7A7A]">
              02 · Leadership & Representation Intelligence
            </p>
            <h2 className="mt-1 text-lg font-semibold text-[#141414]">
              Leadership Representation Pipeline (Entry → C-Suite)
            </h2>
          </div>
          {fullIntel?.leadership_representation.largest_drop_off_transition ? (
            <span className="rounded-full border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-1 text-xs font-semibold text-[#7A7A7A]">
              Largest Drop-off: {fullIntel.leadership_representation.largest_drop_off_transition} (
              -{fullIntel.leadership_representation.largest_drop_off_pp?.toFixed(1)} pp)
            </span>
          ) : null}
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-[#E7E7E7] bg-white p-4">
            <h3 className="text-sm font-semibold text-[#141414]">
              Gender Composition Across Organizational Pipeline
            </h3>
            <div className="mt-3 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={pipelineChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7E7E7" />
                  <XAxis dataKey="stage" tick={{ fill: "#141414", fontSize: 11 }} />
                  <YAxis unit="%" tick={{ fill: "#7A7A7A", fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="Women" stackId="pipe" fill="#7A7A7A" />
                  <Bar dataKey="Men" stackId="pipe" fill="#141414" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E7E7E7] bg-white p-4">
            <h3 className="text-sm font-semibold text-[#141414]">
              Women&apos;s Representation by Department & Job Family
            </h3>
            <div className="mt-3 space-y-3">
              {intelligence.department_representation.slice(0, 5).map((dept) => {
                const w = dept.groups.find((g) => g.demographic_group === "Women");
                const share = w && !w.is_suppressed && w.share_pct !== null ? w.share_pct : null;
                return (
                  <div key={dept.dimension_value} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#141414]">{dept.dimension_value}</span>
                      <span className="text-[#7A7A7A]">
                        {share !== null ? `${share.toFixed(1)}% Women` : "Too small to display"}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#F6F6F6]">
                      <div
                        className="h-full rounded-full bg-[#141414]"
                        style={{ width: `${share ?? 0}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            {(fullIntel?.leadership_representation.occupational_segregation_notes.length ?? 0) > 0 ? (
              <div className="mt-4 rounded-xl bg-[#F6F6F6] p-3 text-[11px] text-[#7A7A7A]">
                {fullIntel?.leadership_representation.occupational_segregation_notes.map((n, i) => (
                  <p key={i}>{n}</p>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* SECTION 3: PROMOTION & CAREER PROGRESSION INTELLIGENCE */}
      <section id="promotion" className="rounded-[18px] border border-[#E7E7E7] bg-white p-6 shadow-[0_6px_24px_rgba(20,20,20,0.04)]">
        <div className="border-b border-[#E7E7E7] pb-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7A7A7A]">
            03 · Promotion & Career Progression Intelligence
          </p>
          <h2 className="mt-1 text-lg font-semibold text-[#141414]">
            Broken Rung Analysis, Promotion Velocity & Performance-to-Promotion Parity
          </h2>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
          {/* Broken Rung Card */}
          <div className="rounded-2xl bg-[#141414] p-5 text-white">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-white/70">
              Broken Rung Analysis (IC → Management)
            </p>
            <div className="mt-3 flex items-baseline gap-3">
              <span className="text-3xl font-semibold">
                {formatPp(fullIntel?.promotion_progression.broken_rung.gap_pp)}
              </span>
              <span className="text-xs text-white/70">Women vs Men IC rate</span>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-white/80">
              {fullIntel?.promotion_progression.broken_rung.is_suppressed
                ? "Cohort too small to display."
                : `Women IC promotion rate: ${formatPct(fullIntel?.promotion_progression.broken_rung.ic_to_manager_women_rate_pct)} vs Men: ${formatPct(fullIntel?.promotion_progression.broken_rung.ic_to_manager_men_rate_pct)}.`}
            </p>
          </div>

          {/* Velocity Cards */}
          {(fullIntel?.promotion_progression.velocity_by_gender ?? []).slice(0, 2).map((vel) => (
            <div key={vel.demographic_group} className="rounded-2xl bg-[#141414] p-5 text-white">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-white/70">
                  Velocity · {vel.demographic_group}
                </p>
              </div>
              {vel.is_suppressed ? (
                <p className="mt-3 text-xs text-white/70">Cohort too small to display.</p>
              ) : (
                <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <p className="text-white/70">Promotion Rate</p>
                    <p className="mt-0.5 text-lg font-semibold text-white">
                      {formatPct(vel.promotion_rate_pct)}
                    </p>
                  </div>
                  <div>
                    <p className="text-white/70">Avg Time in Grade</p>
                    <p className="mt-0.5 text-lg font-semibold text-white">
                      {vel.avg_time_in_grade_years !== null && vel.avg_time_in_grade_years !== undefined
                        ? `${vel.avg_time_in_grade_years.toFixed(1)} yrs`
                        : "N/A"}
                    </p>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Performance-to-Promotion Table */}
        {(fullIntel?.promotion_progression.performance_to_promotion.length ?? 0) > 0 ? (
          <div className="mt-5 overflow-x-auto rounded-2xl border border-[#E7E7E7]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FFFFFF] text-[#7A7A7A] border-b border-[#E7E7E7]">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Performance Rating</th>
                  <th className="px-4 py-2.5 font-semibold">Women Rate</th>
                  <th className="px-4 py-2.5 font-semibold">Men Rate</th>
                  <th className="px-4 py-2.5 font-semibold">Difference</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E7E7]">
                {fullIntel?.promotion_progression.performance_to_promotion.map((row) => (
                  <tr key={row.performance_rating}>
                    <td className="px-4 py-2.5 font-semibold text-[#141414]">{row.performance_rating}</td>
                    <td className="px-4 py-2.5">
                      {row.is_suppressed ? "Too small to display" : formatPct(row.women_rate_pct)}
                    </td>
                    <td className="px-4 py-2.5">
                      {row.is_suppressed ? "Too small to display" : formatPct(row.men_rate_pct)}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-[#141414]">
                      {row.is_suppressed ? "—" : formatPp(row.gap_pp)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        <p className="mt-3 text-xs text-[#7A7A7A]">
          {fullIntel?.promotion_progression.attrition_before_promotion_note}
        </p>
      </section>

      {/* SECTION 4: HISTORICAL EQUITY TRENDS */}
      <section id="history" className="rounded-[18px] border border-[#E7E7E7] bg-white p-6 shadow-[0_6px_24px_rgba(20,20,20,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E7E7] pb-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7A7A7A]">
              04 · Historical Equity Trends
            </p>
            <h2 className="mt-1 text-lg font-semibold text-[#141414]">
              Dated Organizational Timeline (Pay Gap, Leadership & Promotions)
            </h2>
          </div>
          <span className="rounded-full border border-[#E7E7E7] bg-[#F6F6F6] px-3 py-1 text-xs font-medium text-[#141414]">
            {fullIntel?.historical_trends.period_count ?? 0} Dated Period(s)
          </span>
        </div>

        {fullIntel?.historical_trends.limitation_notice ? (
          <div className="mt-4 rounded-2xl border border-[#E7E7E7] bg-[#FFFFFF] p-4 text-xs text-[#141414]">
            <strong className="text-[#7A7A7A]">Historical Data Limitation:</strong>{" "}
            {fullIntel.historical_trends.limitation_notice}
          </div>
        ) : null}

        {historicalSeries.length > 0 ? (
          <div className="mt-5 h-64 rounded-2xl border border-[#E7E7E7] p-4">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={historicalSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E7E7" />
                <XAxis dataKey="period" tick={{ fill: "#141414", fontSize: 12 }} />
                <YAxis unit="%" tick={{ fill: "#7A7A7A", fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="raw_pay_gap_pct" name="Raw Pay Gap %" stroke="#7A7A7A" strokeWidth={2.5} />
                <Line type="monotone" dataKey="like_for_like_pay_gap_pct" name="Like-for-Like Gap %" stroke="#141414" strokeWidth={2.5} />
                <Line type="monotone" dataKey="women_leadership_pct" name="Women Leadership %" stroke="#7A7A7A" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : null}
      </section>

      {/* SECTION 5: HIRING ANALYTICS FUNNEL */}
      {funnelChartData.length > 0 ? (
        <section id="hiring" className="rounded-[18px] border border-[#E7E7E7] bg-white p-6 shadow-[0_6px_24px_rgba(20,20,20,0.04)]">
          <div className="border-b border-[#E7E7E7] pb-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7A7A7A]">
              05 · Hiring Analytics Funnel
            </p>
            <h2 className="mt-1 text-lg font-semibold text-[#141414]">
              Stage Conversion Rates (Applications → Screening → Onsite → Offer → Hire)
            </h2>
          </div>
          <div className="mt-5 h-60">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={funnelChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E7E7" />
                <XAxis dataKey="group" tick={{ fill: "#141414", fontSize: 12 }} />
                <YAxis unit="%" tick={{ fill: "#7A7A7A", fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Area type="monotone" dataKey="Screen" stroke="#141414" fill="#141414" fillOpacity={0.12} />
                <Area type="monotone" dataKey="Offer" stroke="#7A7A7A" fill="#7A7A7A" fillOpacity={0.18} />
                <Area type="monotone" dataKey="Hire" stroke="#7A7A7A" fill="#7A7A7A" fillOpacity={0.12} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      ) : null}

      {/* BOTTOM PROMINENT CARD: CLARA — WORKFORCE INTELLIGENCE */}
      <section className="rounded-[20px] bg-[#141414] p-6 text-white shadow-[0_16px_40px_rgba(20,20,20,0.18)]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7A7A7A]">
              CLARA — WORKFORCE INTELLIGENCE
            </p>
            <h2 className="mt-1.5 text-xl font-semibold text-white">
              Executive Equity Summary & Contextual Investigation
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-white/85">
              {fullIntel?.clara_executive_summary ??
                `Analyzed ${payGap.data_coverage.total_records} employees across ${findings.length} deterministic workforce findings.`}
            </p>
            {explanation ? (
              <div className="mt-4 rounded-2xl border border-white/15 bg-white/5 p-4 text-xs leading-relaxed text-white/90">
                <p className="font-semibold text-[#7A7A7A]">Clara Narrative Analysis</p>
                <p className="mt-1">{explanation.summary}</p>
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onExplain}
              disabled={isExplaining}
              className="rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-white/20 disabled:opacity-50"
            >
              {isExplaining ? "Generating Explanation..." : "Generate Narrative Summary"}
            </button>
            <button
              type="button"
              onClick={() =>
                openTalkToClara({
                  question: `Summarize the highest-priority workforce pay, leadership pipeline, and broken-rung findings for the active filters (department=${filters.department || "All"}, job_family=${filters.jobFamily || "All"}, level=${filters.level || "All"}, location=${filters.location || "All"}) and what HR should investigate first.`,
                  autoSend: true,
                })
              }
              className="rounded-xl bg-[#FFFFFF] px-5 py-2.5 text-xs font-semibold text-[#141414] transition hover:bg-[#E7E7E7]"
            >
              Discuss with Clara
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
