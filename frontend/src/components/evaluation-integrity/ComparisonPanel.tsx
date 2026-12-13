"use client";

import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { openTalkToClara } from "@/components/layout/TalkToClaraWidget";
import { ErrorBanner, LoadingState, StatusBadge } from "@/components/shared";
import { ScaleIcon } from "@/components/shared/icons";
import { ApiClientError, compareCandidatesFull } from "@/lib/api/client";
import type {
  AsymmetryFinding,
  EvaluationComparisonResponse,
  FindingReviewRequest,
  FullComparisonResponse,
  InterviewDetailResponse,
} from "@/types/api";
import type { CandidateResumeData } from "./CandidateInterviewCard";

interface ComparisonPanelProps {
  primaryInterview: InterviewDetailResponse;
  secondaryInterview: InterviewDetailResponse;
  comparison: EvaluationComparisonResponse | null;
  primaryResume?: CandidateResumeData | null;
  secondaryResume?: CandidateResumeData | null;
  selectedFindingId: string | null;
  onSelectFinding: (findingId: string | null) => void;
  onCompare: () => Promise<void>;
  onReviewFinding: (
    findingId: string,
    payload: FindingReviewRequest
  ) => Promise<void>;
}

const KNOWN_SKILLS = [
  "Python",
  "TypeScript",
  "JavaScript",
  "React",
  "FastAPI",
  "PostgreSQL",
  "SQL",
  "System Design",
  "Microservices",
  "CI/CD",
  "Leadership",
  "Mentorship",
];

function extractYearsFromText(text: string): number {
  const m = text.match(/(\d{1,2})\+?\s*(?:years?|yrs?)/i);
  return m ? Number(m[1]) : 0;
}

function extractSkillsFromText(text: string): string[] {
  const lower = text.toLowerCase();
  return KNOWN_SKILLS.filter((s) => lower.includes(s.toLowerCase()));
}

