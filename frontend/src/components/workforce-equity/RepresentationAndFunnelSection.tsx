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
import type { RepresentationAnalyticsResponse } from "@/types/api";

interface RepresentationAndFunnelSectionProps {
  data: RepresentationAnalyticsResponse;
}

const CHART_PALETTE = ["#183B63", "#0F766E", "#526987", "#B45309"] as const;

function formatPct(val: number | null): string {
  return val === null ? "—" : `${val.toFixed(1)}%`;
}

export function RepresentationAndFunnelSection({
  data,
}: RepresentationAndFunnelSectionProps) {
  const groupNames = data.available_filters.demographic_groups;

  const levelChartData = data.representation_by_level.map((row) => {
    const entry: Record<string, string | number> = {
      level: row.is_leadership ? `${row.level} (Lead)` : row.level,
    };
    for (const grp of row.groups) {
      entry[grp.demographic_group] = grp.headcount;
    }
    return entry;
  });

  const funnelChartData = data.hiring_funnel.map((row) => ({
    group: row.demographic_group,
    Applied: row.applied_count,
    Screen: row.screen_count,
    Onsite: row.onsite_count,
    Offer: row.offer_count,
    Hired: row.hired_count,
  }));

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="representation-heading"
        className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-5 shadow-xs space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#CBD5E1] pb-3">
          <div>
            <h2
              id="representation-heading"
              className="font-serif text-lg font-normal text-[#0F172A]"
            >
              Leadership Representation &amp; Promotion / Retention
            </h2>
            <p className="mt-0.5 text-xs text-[#526987]">
              Organizational level headcounts, leadership concentration (L6,
              L7+), and period promotion/retention rates.
            </p>
          </div>
          <StatusBadge
            variant="navy"
            label={`Leadership: ${data.leadership_summary.total_leadership_headcount} (${data.leadership_summary.leadership_share_of_workforce_pct.toFixed(1)}%)`}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded border border-[#CBD5E1] bg-[#F8FAFC] p-4 space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#526987]">
              Leadership Headcount
            </p>
            <p className="font-serif text-lg text-[#0F172A]">
              {data.leadership_summary.total_leadership_headcount}
            </p>
            <p className="text-xs text-[#526987]">
              {data.leadership_summary.reported_leadership_headcount} disclosed ·{" "}
              {data.leadership_summary.undisclosed_leadership_count} undisclosed
            </p>
          </div>

          {data.leadership_summary.groups.slice(0, 2).map((grp) => (
            <div
              key={grp.demographic_group}
              className="rounded border border-[#CBD5E1] bg-[#F8FAFC] p-4 space-y-1"
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-[#526987]">
                Leadership — {grp.demographic_group}
              </p>
              <p className="font-serif text-lg text-[#0F172A]">
                {grp.headcount}{" "}
                <span className="font-sans text-xs text-[#526987]">
                  ({formatPct(grp.share_of_level_pct)} of leadership)
                </span>
              </p>
              <p className="text-xs text-[#526987]">
                {grp.is_suppressed
                  ? `Share suppressed (n < ${data.min_cohort_size})`
                  : `${formatPct(grp.share_of_reported_pct)} of disclosed leadership`}
              </p>
            </div>
          ))}
        </div>

        {levelChartData.length > 0 && groupNames.length > 0 ? (
          <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-[#526987]">
              Headcount by Organizational Level (Reported Cohorts)
            </p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart
                  data={levelChartData}
                  margin={{ top: 8, right: 16, left: 0, bottom: 8 }}
                >
                  <CartesianGrid stroke="#CBD5E1" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="level"
                    tick={{ fontSize: 12, fill: "#0F172A" }}
                  />
                  <YAxis tick={{ fontSize: 11, fill: "#526987" }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  {groupNames.map((name, idx) => (
                    <Bar
                      key={name}
                      dataKey={name}
                      fill={CHART_PALETTE[idx % CHART_PALETTE.length]}
                      radius={[3, 3, 0, 0]}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        ) : null}

        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[#526987]">
            Promotion &amp; Retention Rates
          </h3>
          <div className="overflow-x-auto rounded border border-[#CBD5E1]">
            <table className="min-w-full divide-y divide-[#CBD5E1] text-left text-xs">
              <thead className="bg-[#F8FAFC] text-[#526987]">
                <tr>
                  <th className="px-3 py-2 font-semibold">Group</th>
                  <th className="px-3 py-2 font-semibold">Headcount</th>
                  <th className="px-3 py-2 font-semibold">Promoted</th>
                  <th className="px-3 py-2 font-semibold">Promotion Rate</th>
                  <th className="px-3 py-2 font-semibold">Retained</th>
                  <th className="px-3 py-2 font-semibold">Retention Rate</th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#CBD5E1] bg-[#FFFFFF]">
                {data.progression_and_retention.map((row) => (
                  <tr key={row.demographic_group}>
                    <td className="px-3 py-2 font-medium text-[#0F172A]">
                      {row.demographic_group}
                    </td>
                    <td className="px-3 py-2 font-mono text-[#0F172A]">
                      {row.headcount}
                    </td>
                    <td className="px-3 py-2 font-mono text-[#0F172A]">
                      {row.promoted_count}
                    </td>
                    <td className="px-3 py-2 font-mono text-[#0F172A]">
                      {formatPct(row.promotion_rate_pct)}
                    </td>
                    <td className="px-3 py-2 font-mono text-[#0F172A]">
                      {row.retained_count}
                    </td>
                    <td className="px-3 py-2 font-mono text-[#0F172A]">
                      {formatPct(row.retention_rate_pct)}
                    </td>
                    <td className="px-3 py-2">
                      {row.is_suppressed ? (
                        <StatusBadge
                          variant="warning"
                          label={`Suppressed (n < ${data.min_cohort_size})`}
                        />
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
      </section>

      <section
        aria-labelledby="funnel-heading"
        className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-5 shadow-xs space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#CBD5E1] pb-3">
          <div>
            <h2
              id="funnel-heading"
              className="font-serif text-lg font-normal text-[#0F172A]"
            >
              Hiring-Funnel Progression &amp; Conversion
            </h2>
            <p className="mt-0.5 text-xs text-[#526987]">
              Aggregate synthetic stage counts and conversion rates (isolated
              from individual interview prompts). Coverage:{" "}
              {data.funnel_coverage.coverage_pct.toFixed(2)}% (
              {data.funnel_coverage.reported_count}/
              {data.funnel_coverage.total_records}).
            </p>
          </div>
          <StatusBadge
            variant={
              data.funnel_coverage.suppressed_cohort_count > 0
                ? "warning"
                : "teal"
            }
            label={`${data.funnel_coverage.suppressed_cohort_count} Suppressed Funnel Cohort(s)`}
          />
        </div>

        {funnelChartData.length > 0 ? (
          <div className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-4">
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart
                  data={funnelChartData}
                  margin={{ top: 8, right: 16, left: 0, bottom: 8 }}
                >
                  <CartesianGrid stroke="#CBD5E1" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="group"
                    tick={{ fontSize: 12, fill: "#0F172A" }}
                  />
                  <YAxis tick={{ fontSize: 11, fill: "#526987" }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="Applied" fill="#183B63" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="Screen" fill="#526987" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="Onsite" fill="#0F766E" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="Hired" fill="#059669" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        ) : null}

        <div className="overflow-x-auto rounded border border-[#CBD5E1]">
          <table className="min-w-full divide-y divide-[#CBD5E1] text-left text-xs">
            <thead className="bg-[#F8FAFC] text-[#526987]">
              <tr>
                <th className="px-3 py-2 font-semibold">Group</th>
                <th className="px-3 py-2 font-semibold">Applied</th>
                <th className="px-3 py-2 font-semibold">Screen (%)</th>
                <th className="px-3 py-2 font-semibold">Onsite (%)</th>
                <th className="px-3 py-2 font-semibold">Offer (%)</th>
                <th className="px-3 py-2 font-semibold">Hired (%)</th>
                <th className="px-3 py-2 font-semibold">Overall Hire %</th>
                <th className="px-3 py-2 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#CBD5E1] bg-[#FFFFFF]">
              {data.hiring_funnel.map((row) => (
                <tr key={row.demographic_group}>
                  <td className="px-3 py-2 font-medium text-[#0F172A]">
                    {row.demographic_group}
                  </td>
                  <td className="px-3 py-2 font-mono text-[#0F172A]">
                    {row.applied_count}
                  </td>
                  <td className="px-3 py-2 font-mono text-[#0F172A]">
                    {row.screen_count} ({formatPct(row.applied_to_screen_pct)})
                  </td>
                  <td className="px-3 py-2 font-mono text-[#0F172A]">
                    {row.onsite_count} ({formatPct(row.screen_to_onsite_pct)})
                  </td>
                  <td className="px-3 py-2 font-mono text-[#0F172A]">
                    {row.offer_count} ({formatPct(row.onsite_to_offer_pct)})
                  </td>
                  <td className="px-3 py-2 font-mono text-[#0F172A]">
                    {row.hired_count} ({formatPct(row.offer_to_hired_pct)})
                  </td>
                  <td className="px-3 py-2 font-mono text-[#0F172A]">
                    {formatPct(row.applied_to_hired_pct)}
                  </td>
                  <td className="px-3 py-2">
                    {row.is_suppressed ? (
                      <StatusBadge
                        variant="warning"
                        label={`Suppressed (n < ${data.min_cohort_size})`}
                      />
                    ) : (
                      <StatusBadge variant="teal" label="Disclosed" />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
