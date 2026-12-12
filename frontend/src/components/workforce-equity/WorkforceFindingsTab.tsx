"use client";

import { useState } from "react";
import { EmptyState, ErrorBanner, StatusBadge } from "@/components/shared";
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  ShieldCheckIcon,
} from "@/components/shared/icons";
import type {
  WorkforceExplainResponse,
  WorkforceFindingCategory,
  WorkforceIntelligenceFinding,
  WorkforceSectionTab,
} from "@/types/api";

interface WorkforceFindingsTabProps {
  findings: WorkforceIntelligenceFinding[];
  explanation: WorkforceExplainResponse | null;
  isExplaining: boolean;
  explainError: { code?: string; message: string } | null;
  onExplain: () => void;
  onJumpToSection: (tab: WorkforceSectionTab) => void;
}

const CATEGORY_LABELS: Record<WorkforceFindingCategory, string> = {
  compensation_difference: "Compensation Difference",
  leadership_underrepresentation: "Leadership Underrepresentation",
  promotion_disparity: "Promotion Disparity",
  hiring_conversion_difference: "Hiring Conversion",
  unusual_pattern: "Data & Cohort Pattern",
};

export function WorkforceFindingsTab({
  findings,
  explanation,
  isExplaining,
  explainError,
  onExplain,
  onJumpToSection,
}: WorkforceFindingsTabProps) {
  const [severityFilter, setSeverityFilter] = useState<
    "all" | "high" | "medium" | "low"
  >("all");
  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(
    findings[0]?.id ?? null
  );

  const filteredFindings = findings.filter((f) =>
    severityFilter === "all" ? true : f.severity === severityFilter
  );

  const activeFinding =
    filteredFindings.find((f) => f.id === selectedFindingId) ??
    filteredFindings[0] ??
    null;

  return (
    <div className="space-y-6">
      {/* Interactive Findings Explorer */}
      <section className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-lg font-normal text-[#0F172A]">
              Clara&apos;s Workforce Findings
            </h2>
            <p className="mt-0.5 text-xs text-[#526987]">
              Deterministic anomalies across compensation, leadership, promotions, hiring conversion, and cohort coverage
            </p>
          </div>

          <div className="inline-flex rounded-md border border-[#CBD5E1] bg-[#F8FAFC] p-0.5 text-xs">
            {(["all", "high", "medium", "low"] as const).map((sev) => (
              <button
                key={sev}
                type="button"
                onClick={() => setSeverityFilter(sev)}
                className={`rounded px-2.5 py-1 font-medium capitalize transition-colors ${
                  severityFilter === sev
                    ? "bg-[#183B63] text-white"
                    : "text-[#526987] hover:text-[#0F172A]"
                }`}
              >
                {sev} (
                {sev === "all"
                  ? findings.length
                  : findings.filter((f) => f.severity === sev).length}
                )
              </button>
            ))}
          </div>
        </div>

        {filteredFindings.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No workforce findings in this filter"
              description="Adjust your severity filter or workforce slice filters to inspect deterministic findings."
            />
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Clickable Findings List */}
            <ul className="space-y-2.5 lg:col-span-5">
              {filteredFindings.map((finding) => {
                const isSelected = activeFinding?.id === finding.id;
                return (
                  <li key={finding.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedFindingId(finding.id)}
                      className={`w-full rounded-md border p-3.5 text-left transition-colors ${
                        isSelected
                          ? "border-[#183B63] bg-[#F8FAFC]"
                          : "border-[#CBD5E1] bg-[#FFFFFF] hover:border-[#183B63]"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <StatusBadge
                          variant={
                            finding.severity === "high"
                              ? "critical"
                              : finding.severity === "medium"
                                ? "warning"
                                : "neutral"
                          }
                          label={finding.severity.toUpperCase()}
                          showDot
                        />
                        <span className="text-[11px] font-medium text-[#526987]">
                          n={finding.sample_size}
                        </span>
                      </div>
                      <p className="mt-2 text-xs font-semibold text-[#0F172A]">
                        {finding.title}
                      </p>
                      <p className="mt-1 text-[11px] text-[#526987]">
                        {CATEGORY_LABELS[finding.category]} ·{" "}
                        <span className="font-medium text-[#183B63]">
                          {finding.metric_value}
                        </span>
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>

            {/* Finding Detail Panel */}
            {activeFinding ? (
              <div className="rounded-md border border-[#CBD5E1] bg-[#F8FAFC] p-5 lg:col-span-7">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge
                      variant={
                        activeFinding.severity === "high"
                          ? "critical"
                          : activeFinding.severity === "medium"
                            ? "warning"
                            : "neutral"
                      }
                      label={`${activeFinding.severity.toUpperCase()} SEVERITY`}
                      showDot
                    />
                    <StatusBadge
                      variant="navy"
                      label={CATEGORY_LABELS[activeFinding.category]}
                    />
                  </div>
                  <span className="text-xs font-medium text-[#526987]">
                    Sample Size: n={activeFinding.sample_size}
                  </span>
                </div>

                <h3 className="mt-3 font-serif text-lg font-normal text-[#0F172A]">
                  {activeFinding.title}
                </h3>
                <p className="mt-1 text-xs font-medium text-[#183B63]">
                  Affected Cohort: {activeFinding.affected_cohort} ·{" "}
                  {activeFinding.metric_value}
                </p>

                <div className="mt-4 space-y-2">
                  <p className="text-[11px] font-semibold tracking-wide text-[#526987] uppercase">
                    Deterministic Evidence
                  </p>
                  <ul className="space-y-1.5">
                    {activeFinding.evidence.map((ev) => (
                      <li
                        key={ev}
                        className="rounded border border-[#CBD5E1] bg-[#FFFFFF] px-3 py-2 text-xs leading-5 text-[#0F172A]"
                      >
                        {ev}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-4 rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-3.5">
                  <p className="text-[11px] font-semibold tracking-wide text-[#526987] uppercase">
                    Recommended Investigation
                  </p>
                  <p className="mt-1 text-xs leading-5 text-[#0F172A]">
                    {activeFinding.recommended_investigation}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-1.5 text-[11px] text-[#526987]">
                    <ShieldCheckIcon className="h-3.5 w-3.5 text-[#0F766E]" />
                    Descriptive metric only; does not establish causation or legal discrimination.
                  </span>
                  <button
                    type="button"
                    onClick={() => onJumpToSection(activeFinding.section_tab)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#183B63] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#152F4D]"
                  >
                    <span>Open Related Section</span>
                    <ArrowRightIcon className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </section>

      {/* Groq Plain-Language Explanation */}
      <section className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-lg font-normal text-[#0F172A]">
              Executive Narrative Summary (Groq)
            </h2>
            <p className="mt-0.5 text-xs text-[#526987]">
              Generates a plain-language explanation strictly from already-computed aggregate metrics and data-quality notes
            </p>
          </div>
          <button
            type="button"
            onClick={onExplain}
            disabled={isExplaining}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#183B63] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#152F4D] disabled:opacity-60"
          >
            <AlertTriangleIcon className="h-3.5 w-3.5" />
            <span>
              {isExplaining
                ? "Generating Narrative..."
                : "Explain Computed Metrics"}
            </span>
          </button>
        </div>

        {explainError ? (
          <div className="mt-4">
            <ErrorBanner
              title="Narrative Generation Unavailable"
              code={explainError.code}
              message={explainError.message}
              onRetry={onExplain}
            />
          </div>
        ) : null}

        {explanation ? (
          <div className="mt-4 space-y-4 rounded-md border border-[#CBD5E1] bg-[#F8FAFC] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatusBadge
                variant="teal"
                label={`${explanation.ai_provider} · ${explanation.ai_model}`}
                showDot
              />
              <span className="text-[11px] text-[#526987]">
                Min cohort: {explanation.min_cohort_size}
              </span>
            </div>

            <p className="text-sm leading-6 text-[#0F172A]">
              {explanation.summary}
            </p>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div>
                <p className="text-[11px] font-semibold tracking-wide text-[#526987] uppercase">
                  Key Observations
                </p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs leading-5 text-[#0F172A]">
                  {explanation.key_observations.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="text-[11px] font-semibold tracking-wide text-[#526987] uppercase">
                  Data Limitations
                </p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs leading-5 text-[#0F172A]">
                  {explanation.data_limitations.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="text-[11px] font-semibold tracking-wide text-[#526987] uppercase">
                  Recommended Follow-Ups
                </p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs leading-5 text-[#0F172A]">
                  {explanation.recommended_follow_ups.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
