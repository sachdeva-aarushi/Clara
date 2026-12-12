"use client";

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
import type { RoleWorkspaceSummary } from "@/types/api";

interface RoleOverviewCardsProps {
  summary: RoleWorkspaceSummary;
  onFilterStatus: (status: string) => void;
}

export function RoleOverviewCards({
  summary,
  onFilterStatus,
}: RoleOverviewCardsProps) {
  const severityData = [
    { name: "High", count: summary.findings_by_severity.high ?? 0, fill: "#EF6131" },
    { name: "Medium", count: summary.findings_by_severity.medium ?? 0, fill: "#141414" },
    { name: "Low", count: summary.findings_by_severity.low ?? 0, fill: "#7A7A7A" },
  ];

  const categoryData = Object.entries(summary.findings_by_category).map(
    ([key, count]) => ({
      name: key.replaceAll("_", " "),
      count,
    })
  );

  return (
    <div className="space-y-5">
      {/* 5 Dynamic Overview Cards — Selective Black, Orange, and Floating White */}
      <section aria-label="Role integrity overview metrics">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {/* Solid Black Primary Card */}
          <button
            type="button"
            onClick={() => onFilterStatus("")}
            className="rounded-[18px] border border-[#141414] bg-[#141414] p-5 text-left text-white shadow-[0_14px_32px_-10px_rgba(20,20,20,0.28)] transition-all duration-200 hover:-translate-y-0.5"
          >
            <p className="text-[11px] font-medium tracking-wider text-[#A3A3A3] uppercase">
              Total Job Descriptions
            </p>
            <p className="mt-3 text-3xl font-semibold tracking-tight">
              {summary.total_job_descriptions}
            </p>
            <p className="mt-2 text-xs text-[#D4D4D4]">
              Active role specifications
            </p>
          </button>

          {/* Solid Orange Accent Card */}
          <button
            type="button"
            onClick={() => onFilterStatus("Needs Review")}
            className="rounded-[18px] border border-[#EF6131] bg-[#EF6131] p-5 text-left text-white shadow-[0_14px_32px_-10px_rgba(239,97,49,0.35)] transition-all duration-200 hover:-translate-y-0.5"
          >
            <p className="text-[11px] font-medium tracking-wider text-white/85 uppercase">
              High-Priority Audits
            </p>
            <p className="mt-3 text-3xl font-semibold tracking-tight">
              {summary.high_priority_audits}
            </p>
            <p className="mt-2 text-xs text-white/90">
              Immediate review advised
            </p>
          </button>

          {/* Floating White Cards */}
          <button
            type="button"
            onClick={() => onFilterStatus("Published")}
            className="rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 text-left shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08),0_2px_6px_-1px_rgba(20,20,20,0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#141414] hover:shadow-[0_14px_32px_-10px_rgba(20,20,20,0.12)]"
          >
            <p className="text-[11px] font-medium tracking-wider text-[#7A7A7A] uppercase">
              Published Roles
            </p>
            <p className="mt-3 text-3xl font-semibold tracking-tight text-[#141414]">
              {summary.published_roles}
            </p>
            <p className="mt-2 text-xs text-[#7A7A7A]">
              Approved &amp; rubric-locked
            </p>
          </button>

          <button
            type="button"
            onClick={() => onFilterStatus("Draft")}
            className="rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 text-left shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08),0_2px_6px_-1px_rgba(20,20,20,0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#141414] hover:shadow-[0_14px_32px_-10px_rgba(20,20,20,0.12)]"
          >
            <p className="text-[11px] font-medium tracking-wider text-[#7A7A7A] uppercase">
              Draft Roles
            </p>
            <p className="mt-3 text-3xl font-semibold tracking-tight text-[#141414]">
              {summary.draft_roles}
            </p>
            <p className="mt-2 text-xs text-[#7A7A7A]">
              Pending final sign-off
            </p>
          </button>

          <button
            type="button"
            onClick={() => onFilterStatus("Needs Review")}
            className="rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 text-left shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08),0_2px_6px_-1px_rgba(20,20,20,0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#EF6131] hover:shadow-[0_14px_32px_-10px_rgba(20,20,20,0.12)]"
          >
            <p className="text-[11px] font-medium tracking-wider text-[#7A7A7A] uppercase">
              Roles Requiring Review
            </p>
            <p className="mt-3 text-3xl font-semibold tracking-tight text-[#141414]">
              {summary.roles_requiring_review}
            </p>
            <p className="mt-2 text-xs text-[#EF6131]">
              Unresolved audit findings
            </p>
          </button>
        </div>
      </section>

      {/* Monochrome + Orange Charts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08)] lg:col-span-5">
          <h2 className="text-sm font-semibold text-[#141414]">
            Audit Findings by Severity
          </h2>
          <p className="mt-0.5 text-xs text-[#7A7A7A]">
            Distribution of flagged JD criteria across persisted roles
          </p>
          <div className="mt-4 h-44 w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart
                data={severityData}
                margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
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
                  contentStyle={{
                    borderRadius: "12px",
                    borderColor: "#E7E7E7",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="count" radius={[8, 8, 0, 0]} maxBarSize={44}>
                  {severityData.map((entry) => (
                    <Cell key={entry.name} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08)] lg:col-span-7">
          <h2 className="text-sm font-semibold text-[#141414]">
            Flagged Criteria Categories
          </h2>
          <p className="mt-0.5 text-xs text-[#7A7A7A]">
            Vague, duplicated, inflated, or weakly justified requirements
          </p>
          <div className="mt-4 h-44 w-full">
            {categoryData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart
                  data={categoryData}
                  margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7E7E7" />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: "#7A7A7A", fontSize: 11 }}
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
                      borderRadius: "12px",
                      borderColor: "#E7E7E7",
                      fontSize: "12px",
                    }}
                  />
                  <Bar
                    dataKey="count"
                    fill="#141414"
                    radius={[8, 8, 0, 0]}
                    maxBarSize={44}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-[#E7E7E7] bg-[#F6F6F6] text-xs text-[#7A7A7A]">
                Audit a job description to view category breakdown.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
