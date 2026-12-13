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
import type {
  EvaluationComparisonResponse,
  InterviewDetailResponse,
} from "@/types/api";

interface EvaluationOverviewCardsProps {
  interviews: InterviewDetailResponse[];
  comparisons: EvaluationComparisonResponse[];
}

export function EvaluationOverviewCards({
  interviews,
  comparisons,
}: EvaluationOverviewCardsProps) {
  const totalInterviews = interviews.length;
  const scheduledInterviews = interviews.filter(
    (iv) => iv.status === "scheduled"
  ).length;
  const completedInterviews = interviews.filter(
    (iv) => iv.status === "transcribed" || iv.status === "analyzed"
  ).length;
  const analyzedInterviews = interviews.filter(
    (iv) => iv.status === "analyzed"
  ).length;

  const allFindings = [
    ...interviews.flatMap((iv) => iv.findings),
    ...comparisons.flatMap((cmp) => cmp.findings),
  ];
  const uniqueFindings = Array.from(
    new Map(allFindings.map((f) => [f.id, f])).values()
  );
  const openFindings = uniqueFindings.filter(
    (f) => f.review_status === "open"
  ).length;
  const pendingHumanReviews =
    openFindings +
    interviews.filter((iv) => iv.status !== "analyzed").length;

  const ratingCounts = {
    strength: 0,
    adequate: 0,
    gap: 0,
    unclear: 0,
  };
  for (const iv of interviews) {
    for (const ev of iv.extracted_evidence) {
      ratingCounts[ev.strength_or_gap] += 1;
    }
  }

  const chartData = [
    { name: "Strength", count: ratingCounts.strength, fill: "#141414" },
    { name: "Adequate", count: ratingCounts.adequate, fill: "#525252" },
    { name: "Gap", count: ratingCounts.gap, fill: "#7A7A7A" },
    { name: "Unclear", count: ratingCounts.unclear, fill: "#D4D4D4" },
  ];

  const hasChartData = chartData.some((d) => d.count > 0);

  return (
    <div className="space-y-5">
      <section aria-label="Evaluation integrity key metrics">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6">
          <div className="rounded-[18px] border border-[#141414] bg-[#141414] p-4 text-white shadow-[0_14px_32px_-10px_rgba(20,20,20,0.28)] transition-all duration-200 hover:-translate-y-0.5">
            <p className="text-[10px] font-semibold tracking-wider text-[#A3A3A3] uppercase">
              Total Interviews
            </p>
            <p className="mt-2.5 text-3xl font-semibold">{totalInterviews}</p>
            <p className="mt-1.5 text-[11px] text-[#D4D4D4]">
              Active evaluation panels
            </p>
          </div>

          <div className="rounded-[18px] border border-[#141414] bg-[#141414] p-4 text-white shadow-[0_14px_32px_-10px_rgba(20,20,20,0.28)] transition-all duration-200 hover:-translate-y-0.5">
            <p className="text-[10px] font-semibold tracking-wider text-[#A3A3A3] uppercase">
              Scheduled
            </p>
            <p className="mt-2.5 text-3xl font-semibold text-white">
              {scheduledInterviews}
            </p>
            <p className="mt-1.5 text-[11px] text-[#D4D4D4]">
              Awaiting transcript
            </p>
          </div>

          <div className="rounded-[18px] border border-[#141414] bg-[#141414] p-4 text-white shadow-[0_14px_32px_-10px_rgba(20,20,20,0.28)] transition-all duration-200 hover:-translate-y-0.5">
            <p className="text-[10px] font-semibold tracking-wider text-[#A3A3A3] uppercase">
              Completed
            </p>
            <p className="mt-2.5 text-3xl font-semibold text-white">
              {completedInterviews}
            </p>
            <p className="mt-1.5 text-[11px] text-[#D4D4D4]">
              Transcript verified
            </p>
          </div>

          <div className="rounded-[18px] border border-[#141414] bg-[#141414] p-4 text-white shadow-[0_14px_32px_-10px_rgba(20,20,20,0.28)] transition-all duration-200 hover:-translate-y-0.5">
            <p className="text-[10px] font-semibold tracking-wider text-[#A3A3A3] uppercase">
              Analysed
            </p>
            <p className="mt-2.5 text-3xl font-semibold text-white">
              {analyzedInterviews}
            </p>
            <p className="mt-1.5 text-[11px] text-[#D4D4D4]">
              Rubric evidence mapped
            </p>
          </div>

          <div className="rounded-[18px] border border-[#141414] bg-[#141414] p-4 text-white shadow-[0_14px_32px_-10px_rgba(20,20,20,0.28)] transition-all duration-200 hover:-translate-y-0.5">
            <p className="text-[10px] font-semibold tracking-wider text-[#A3A3A3] uppercase">
              Open Findings
            </p>
            <p className="mt-2.5 text-3xl font-semibold text-white">{openFindings}</p>
            <p className="mt-1.5 text-[11px] text-[#D4D4D4]">
              Inconsistencies flagged
            </p>
          </div>

          <div className="rounded-[18px] border border-[#141414] bg-[#141414] p-4 text-white shadow-[0_14px_32px_-10px_rgba(20,20,20,0.28)] transition-all duration-200 hover:-translate-y-0.5">
            <p className="text-[10px] font-semibold tracking-wider text-[#A3A3A3] uppercase">
              Pending Reviews
            </p>
            <p className="mt-2.5 text-3xl font-semibold text-white">
              {pendingHumanReviews}
            </p>
            <p className="mt-1.5 text-[11px] text-[#D4D4D4]">
              Human action needed
            </p>
          </div>
        </div>
      </section>

      {/* Competency Evidence Signal Chart (Monochrome + Orange) */}
      {hasChartData ? (
        <section className="rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#141414]">
                Extracted Competency Evidence Breakdown
              </h2>
              <p className="mt-0.5 text-xs text-[#7A7A7A]">
                Aggregate transcript evidence ratings across analysed interviews
              </p>
            </div>
          </div>
          <div className="mt-4 h-44 w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart
                data={chartData}
                margin={{ top: 8, right: 16, left: -12, bottom: 0 }}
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
                <Bar dataKey="count" radius={[8, 8, 0, 0]} maxBarSize={48}>
                  {chartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      ) : null}
    </div>
  );
}
