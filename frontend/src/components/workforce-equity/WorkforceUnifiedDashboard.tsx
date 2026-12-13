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
  onFilterChange,
  explanation,
  isExplaining,
  onExplain,
}: WorkforceUnifiedDashboardProps) {
  const [expandedFindingIds, setExpandedFindingIds] = useState<Record<string, boolean>>({});
  const [showLikeForLikeTable, setShowLikeForLikeTable] = useState(false);

  const toggleFinding = (id: string) => {
    setExpandedFindingIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const availPeriods = fullIntel?.available_filters.periods ?? payGap.available_filters.periods;
  const availDepts = fullIntel?.available_filters.departments ?? payGap.available_filters.departments;
  const availFamilies = fullIntel?.available_filters.job_families ?? payGap.available_filters.job_families;
  const availLevels = fullIntel?.available_filters.levels ?? payGap.available_filters.levels;
  const availLocations = fullIntel?.available_locations ?? [];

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
  const coverage = fullIntel?.data_coverage;
  const lastImport = fullIntel?.last_successful_import;

  return (
    <div className="space-y-6 pb-8">
      {/* Top Filter & Data Coverage Bar */}
      <section className="rounded-[18px] border border-[#E7E7E7] bg-white p-5 shadow-[0_6px_24px_rgba(20,20,20,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E7E7] pb-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7A7A7A]">
              Enterprise Workforce Intelligence
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#141414]">
              Workforce Equity & Historical Intelligence
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full border border-[#E7E7E7] bg-[#F6F6F6] px-3 py-1 font-medium text-[#141414]">
              {fullIntel?.is_synthetic ? "Synthetic Demo Data" : "Active Enterprise Datasets"}
            </span>
            <span className="rounded-full bg-[#141414] px-3 py-1 font-medium text-white">
              Min Cohort n={fullIntel?.min_cohort_size ?? payGap.min_cohort_size}
            </span>
            {lastImport ? (
              <span className="rounded-full border border-[#EF6131]/30 bg-[#EF6131]/10 px-3 py-1 font-medium text-[#EF6131]">
                Last Import: {lastImport.file_name} (v{lastImport.dataset_version})
              </span>
            ) : null}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-6">
          <select
            aria-label="Reporting Period"
            value={filters.period}
            onChange={(e) => onFilterChange({ ...filters, period: e.target.value })}
            className="rounded-xl border border-[#E7E7E7] bg-[#F6F6F6] px-3 py-2 text-xs font-medium text-[#141414] outline-none focus:border-[#141414]"
          >
            <option value="">All Reporting Periods</option>
            {availPeriods.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            aria-label="Department"
            value={filters.department}
            onChange={(e) => onFilterChange({ ...filters, department: e.target.value })}
            className="rounded-xl border border-[#E7E7E7] bg-[#F6F6F6] px-3 py-2 text-xs font-medium text-[#141414] outline-none focus:border-[#141414]"
          >
            <option value="">All Departments</option>
            {availDepts.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            aria-label="Job Family"
            value={filters.jobFamily}
            onChange={(e) => onFilterChange({ ...filters, jobFamily: e.target.value })}
            className="rounded-xl border border-[#E7E7E7] bg-[#F6F6F6] px-3 py-2 text-xs font-medium text-[#141414] outline-none focus:border-[#141414]"
          >
            <option value="">All Job Families</option>
            {availFamilies.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>

          <select
            aria-label="Job Level"
            value={filters.level}
            onChange={(e) => onFilterChange({ ...filters, level: e.target.value })}
            className="rounded-xl border border-[#E7E7E7] bg-[#F6F6F6] px-3 py-2 text-xs font-medium text-[#141414] outline-none focus:border-[#141414]"
          >
            <option value="">All Levels</option>
            {availLevels.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>

          <select
            aria-label="Location"
            value={filters.location}
            onChange={(e) => onFilterChange({ ...filters, location: e.target.value })}
            className="rounded-xl border border-[#E7E7E7] bg-[#F6F6F6] px-3 py-2 text-xs font-medium text-[#141414] outline-none focus:border-[#141414]"
          >
            <option value="">All Locations</option>
            {availLocations.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() =>
              onFilterChange({
                period: "",
                department: "",
                jobFamily: "",
                level: "",
                location: "",
              })
            }
            className="rounded-xl border border-[#141414] bg-white px-3 py-2 text-xs font-semibold text-[#141414] transition hover:bg-[#141414] hover:text-white"
          >
            Reset Filters
          </button>
        </div>

        {coverage ? (
          <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-[#7A7A7A]">
            <span>
              Coverage: <strong className="text-[#141414]">{coverage.filtered_employees}</strong> / {coverage.total_employees} employees
            </span>
            <span>
              Demographic Reported: <strong className="text-[#141414]">{coverage.demographic_coverage_pct.toFixed(1)}%</strong>
            </span>
            <span>
              Compensation Coverage: <strong className="text-[#141414]">{coverage.compensation_coverage_pct.toFixed(1)}%</strong>
            </span>
            <span>
              Progression Coverage: <strong className="text-[#141414]">{coverage.progression_coverage_pct.toFixed(1)}%</strong>
            </span>
            {coverage.unmatched_compensation_ids.length > 0 || coverage.unmatched_progression_ids.length > 0 ? (
              <span className="font-medium text-[#EF6131]">
                Unmatched IDs: {coverage.unmatched_compensation_ids.length} comp / {coverage.unmatched_progression_ids.length} progression
              </span>
            ) : null}
          </div>
        ) : null}
      </section>

      {/* 7 Prominent KPI Cards */}
      <section className="grid grid-cols-2 gap-4 md:grid-cols-4 xl:grid-cols-7">
        <div className="rounded-[16px] bg-[#141414] p-4 text-white shadow-[0_10px_24px_rgba(20,20,20,0.12)] transition duration-200 hover:-translate-y-0.5">
          <p className="text-[11px] uppercase tracking-wider text-white/70">Total Workforce</p>
          <p className="mt-2 text-2xl font-semibold">{kpis?.total_workforce ?? payGap.data_coverage.total_records}</p>
          <p className="mt-1 text-[11px] text-white/60">Active matched scope</p>
        </div>

        <div className="rounded-[16px] border border-[#E7E7E7] bg-white p-4 shadow-[0_6px_20px_rgba(20,20,20,0.04)] transition duration-200 hover:-translate-y-0.5">
          <p className="text-[11px] uppercase tracking-wider text-[#7A7A7A]">Women&apos;s Rep.</p>
          <p className="mt-2 text-2xl font-semibold text-[#141414]">
            {formatPct(kpis?.womens_representation_pct)}
          </p>
          <p className="mt-1 text-[11px] text-[#7A7A7A]">Overall reported share</p>
        </div>

        <div className="rounded-[16px] border border-[#E7E7E7] bg-white p-4 shadow-[0_6px_20px_rgba(20,20,20,0.04)] transition duration-200 hover:-translate-y-0.5">
          <p className="text-[11px] uppercase tracking-wider text-[#7A7A7A]">Leadership Rep.</p>
          <p className="mt-2 text-2xl font-semibold text-[#141414]">
            {formatPct(
              kpis?.leadership_representation_pct ??
                representation.leadership_summary.groups.find((g) => g.demographic_group === "Women")?.share_of_reported_pct
            )}
          </p>
          <p className="mt-1 text-[11px] text-[#7A7A7A]">Women in Manager+</p>
        </div>

        <div className="rounded-[16px] border border-[#E7E7E7] bg-white p-4 shadow-[0_6px_20px_rgba(20,20,20,0.04)] transition duration-200 hover:-translate-y-0.5">
          <p className="text-[11px] uppercase tracking-wider text-[#7A7A7A]">Raw Pay Gap</p>
          <p className="mt-2 text-2xl font-semibold text-[#EF6131]">
            {formatPct(kpis?.raw_gender_pay_gap_pct, true)}
          </p>
          <p className="mt-1 text-[11px] text-[#7A7A7A]">Unadjusted mean diff</p>
        </div>

        <div className="rounded-[16px] border border-[#E7E7E7] bg-white p-4 shadow-[0_6px_20px_rgba(20,20,20,0.04)] transition duration-200 hover:-translate-y-0.5">
          <p className="text-[11px] uppercase tracking-wider text-[#7A7A7A]">Adjusted Gap</p>
          <p className="mt-2 text-2xl font-semibold text-[#141414]">
            {formatPct(kpis?.adjusted_pay_gap_pct, true)}
          </p>
          <p className="mt-1 text-[11px] text-[#7A7A7A]">Stratified like-for-like</p>
        </div>

        <div className="rounded-[16px] border border-[#E7E7E7] bg-white p-4 shadow-[0_6px_20px_rgba(20,20,20,0.04)] transition duration-200 hover:-translate-y-0.5">
          <p className="text-[11px] uppercase tracking-wider text-[#7A7A7A]">Promotion Diff</p>
          <p className="mt-2 text-2xl font-semibold text-[#141414]">
            {formatPp(kpis?.promotion_rate_diff_pp)}
          </p>
          <p className="mt-1 text-[11px] text-[#7A7A7A]">Women vs Men rate</p>
        </div>

        <div className="rounded-[16px] bg-[#EF6131] p-4 text-white shadow-[0_10px_24px_rgba(239,97,49,0.22)] transition duration-200 hover:-translate-y-0.5">
          <p className="text-[11px] uppercase tracking-wider text-white/85">Open Findings</p>
          <p className="mt-2 text-2xl font-semibold">{kpis?.open_workforce_findings ?? findings.length}</p>
          <p className="mt-1 text-[11px] text-white/85">Deterministic flags</p>
        </div>
      </section>

      {/* SECTION 1: COMPENSATION INTELLIGENCE */}
      <section id="compensation" className="rounded-[18px] border border-[#E7E7E7] bg-white p-6 shadow-[0_6px_24px_rgba(20,20,20,0.04)]">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E7E7E7] pb-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#EF6131]">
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
                  <Bar dataKey="Median" fill="#EF6131" radius={[6, 6, 0, 0]} />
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
                  <Bar dataKey="Bonus" stackId="comp" fill="#EF6131" />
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
                  <th className="px-4 py-2.5 font-semibold">n</th>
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
                  <th className="px-4 py-2.5">n</th>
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
                            ? `${g.demographic_group}: Suppressed (n=${g.headcount})`
                            : `${g.demographic_group}: ${formatCurrency(g.mean_total_compensation)} (n=${g.headcount})`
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
                className="rounded-2xl border border-[#EF6131]/30 bg-[#EF6131]/5 p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#EF6131]">{anom.cohort_label}</span>
                  <span className="rounded-full bg-[#141414] px-2.5 py-0.5 text-[11px] font-medium text-white">
                    n={anom.sample_size}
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
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#EF6131]">
              02 · Leadership & Representation Intelligence
            </p>
            <h2 className="mt-1 text-lg font-semibold text-[#141414]">
              Leadership Representation Pipeline (Entry → C-Suite)
            </h2>
          </div>
          {fullIntel?.leadership_representation.largest_drop_off_transition ? (
            <span className="rounded-full border border-[#EF6131]/40 bg-[#EF6131]/10 px-3 py-1 text-xs font-semibold text-[#EF6131]">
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
                  <Bar dataKey="Women" stackId="pipe" fill="#EF6131" />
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
                        {share !== null ? `${share.toFixed(1)}% Women (n=${dept.reported_headcount})` : `Suppressed (n=${dept.reported_headcount})`}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#F6F6F6]">
                      <div
                        className="h-full rounded-full bg-[#EF6131]"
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
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#EF6131]">
            03 · Promotion & Career Progression Intelligence
          </p>
          <h2 className="mt-1 text-lg font-semibold text-[#141414]">
            Broken Rung Analysis, Promotion Velocity & Performance-to-Promotion Parity
          </h2>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
          {/* Broken Rung Card */}
          <div className="rounded-2xl bg-[#141414] p-5 text-white">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#EF6131]">
              Broken Rung Analysis (IC → Management)
            </p>
            <div className="mt-3 flex items-baseline gap-3">
              <span className="text-3xl font-semibold">
                {formatPp(fullIntel?.promotion_progression.broken_rung.gap_pp)}
              </span>
              <span className="text-xs text-white/70">Women vs Men IC rate</span>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-white/80">
              {fullIntel?.promotion_progression.broken_rung.summary_note}
            </p>
          </div>

          {/* Velocity Cards */}
          {(fullIntel?.promotion_progression.velocity_by_gender ?? []).slice(0, 2).map((vel) => (
            <div key={vel.demographic_group} className="rounded-2xl border border-[#E7E7E7] bg-[#F6F6F6] p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#7A7A7A]">
                  Velocity · {vel.demographic_group}
                </p>
                <span className="text-xs text-[#7A7A7A]">n={vel.headcount}</span>
              </div>
              {vel.is_suppressed ? (
                <p className="mt-3 text-xs text-[#7A7A7A]">{vel.suppression_reason}</p>
              ) : (
                <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <p className="text-[#7A7A7A]">Promotion Rate</p>
                    <p className="mt-0.5 text-lg font-semibold text-[#141414]">
                      {formatPct(vel.promotion_rate_pct)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#7A7A7A]">Avg Time in Grade</p>
                    <p className="mt-0.5 text-lg font-semibold text-[#141414]">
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
              <thead className="bg-[#F6F6F6] text-[#7A7A7A]">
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
                      {row.is_suppressed ? `Suppressed (n=${row.women_count})` : `${formatPct(row.women_rate_pct)} (n=${row.women_count})`}
                    </td>
                    <td className="px-4 py-2.5">
                      {row.is_suppressed ? `Suppressed (n=${row.men_count})` : `${formatPct(row.men_rate_pct)} (n=${row.men_count})`}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-[#EF6131]">
                      {row.is_suppressed ? "Suppressed" : formatPp(row.gap_pp)}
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
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#EF6131]">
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
          <div className="mt-4 rounded-2xl border border-[#EF6131]/30 bg-[#EF6131]/5 p-4 text-xs text-[#141414]">
            <strong className="text-[#EF6131]">Historical Data Limitation:</strong>{" "}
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
                <Line type="monotone" dataKey="raw_pay_gap_pct" name="Raw Pay Gap %" stroke="#EF6131" strokeWidth={2.5} />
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
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#EF6131]">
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
                <Area type="monotone" dataKey="Offer" stroke="#EF6131" fill="#EF6131" fillOpacity={0.18} />
                <Area type="monotone" dataKey="Hire" stroke="#7A7A7A" fill="#7A7A7A" fillOpacity={0.12} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      ) : null}

      {/* SECTION 6: CLARA'S WORKFORCE FINDINGS */}
      <section id="findings" className="rounded-[18px] border border-[#E7E7E7] bg-white p-6 shadow-[0_6px_24px_rgba(20,20,20,0.04)]">
        <div className="flex items-center justify-between border-b border-[#E7E7E7] pb-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#EF6131]">
              06 · Clara&apos;s Workforce Findings
            </p>
            <h2 className="mt-1 text-lg font-semibold text-[#141414]">
              Deterministic Equity Signals ({findings.length})
            </h2>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          {findings.length === 0 ? (
            <p className="rounded-xl bg-[#F6F6F6] p-4 text-xs text-[#7A7A7A]">
              No workforce disparities exceeded configured deterministic thresholds for the active filter scope.
            </p>
          ) : (
            findings.map((f) => {
              const isOpen = !!expandedFindingIds[f.id];
              return (
                <div
                  key={f.id}
                  className="rounded-2xl border border-[#E7E7E7] bg-white p-4 transition hover:border-[#141414]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                          f.severity === "high"
                            ? "bg-[#EF6131] text-white"
                            : "bg-[#141414] text-white"
                        }`}
                      >
                        {f.severity}
                      </span>
                      <h3 className="text-sm font-semibold text-[#141414]">{f.title}</h3>
                    </div>
                    <div className="flex items-center gap-3 text-xs">
                      <span className="font-medium text-[#141414]">{f.actual_metric}</span>
                      <span className="text-[#7A7A7A]">n={f.sample_size}</span>
                      <button
                        type="button"
                        onClick={() => toggleFinding(f.id)}
                        className="rounded-lg border border-[#E7E7E7] px-2.5 py-1 text-xs font-medium text-[#141414] hover:bg-[#F6F6F6]"
                      >
                        {isOpen ? "Hide Details" : "Explore Finding"}
                      </button>
                    </div>
                  </div>
                  {isOpen ? (
                    <div className="mt-3 space-y-2 border-t border-[#E7E7E7] pt-3 text-xs text-[#7A7A7A]">
                      <p>
                        <strong className="text-[#141414]">Affected Cohort:</strong> {f.affected_cohort} ·{" "}
                        <strong className="text-[#141414]">Baseline:</strong> {f.baseline}
                      </p>
                      <ul className="list-disc space-y-1 pl-4">
                        {f.evidence.map((ev, idx) => (
                          <li key={idx}>{ev}</li>
                        ))}
                      </ul>
                      <p className="rounded-xl bg-[#F6F6F6] p-2.5 text-[#141414]">
                        <strong>Recommended Investigation:</strong> {f.recommended_investigation}
                      </p>
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* BOTTOM PROMINENT CARD: CLARA — WORKFORCE INTELLIGENCE */}
      <section className="rounded-[20px] bg-[#141414] p-6 text-white shadow-[0_16px_40px_rgba(20,20,20,0.18)]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#EF6131]">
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
                <p className="font-semibold text-[#EF6131]">Clara Narrative Analysis</p>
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
              className="rounded-xl bg-[#EF6131] px-5 py-2.5 text-xs font-semibold text-white shadow-[0_6px_18px_rgba(239,97,49,0.35)] transition hover:bg-[#d95224]"
            >
              Discuss with Clara
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
