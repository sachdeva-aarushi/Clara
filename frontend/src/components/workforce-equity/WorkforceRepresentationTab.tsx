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
  DimensionRepresentationRow,
  RepresentationAnalyticsResponse,
} from "@/types/api";

interface WorkforceRepresentationTabProps {
  representation: RepresentationAnalyticsResponse;
  departmentRepresentation: DimensionRepresentationRow[];
  jobFamilyRepresentation: DimensionRepresentationRow[];
}

function buildStackedData(rows: DimensionRepresentationRow[]) {
  const groupSet = new Set<string>();
  for (const row of rows) {
    for (const grp of row.groups) {
      if (!grp.is_suppressed) {
        groupSet.add(grp.demographic_group);
      }
    }
  }
  const groups = Array.from(groupSet);
  const data = rows.map((row) => {
    const entry: Record<string, string | number> = {
      name: row.dimension_value,
      total: row.total_headcount,
    };
    for (const g of groups) {
      const found = row.groups.find((item) => item.demographic_group === g);
      entry[g] = found && !found.is_suppressed && found.share_pct !== null
        ? found.share_pct
        : 0;
    }
    return entry;
  });
  return { groups, data };
}

const GROUP_COLORS: Record<string, string> = {
  Men: "#141414",
  Women: "#EF6131",
  "Non-binary / Other": "#EF6131",
};

export function WorkforceRepresentationTab({
  representation,
  departmentRepresentation,
  jobFamilyRepresentation,
}: WorkforceRepresentationTabProps) {
  const deptChart = buildStackedData(departmentRepresentation);
  const familyChart = buildStackedData(jobFamilyRepresentation);

  const levelData = representation.representation_by_level.map((row) => {
    const women = row.groups.find(
      (g) => g.demographic_group === "Women" && !g.is_suppressed
    );
    const men = row.groups.find(
      (g) => g.demographic_group === "Men" && !g.is_suppressed
    );
    return {
      level: row.level,
      Women: women?.share_of_reported_pct ?? women?.share_of_level_pct ?? 0,
      Men: men?.share_of_reported_pct ?? men?.share_of_level_pct ?? 0,
      total: row.total_headcount,
    };
  });

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Department Stacked Representation */}
        <section className="rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08)] transition-all duration-200">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-sans text-lg font-normal text-[#141414]">
                Representation by Department
              </h2>
              <p className="mt-0.5 text-xs text-[#7A7A7A]">
                Share of reported employees per department (small cohorts &lt;{" "}
                {representation.min_cohort_size} suppressed)
              </p>
            </div>
            <StatusBadge variant="teal" label="Stacked %" />
          </div>

          <div className="mt-4 h-60 w-full">
            {deptChart.data.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart
                  data={deptChart.data}
                  margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7E7E7" />
                  <XAxis
                    dataKey="name"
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
                  {deptChart.groups.map((g) => (
                    <Bar
                      key={g}
                      dataKey={g}
                      stackId="dept"
                      fill={GROUP_COLORS[g] ?? "#7A7A7A"}
                      maxBarSize={44}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded border border-dashed border-[#E7E7E7] bg-[#F6F6F6] text-xs text-[#7A7A7A]">
                No department representation data for current filters.
              </div>
            )}
          </div>
        </section>

        {/* Job Family Stacked Representation */}
        <section className="rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08)] transition-all duration-200">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-sans text-lg font-normal text-[#141414]">
                Representation by Job Family
              </h2>
              <p className="mt-0.5 text-xs text-[#7A7A7A]">
                Share of reported employees per job family (small cohorts &lt;{" "}
                {representation.min_cohort_size} suppressed)
              </p>
            </div>
            <StatusBadge variant="teal" label="Stacked %" />
          </div>

          <div className="mt-4 h-60 w-full">
            {familyChart.data.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart
                  data={familyChart.data}
                  margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7E7E7" />
                  <XAxis
                    dataKey="name"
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
                  {familyChart.groups.map((g) => (
                    <Bar
                      key={g}
                      dataKey={g}
                      stackId="family"
                      fill={GROUP_COLORS[g] ?? "#7A7A7A"}
                      maxBarSize={44}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded border border-dashed border-[#E7E7E7] bg-[#F6F6F6] text-xs text-[#7A7A7A]">
                No job-family representation data for current filters.
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Seniority Levels Stacked Chart + Table */}
      <section className="rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08)] transition-all duration-200">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="font-sans text-lg font-normal text-[#141414]">
              Seniority Level Distribution (L3–L7+)
            </h2>
            <p className="mt-0.5 text-xs text-[#7A7A7A]">
              Comparing Women and Men representation across individual contributor and leadership levels
            </p>
          </div>
          <StatusBadge
            variant="navy"
            label={`Leadership total: ${representation.leadership_summary.total_leadership_headcount}`}
          />
        </div>

        <div className="mt-4 h-60 w-full">
          {levelData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart
                data={levelData}
                margin={{ top: 8, right: 16, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E7E7" />
                <XAxis
                  dataKey="level"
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
                <Bar dataKey="Women" stackId="lvl" fill="#EF6131" maxBarSize={48} />
                <Bar dataKey="Men" stackId="lvl" fill="#141414" maxBarSize={48} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center rounded border border-dashed border-[#E7E7E7] bg-[#F6F6F6] text-xs text-[#7A7A7A]">
              No seniority level data available for current filters.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