export function ComparisonPanel({
  primaryInterview,
  secondaryInterview,
  comparison,
  primaryResume,
  secondaryResume,
  onReviewFinding,
}: ComparisonPanelProps) {
  const [fullResult, setFullResult] = useState<FullComparisonResponse | null>(
    null
  );
  const [primaryRemarksInput, setPrimaryRemarksInput] = useState(
    primaryInterview.remarks ?? primaryInterview.evaluations[0]?.comments ?? ""
  );
  const [secondaryRemarksInput, setSecondaryRemarksInput] = useState(
    secondaryInterview.remarks ??
      secondaryInterview.evaluations[0]?.comments ??
      ""
  );
  const [showVoluntaryDemo, setShowVoluntaryDemo] = useState(false);
  const [primaryDemographic, setPrimaryDemographic] = useState("");
  const [secondaryDemographic, setSecondaryDemographic] = useState("");

  const [isComparing, setIsComparing] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [reviewerName, setReviewerName] = useState("HR Lead");
  const [reviewRationale, setReviewRationale] = useState("");
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const primaryName = primaryInterview.candidate.display_name;
  const secondaryName = secondaryInterview.candidate.display_name;

  const primaryYears =
    fullResult?.primary_resume.years_experience ??
    primaryResume?.yearsExperience ??
    extractYearsFromText(primaryInterview.candidate.qualifications_summary);
  const secondaryYears =
    fullResult?.secondary_resume.years_experience ??
    secondaryResume?.yearsExperience ??
    extractYearsFromText(secondaryInterview.candidate.qualifications_summary);

  const primarySkills = useMemo(
    () =>
      fullResult?.primary_resume.matched_skills ??
      primaryResume?.matchedSkills ??
      extractSkillsFromText(primaryInterview.candidate.qualifications_summary),
    [fullResult, primaryResume, primaryInterview.candidate.qualifications_summary]
  );
  const secondarySkills = useMemo(
    () =>
      fullResult?.secondary_resume.matched_skills ??
      secondaryResume?.matchedSkills ??
      extractSkillsFromText(secondaryInterview.candidate.qualifications_summary),
    [fullResult, secondaryResume, secondaryInterview.candidate.qualifications_summary]
  );

  const scoreChartData = useMemo(() => {
    if (fullResult) {
      return fullResult.rubric_breakdown
        .filter((item) => item.primary_score !== null || item.secondary_score !== null)
        .map((item) => ({
          competency: item.competency.split("&")[0].trim(),
          [primaryName]: item.primary_score,
          [secondaryName]: item.secondary_score,
        }));
    }
    const baseScores = primaryInterview.evaluations[0]?.scores ?? [];
    const secScores = secondaryInterview.evaluations[0]?.scores ?? [];
    return baseScores
      .filter((entry) => entry.score !== null && entry.score !== undefined)
      .map((entry) => {
        const sec = secScores.find(
          (s) => s.competency_key === entry.competency_key
        );
        return {
          competency: entry.competency_name.split("&")[0].trim(),
          [primaryName]: entry.score,
          [secondaryName]: sec?.score ?? null,
        };
      });
  }, [fullResult, primaryInterview, secondaryInterview, primaryName, secondaryName]);

  const resumeComparisonData = useMemo(
    () => [
      {
        metric: "Years Experience",
        [primaryName]: primaryYears,
        [secondaryName]: secondaryYears,
      },
      {
        metric: "Matched Skills",
        [primaryName]: primarySkills.length,
        [secondaryName]: secondarySkills.length,
      },
      {
        metric: "Resume Depth (÷10w)",
        [primaryName]: Math.round(
          (fullResult?.primary_resume.word_count ??
            primaryResume?.wordCount ??
            primaryInterview.candidate.qualifications_summary.split(" ").length) /
            10
        ),
        [secondaryName]: Math.round(
          (fullResult?.secondary_resume.word_count ??
            secondaryResume?.wordCount ??
            secondaryInterview.candidate.qualifications_summary.split(" ").length) /
            10
        ),
      },
    ],
    [
      primaryName,
      secondaryName,
      primaryYears,
      secondaryYears,
      primarySkills.length,
      secondarySkills.length,
      fullResult,
      primaryResume,
      secondaryResume,
      primaryInterview.candidate.qualifications_summary,
      secondaryInterview.candidate.qualifications_summary,
    ]
  );

  async function handleRunFullComparison() {
    setCompareError(null);
    setIsComparing(true);
    try {
      const result = await compareCandidatesFull({
        primary_interview_id: primaryInterview.id,
        secondary_interview_id: secondaryInterview.id,
        primary_resume_text: primaryResume?.rawText ?? null,
        secondary_resume_text: secondaryResume?.rawText ?? null,
        primary_resume_filename: primaryResume?.fileName ?? null,
        secondary_resume_filename: secondaryResume?.fileName ?? null,
        primary_remarks: primaryRemarksInput.trim() || null,
        secondary_remarks: secondaryRemarksInput.trim() || null,
        primary_voluntary_demographic: primaryDemographic.trim() || null,
        secondary_voluntary_demographic: secondaryDemographic.trim() || null,
      });
      setFullResult(result);
    } catch (err) {
      setCompareError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to analyze and compare candidates."
      );
    } finally {
      setIsComparing(false);
    }
  }

  async function submitDecision(
    findingId: string,
    statusValue: "accepted" | "dismissed" | "needs_more_evidence"
  ) {
    if (reviewRationale.trim().length < 5) {
      setReviewError(
        "Enter a brief rationale (min 5 characters) to record decision."
      );
      return;
    }
    setReviewError(null);
    setSubmittingId(findingId);
    try {
      await onReviewFinding(findingId, {
        review_status: statusValue,
        reviewed_by: reviewerName.trim() || "HR Lead",
        review_rationale: reviewRationale.trim(),
      });
      setReviewRationale("");
    } catch (err) {
      setReviewError(
        err instanceof Error ? err.message : "Failed to save review decision."
      );
    } finally {
      setSubmittingId(null);
    }
  }

  const primaryFinding = comparison?.findings[0] ?? null;
  const take = fullResult?.claras_take ?? null;
  const findings: AsymmetryFinding[] = fullResult?.asymmetry_findings ?? [];

  return (
    <section
      aria-labelledby="comparison-panel-heading"
      className="space-y-6 rounded-[20px] border border-[#E7E7E7] bg-[#FFFFFF] p-6 shadow-[0_14px_34px_-12px_rgba(20,20,20,0.09)]"
    >
      {/* Top Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E7E7] pb-4">
        <div className="flex items-center gap-2.5">
          <ScaleIcon className="h-5 w-5 text-[#141414]" />
          <div>
            <h2
              id="comparison-panel-heading"
              className="text-base font-bold text-[#141414]"
            >
              Evaluation Standard &amp; Subtle Bias Comparison
            </h2>
            <p className="text-xs text-[#7A7A7A]">
              {primaryName} vs. {secondaryName} · Grounded against the shared approved role rubric (no inferred demographics, no ranking)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowVoluntaryDemo((prev) => !prev)}
            className="rounded-full border border-[#E7E7E7] bg-[#FFFFFF] px-3.5 py-2 text-xs font-medium text-[#141414] hover:border-[#141414]"
          >
            {showVoluntaryDemo ? "Hide Voluntary Demographics" : "Voluntary Demographics (Optional)"}
          </button>
          <button
            type="button"
            disabled={isComparing}
            onClick={() => void handleRunFullComparison()}
            className="rounded-full bg-[#141414] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#141414] disabled:opacity-50"
          >
            {isComparing
              ? `Analyzing ${primaryName} & ${secondaryName}...`
              : `Compare ${primaryName} & ${secondaryName}`}
          </button>
        </div>
      </div>

      {/* Inline Interview Remarks Inputs */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="space-y-1">
          <input
            type="text"
            value={primaryRemarksInput}
            onChange={(e) => setPrimaryRemarksInput(e.target.value)}
            placeholder={`Evaluator remarks for ${primaryName}...`}
            className="w-full rounded-xl border border-[#E7E7E7] bg-[#FFFFFF] px-3.5 py-2 text-xs text-[#141414] placeholder:text-[#7A7A7A] focus:border-[#141414] focus:bg-[#FFFFFF] focus:outline-none"
          />
          {!primaryRemarksInput.trim() ? (
            <p className="text-[11px] text-[#7A7A7A]">
              No interviewer remarks available for {primaryName}.
            </p>
          ) : null}
        </div>
        <div className="space-y-1">
          <input
            type="text"
            value={secondaryRemarksInput}
            onChange={(e) => setSecondaryRemarksInput(e.target.value)}
            placeholder={`Evaluator remarks for ${secondaryName}...`}
            className="w-full rounded-xl border border-[#E7E7E7] bg-[#FFFFFF] px-3.5 py-2 text-xs text-[#141414] placeholder:text-[#7A7A7A] focus:border-[#141414] focus:bg-[#FFFFFF] focus:outline-none"
          />
          {!secondaryRemarksInput.trim() ? (
            <p className="text-[11px] text-[#7A7A7A]">
              No interviewer remarks available for {secondaryName}.
            </p>
          ) : null}
        </div>
      </div>

      {/* Optional Separately Supplied Voluntary Demographics */}
      {showVoluntaryDemo ? (
        <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[#E7E7E7] bg-[#FFFFFF] p-4 md:grid-cols-2">
          <div>
            <label className="block text-[11px] font-semibold text-[#141414]">
              {primaryName} — Voluntarily Reported (Optional)
            </label>
            <input
              type="text"
              value={primaryDemographic}
              onChange={(e) => setPrimaryDemographic(e.target.value)}
              placeholder="e.g., Woman, Man, Non-binary, or leave blank"
              className="mt-1 w-full rounded-lg border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-1.5 text-xs text-[#141414] focus:border-[#141414] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#141414]">
              {secondaryName} — Voluntarily Reported (Optional)
            </label>
            <input
              type="text"
              value={secondaryDemographic}
              onChange={(e) => setSecondaryDemographic(e.target.value)}
              placeholder="e.g., Woman, Man, Non-binary, or leave blank"
              className="mt-1 w-full rounded-lg border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-1.5 text-xs text-[#141414] focus:border-[#141414] focus:outline-none"
            />
          </div>
          <p className="text-[11px] text-[#7A7A7A] md:col-span-2">
            Clara never infers gender or protected attributes from candidate names or resumes. Only explicitly entered voluntary data is used to check for gender-associated asymmetry patterns.
          </p>
        </div>
      ) : null}

      {isComparing ? (
        <LoadingState
          label="Checking 5 subtle-bias & evaluation-standard dimensions"
          description="Comparing language asymmetry, assertiveness bias, unequal scrutiny, evidence asymmetry, and rubric consistency."
        />
      ) : null}

      {compareError ? (
        <ErrorBanner
          title="Comparison Failed"
          code="COMPARE_ERROR"
          message={compareError}
        />
      ) : null}

      {/* 4 Visualizations (Grayscale Charts) + Rubric-Mapped Evidence + ONE Clara Insight */}
      {fullResult ? (
        <>
          {fullResult.interview_conditions_note ? (
            <div className="rounded-xl border border-[#E7E7E7] bg-[#FFFFFF] px-4 py-2.5 text-xs text-[#7A7A7A]">
              <strong className="text-[#141414]">Interview Context:</strong>{" "}
              {fullResult.interview_conditions_note}
            </div>
          ) : null}

          {fullResult.rubric_evidence_mapping &&
          fullResult.rubric_evidence_mapping.length > 0 ? (
            <div className="overflow-x-auto rounded-2xl border border-[#E7E7E7] bg-[#FFFFFF]">
              <div className="border-b border-[#E7E7E7] px-4 py-3">
                <h3 className="text-xs font-bold uppercase tracking-wide text-[#141414]">
                  Rubric-Mapped Resume &amp; Transcript Evidence (v{fullResult.rubric_version})
                </h3>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E7E7E7] bg-[#FFFFFF] text-[#7A7A7A]">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Requirement</th>
                    <th className="px-4 py-2.5 font-semibold">{primaryName} Evidence</th>
                    <th className="px-4 py-2.5 font-semibold">{secondaryName} Evidence</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E7E7]">
                  {fullResult.rubric_evidence_mapping.map((item) => (
                    <tr key={item.competency_key} className="align-top">
                      <td className="px-4 py-3 font-semibold text-[#141414]">
                        {item.requirement}
                      </td>
                      <td className="px-4 py-3 space-y-1 text-[#141414]">
                        <p className="text-[11px] font-semibold">
                          Coverage: {item.primary_coverage.toUpperCase()}
                          {item.primary_evaluator_score !== null &&
                          item.primary_evaluator_score !== undefined
                            ? ` · Score ${item.primary_evaluator_score}/4`
                            : ""}
                        </p>
                        <p className="text-[11px] text-[#7A7A7A]">
                          <strong>Resume:</strong> {item.primary_resume_excerpt}
                        </p>
                        <p className="text-[11px] text-[#7A7A7A]">
                          <strong>
                            Transcript
                            {item.primary_transcript_timestamp
                              ? ` (${item.primary_transcript_timestamp})`
                              : ""}
                            :
                          </strong>{" "}
                          {item.primary_transcript_excerpt}
                        </p>
                        <p className="text-[11px] text-[#7A7A7A]">
                          <strong>Remarks:</strong>{" "}
                          {item.primary_evaluator_remarks ||
                            `No interviewer remarks available for ${primaryName}.`}
                        </p>
                      </td>
                      <td className="px-4 py-3 space-y-1 text-[#141414]">
                        <p className="text-[11px] font-semibold">
                          Coverage: {item.secondary_coverage.toUpperCase()}
                          {item.secondary_evaluator_score !== null &&
                          item.secondary_evaluator_score !== undefined
                            ? ` · Score ${item.secondary_evaluator_score}/4`
                            : ""}
                        </p>
                        <p className="text-[11px] text-[#7A7A7A]">
                          <strong>Resume:</strong> {item.secondary_resume_excerpt}
                        </p>
                        <p className="text-[11px] text-[#7A7A7A]">
                          <strong>
                            Transcript
                            {item.secondary_transcript_timestamp
                              ? ` (${item.secondary_transcript_timestamp})`
                              : ""}
                            :
                          </strong>{" "}
                          {item.secondary_transcript_excerpt}
                        </p>
                        <p className="text-[11px] text-[#7A7A7A]">
                          <strong>Remarks:</strong>{" "}
                          {item.secondary_evaluator_remarks ||
                            `No interviewer remarks available for ${secondaryName}.`}
                        </p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* 1. Grounded Rubric Score Breakdown */}
            <div className="rounded-2xl border border-[#E7E7E7] bg-[#FFFFFF] p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wide text-[#141414]">
                  Persisted Rubric Scores (0–4)
                </h3>
                <div className="flex items-center gap-3 text-[11px] font-semibold">
                  <span className="inline-flex items-center gap-1 text-[#141414]">
                    <span className="h-2 w-2 rounded-full bg-[#141414]" />
                    {primaryName}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#7A7A7A]">
                    <span className="h-2 w-2 rounded-full bg-[#7A7A7A]" />
                    {secondaryName}
                  </span>
                </div>
              </div>
              {scoreChartData.length > 0 ? (
                <div className="mt-3 h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={scoreChartData}
                      margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E7E7E7" />
                      <XAxis
                        dataKey="competency"
                        tick={{ fontSize: 10, fill: "#7A7A7A" }}
                        axisLine={{ stroke: "#E7E7E7" }}
                        tickLine={false}
                      />
                      <YAxis
                        domain={[0, 4]}
                        ticks={[0, 1, 2, 3, 4]}
                        tick={{ fontSize: 10, fill: "#7A7A7A" }}
                        axisLine={{ stroke: "#E7E7E7" }}
                        tickLine={false}
                      />
                      <Tooltip contentStyle={{ fontSize: 11, borderRadius: 10 }} />
                      <Bar dataKey={primaryName} fill="#141414" radius={[4, 4, 0, 0]} />
                      <Bar
                        dataKey={secondaryName}
                        fill="#7A7A7A"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="mt-4 rounded-xl border border-dashed border-[#E7E7E7] bg-[#F6F6F6] p-4 text-xs text-[#7A7A7A]">
                  <p className="font-semibold text-[#141414]">Not Assessed — No Formal Rubric Scores Yet</p>
                  <p className="mt-1">
                    No numeric evaluator scores have been entered or imported for this pair. Import a scorecard CSV/XLSX or enter human rubric scores to populate this chart.
                  </p>
                </div>
              )}
            </div>

            {/* 2. Resume & Experience Comparison */}
            <div className="rounded-2xl border border-[#E7E7E7] bg-[#FFFFFF] p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wide text-[#141414]">
                  Resume &amp; Experience Evidence
                </h3>
                <span className="text-[11px] text-[#7A7A7A]">
                  {primarySkills.length} vs {secondarySkills.length} skills
                </span>
              </div>
              <div className="mt-3 h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={resumeComparisonData}
                    layout="vertical"
                    margin={{ top: 0, right: 12, left: 10, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7E7E7" />
                    <XAxis type="number" hide />
                    <YAxis
                      type="category"
                      dataKey="metric"
                      width={120}
                      tick={{ fontSize: 10, fill: "#141414" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip contentStyle={{ fontSize: 11, borderRadius: 10 }} />
                    <Bar dataKey={primaryName} fill="#141414" radius={[0, 4, 4, 0]} />
                    <Bar
                      dataKey={secondaryName}
                      fill="#7A7A7A"
                      radius={[0, 4, 4, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* 3. Transcript & Remarks Evidence Depth */}
            <div className="rounded-2xl border border-[#E7E7E7] bg-[#FFFFFF] p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wide text-[#141414]">
                  Transcript &amp; Remarks Coverage
                </h3>
                <span className="text-[11px] text-[#7A7A7A]">
                  Words &amp; turns
                </span>
              </div>
              <div className="mt-3 h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={[
                      {
                        metric: "Transcript Words",
                        [primaryName]: (primaryInterview.verified_transcript ?? "").split(/\s+/).filter(Boolean).length,
                        [secondaryName]: (secondaryInterview.verified_transcript ?? "").split(/\s+/).filter(Boolean).length,
                      },
                      {
                        metric: "Remarks Words",
                        [primaryName]: primaryRemarksInput.split(/\s+/).filter(Boolean).length,
                        [secondaryName]: secondaryRemarksInput.split(/\s+/).filter(Boolean).length,
                      },
                      {
                        metric: "Turns",
                        [primaryName]: (primaryInterview.transcript_turns ?? []).length,
                        [secondaryName]: (secondaryInterview.transcript_turns ?? []).length,
                      },
                    ]}
                    margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7E7E7" />
                    <XAxis
                      dataKey="metric"
                      tick={{ fontSize: 10, fill: "#7A7A7A" }}
                      axisLine={{ stroke: "#E7E7E7" }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 10, fill: "#7A7A7A" }}
                      axisLine={{ stroke: "#E7E7E7" }}
                      tickLine={false}
                    />
                    <Tooltip contentStyle={{ fontSize: 11, borderRadius: 10 }} />
                    <Bar dataKey={primaryName} fill="#141414" radius={[4, 4, 0, 0]} />
                    <Bar dataKey={secondaryName} fill="#7A7A7A" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* 4. Evaluation Consistency Signals */}
            <div className="rounded-2xl border border-[#E7E7E7] bg-[#FFFFFF] p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wide text-[#141414]">
                  Evaluation Consistency Signals
                </h3>
                <span className="text-[11px] text-[#7A7A7A]">
                  {findings.filter((f) => f.status === "flagged").length} flagged
                </span>
              </div>
              <div className="mt-3 h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={findings.map((f) => ({
                      dimension: f.label.split(" ").slice(0, 2).join(" "),
                      Flagged: f.status === "flagged" ? 1 : 0,
                      Aligned: f.status === "aligned" ? 1 : 0,
                    }))}
                    margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7E7E7" />
                    <XAxis
                      dataKey="dimension"
                      tick={{ fontSize: 10, fill: "#7A7A7A" }}
                      axisLine={{ stroke: "#E7E7E7" }}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, 1]}
                      ticks={[0, 1]}
                      tick={{ fontSize: 10, fill: "#7A7A7A" }}
                      axisLine={{ stroke: "#E7E7E7" }}
                      tickLine={false}
                    />
                    <Tooltip contentStyle={{ fontSize: 11, borderRadius: 10 }} />
                    <Bar dataKey="Flagged" fill="#141414" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Aligned" fill="#A3A3A3" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* ONE Card Containing Clara's Bias Insight */}
          <section
            aria-label="Clara's Evaluation Standard and Risk Assessment"
            className="rounded-[20px] border border-[#141414] bg-[#141414] p-6 text-white shadow-[0_18px_40px_-14px_rgba(20,20,20,0.45)]"
          >
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="space-y-2.5 lg:max-w-3xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-white">
                    Clara&apos;s Bias &amp; Integrity Insight
                  </span>
                  {take ? (
                    <StatusBadge
                      variant={take.risk_level === "high" ? "black" : "neutral"}
                      label={`${take.risk_level.toUpperCase()} RISK`}
                      showDot
                    />
                  ) : null}
                </div>

                <h3 className="text-base font-bold text-white">
                  {take?.headline ?? `Comparison Complete (${primaryName} & ${secondaryName})`}
                </h3>

                <p className="text-sm leading-6 text-white/90">
                  {take?.summary ?? ""}
                </p>

                {take?.legitimate_differences_note ? (
                  <p className="text-xs text-[#D4D4D4]">
                    <span className="font-semibold text-white">
                      Performance vs. Standard:{" "}
                    </span>
                    {take.legitimate_differences_note}
                  </p>
                ) : null}

                {take?.gender_pattern_note ? (
                  <p className="rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs text-white">
                    {take.gender_pattern_note}
                  </p>
                ) : null}

                {take?.recommended_action ? (
                  <p className="text-xs text-[#D4D4D4]">
                    <span className="font-semibold text-white">
                      Recommended Review:{" "}
                    </span>
                    {take.recommended_action}
                  </p>
                ) : null}
              </div>

              <button
                type="button"
                onClick={() =>
                  openTalkToClara({
                    question: `Explain any subtle evaluation asymmetries detected between ${primaryName} and ${secondaryName}, distinguishing legitimate differences from unequal standards.`,
                    autoSend: true,
                    recordId: primaryInterview.id,
                    recordType: "interview",
                  })
                }
                className="shrink-0 rounded-full border border-white/25 bg-[#FFFFFF] px-5 py-2.5 text-xs font-semibold text-[#141414] transition-colors hover:bg-[#E7E7E7]"
              >
                Discuss with Clara
              </button>
            </div>

            {fullResult.asymmetry_findings.length > 0 ? (
              <div className="mt-5 space-y-3 border-t border-white/15 pt-5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-white/75">
                  Hiring Evaluation Integrity Findings ({fullResult.asymmetry_findings.length})
                </p>
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  {fullResult.asymmetry_findings.map((item, idx) => (
                    <div
                      key={`${item.category}-${idx}`}
                      className="rounded-2xl border border-white/15 bg-white/5 p-4 text-xs space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-white">{item.label}</span>
                        <span className="rounded-full border border-white/25 px-2 py-0.5 text-[10px] font-semibold uppercase text-white">
                          {item.severity} · {item.status}
                        </span>
                      </div>
                      {item.linked_requirement ? (
                        <p className="text-[11px] text-[#D4D4D4]">
                          <span className="font-semibold text-white">Dimension: </span>
                          {item.linked_requirement}
                        </p>
                      ) : null}
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div className="rounded-xl border border-white/10 bg-black/30 p-2.5">
                          <p className="text-[10px] font-semibold uppercase text-[#A3A3A3]">
                            {primaryName} Remark
                          </p>
                          <p className="mt-1 text-white/90">&ldquo;{item.primary_excerpt}&rdquo;</p>
                        </div>
                        <div className="rounded-xl border border-white/10 bg-black/30 p-2.5">
                          <p className="text-[10px] font-semibold uppercase text-[#A3A3A3]">
                            {secondaryName} Remark
                          </p>
                          <p className="mt-1 text-white/90">&ldquo;{item.secondary_excerpt}&rdquo;</p>
                        </div>
                      </div>
                      <p className="text-white/90">
                        <span className="font-semibold text-white">Observed Difference &amp; Why It Matters: </span>
                        {item.explanation}
                      </p>
                      <p className="text-[#D4D4D4]">
                        <span className="font-semibold text-white">Alternative Legitimate Explanations: </span>
                        {item.performance_vs_standard_note}
                      </p>
                      <p className="text-[#D4D4D4]">
                        <span className="font-semibold text-white">Recommended Human Review: </span>
                        {item.recommended_investigation}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {primaryFinding && primaryFinding.review_status === "open" ? (
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/15 pt-4">
                <input
                  type="text"
                  value={reviewerName}
                  onChange={(e) => setReviewerName(e.target.value)}
                  placeholder="Reviewer"
                  className="w-32 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs text-white placeholder:text-white/50 focus:outline-none"
                />
                <input
                  type="text"
                  value={reviewRationale}
                  onChange={(e) => setReviewRationale(e.target.value)}
                  placeholder="Human review rationale..."
                  className="min-w-[220px] flex-1 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs text-white placeholder:text-white/50 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={submittingId === primaryFinding.id}
                  onClick={() => void submitDecision(primaryFinding.id, "accepted")}
                  className="rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-[#141414] hover:bg-[#E7E7E7] disabled:opacity-50"
                >
                  Accept
                </button>
                <button
                  type="button"
                  disabled={submittingId === primaryFinding.id}
                  onClick={() =>
                    void submitDecision(primaryFinding.id, "dismissed")
                  }
                  className="rounded-full border border-white/25 px-3.5 py-1.5 text-xs font-semibold text-white hover:border-white disabled:opacity-50"
                >
                  Dismiss
                </button>
                {reviewError ? (
                  <span className="text-xs text-white">{reviewError}</span>
                ) : null}
              </div>
            ) : null}
          </section>
        </>
      ) : null}
    </section>
  );
}
