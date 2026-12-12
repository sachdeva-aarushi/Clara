"use client";

import { useEffect, useState } from "react";
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  StatusBadge,
} from "@/components/shared";
import {
  BarChart3Icon,
  InfoIcon,
  RefreshCwIcon,
} from "@/components/shared/icons";
import {
  ApiClientError,
  explainWorkforceAnalytics,
  getWorkforcePayGap,
  getWorkforceRepresentation,
} from "@/lib/api/client";
import type {
  PayGapAnalyticsResponse,
  RepresentationAnalyticsResponse,
  WorkforceAnalyticsRequest,
  WorkforceExplainResponse,
} from "@/types/api";
import { PayGapSection } from "./PayGapSection";
import { RepresentationAndFunnelSection } from "./RepresentationAndFunnelSection";
import { WorkforceFilterBar } from "./WorkforceFilterBar";

interface ErrorState {
  code?: string;
  message: string;
  detail?: string | null;
}

function toErrorState(err: unknown, fallback: string): ErrorState {
  if (err instanceof ApiClientError) {
    return {
      code: err.code,
      message: err.message,
      detail: typeof err.details === "string" ? err.details : null,
    };
  }
  return {
    code: "UNKNOWN_ERROR",
    message: err instanceof Error ? err.message : fallback,
  };
}

export function WorkforceEquityWorkspace() {
  const [period, setPeriod] = useState<string>("");
  const [department, setDepartment] = useState<string>("");
  const [jobFamily, setJobFamily] = useState<string>("");
  const [level, setLevel] = useState<string>("");
  const [minCohortSize, setMinCohortSize] = useState<number>(10);

  const [payGap, setPayGap] = useState<PayGapAnalyticsResponse | null>(null);
  const [representation, setRepresentation] =
    useState<RepresentationAnalyticsResponse | null>(null);
  const [explanation, setExplanation] =
    useState<WorkforceExplainResponse | null>(null);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isExplaining, setIsExplaining] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<ErrorState | null>(null);
  const [explainError, setExplainError] = useState<ErrorState | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    Promise.all([
      getWorkforcePayGap({}, controller.signal),
      getWorkforceRepresentation({}, controller.signal),
    ])
      .then(([payRes, repRes]) => {
        if (!active) {
          return;
        }
        setPayGap(payRes);
        setRepresentation(repRes);
        setMinCohortSize(payRes.min_cohort_size);
        setLoadError(null);
      })
      .catch((err) => {
        if (!active || controller.signal.aborted) {
          return;
        }
        setLoadError(
          toErrorState(err, "Unable to load workforce equity analytics.")
        );
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  function buildPayload(overrides?: { reset?: boolean }): WorkforceAnalyticsRequest {
    if (overrides?.reset) {
      return { min_cohort_size: 10 };
    }
    return {
      period: period || null,
      department: department || null,
      job_family: jobFamily || null,
      level: level || null,
      min_cohort_size: minCohortSize,
    };
  }

  async function loadAnalytics(payload: WorkforceAnalyticsRequest) {
    setIsLoading(true);
    setLoadError(null);
    setExplanation(null);
    setExplainError(null);
    try {
      const [payRes, repRes] = await Promise.all([
        getWorkforcePayGap(payload),
        getWorkforceRepresentation(payload),
      ]);
      setPayGap(payRes);
      setRepresentation(repRes);
    } catch (err) {
      setLoadError(
        toErrorState(err, "Unable to refresh workforce equity analytics.")
      );
    } finally {
      setIsLoading(false);
    }
  }

  async function handleExplain() {
    setIsExplaining(true);
    setExplainError(null);
    try {
      const res = await explainWorkforceAnalytics(buildPayload());
      setExplanation(res);
    } catch (err) {
      setExplainError(
        toErrorState(err, "Unable to generate plain-language narrative.")
      );
    } finally {
      setIsExplaining(false);
    }
  }

  const available = payGap?.available_filters ??
    representation?.available_filters ?? {
      periods: [],
      departments: [],
      job_families: [],
      levels: [],
      demographic_groups: [],
    };

  const hasData =
    payGap !== null &&
    representation !== null &&
    (payGap.data_coverage.total_records > 0 ||
      representation.funnel_coverage.total_records > 0);

  return (
    <div className="space-y-6">
      <section
        aria-label="Synthetic Data and Descriptive Scope Disclosure"
        className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-4 shadow-xs flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"
      >
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded border border-[#0F766E]/30 bg-[#0F766E]/10 text-[#0F766E]">
            <InfoIcon className="h-4 w-4" />
          </div>
          <div className="space-y-1 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge variant="teal" label="Synthetic demo data" showDot />
              <StatusBadge
                variant="navy"
                label={`Small-Cohort Rule: n >= ${payGap?.min_cohort_size ?? minCohortSize}`}
              />
            </div>
            <p className="text-[#0F172A] font-medium">
              {payGap?.synthetic_notice ??
                "Synthetic demo data only (Northstar Technologies). Metrics do not represent real-world employees or applicants."}
            </p>
            <p className="text-[#526987]">
              {payGap?.descriptive_disclaimer ??
                "Descriptive workforce aggregates only. Observed gaps or conversion differences highlight areas for human review and do not establish causation or unlawful discrimination."}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadAnalytics(buildPayload())}
          disabled={isLoading}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:border-[#183B63] disabled:opacity-50"
        >
          <RefreshCwIcon className="h-3.5 w-3.5" />
          <span>Refresh</span>
        </button>
      </section>

      <WorkforceFilterBar
        available={available}
        period={period}
        department={department}
        jobFamily={jobFamily}
        level={level}
        minCohortSize={minCohortSize}
        isLoading={isLoading}
        onPeriodChange={setPeriod}
        onDepartmentChange={setDepartment}
        onJobFamilyChange={setJobFamily}
        onLevelChange={setLevel}
        onMinCohortSizeChange={setMinCohortSize}
        onApply={() => void loadAnalytics(buildPayload())}
        onReset={() => {
          setPeriod("");
          setDepartment("");
          setJobFamily("");
          setLevel("");
          setMinCohortSize(10);
          void loadAnalytics(buildPayload({ reset: true }));
        }}
      />

      {loadError ? (
        <ErrorBanner
          title="Unable to compute workforce metrics"
          code={loadError.code}
          message={loadError.message}
          detail={loadError.detail}
          onRetry={() => void loadAnalytics(buildPayload())}
        />
      ) : null}

      {isLoading ? (
        <LoadingState
          label="Computing deterministic workforce metrics"
          description="Aggregating employee compensation, leadership representation, progression, and hiring-funnel counts in Python/Pandas."
        />
      ) : !hasData ? (
        <EmptyState
          icon={<BarChart3Icon className="h-5 w-5" />}
          badgeLabel="No Matching Records"
          badgeVariant="neutral"
          title="No workforce records matched the selected filters"
          description="Reset filters or run the backend seed script (python -m app.seed.run) to populate Northstar Technologies synthetic workforce data."
          actions={[
            { label: "Return to Overview", href: "/", variant: "secondary" },
          ]}
        />
      ) : (
        <div className="space-y-6">
          <section
            aria-label="Data Coverage and Quality Notes"
            className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-4 shadow-xs space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-[#526987]">
                Data Coverage &amp; Quality Summary
              </h2>
              <button
                type="button"
                onClick={() => void handleExplain()}
                disabled={isExplaining}
                className="rounded-md border border-[#183B63] bg-[#183B63] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#152F4D] disabled:opacity-50"
              >
                {isExplaining
                  ? "Drafting Summary..."
                  : "Generate Plain-Language Narrative (Groq)"}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 text-xs">
              <div className="rounded border border-[#CBD5E1] bg-[#F8FAFC] p-2.5">
                <p className="text-[#526987]">Employees in Scope</p>
                <p className="mt-0.5 font-mono text-sm font-semibold text-[#0F172A]">
                  {payGap.data_coverage.total_records}
                </p>
              </div>
              <div className="rounded border border-[#CBD5E1] bg-[#F8FAFC] p-2.5">
                <p className="text-[#526987]">Self-Reported Coverage</p>
                <p className="mt-0.5 font-mono text-sm font-semibold text-[#0F172A]">
                  {payGap.data_coverage.coverage_pct.toFixed(1)}%
                </p>
              </div>
              <div className="rounded border border-[#CBD5E1] bg-[#F8FAFC] p-2.5">
                <p className="text-[#526987]">Undisclosed</p>
                <p className="mt-0.5 font-mono text-sm font-semibold text-[#0F172A]">
                  {payGap.data_coverage.undisclosed_count}
                </p>
              </div>
              <div className="rounded border border-[#CBD5E1] bg-[#F8FAFC] p-2.5">
                <p className="text-[#526987]">Missing Salary Rows</p>
                <p className="mt-0.5 font-mono text-sm font-semibold text-[#0F172A]">
                  {payGap.data_coverage.missing_compensation_count}
                </p>
              </div>
              <div className="rounded border border-[#CBD5E1] bg-[#F8FAFC] p-2.5">
                <p className="text-[#526987]">Funnel Records</p>
                <p className="mt-0.5 font-mono text-sm font-semibold text-[#0F172A]">
                  {representation.funnel_coverage.total_records}
                </p>
              </div>
            </div>

            {payGap.data_coverage.data_quality_notes.length > 0 ? (
              <ul className="list-disc space-y-1 pl-5 text-xs text-[#526987]">
                {payGap.data_coverage.data_quality_notes.map((note, idx) => (
                  <li key={idx}>{note}</li>
                ))}
              </ul>
            ) : null}
          </section>

          {explainError ? (
            <ErrorBanner
              title={
                explainError.code === "CONFIGURATION_ERROR"
                  ? "Groq AI Provider Not Configured"
                  : "Narrative Generation Failed"
              }
              code={explainError.code}
              message={explainError.message}
              detail={explainError.detail}
            />
          ) : null}

          {explanation ? (
            <section
              aria-label="Plain-Language Narrative Summary"
              className="rounded-md border border-[#0F766E]/40 bg-[#FFFFFF] p-5 shadow-xs space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#CBD5E1] pb-2">
                <h2 className="font-serif text-base font-normal text-[#0F172A]">
                  Plain-Language Narrative (Grounded in Computed Aggregates)
                </h2>
                <code className="font-mono text-[11px] text-[#526987]">
                  {explanation.ai_provider}/{explanation.ai_model}
                </code>
              </div>
              <p className="text-sm leading-6 text-[#0F172A]">
                {explanation.summary}
              </p>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3 text-xs">
                <div>
                  <p className="font-semibold uppercase tracking-wide text-[#526987]">
                    Key Observations
                  </p>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-[#0F172A]">
                    {explanation.key_observations.map((obs, i) => (
                      <li key={i}>{obs}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="font-semibold uppercase tracking-wide text-[#526987]">
                    Data Limitations
                  </p>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-[#526987]">
                    {explanation.data_limitations.map((lim, i) => (
                      <li key={i}>{lim}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="font-semibold uppercase tracking-wide text-[#0F766E]">
                    Recommended Follow-Ups
                  </p>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-[#0F172A]">
                    {explanation.recommended_follow_ups.map((rec, i) => (
                      <li key={i}>{rec}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>
          ) : null}

          <PayGapSection data={payGap} />
          <RepresentationAndFunnelSection data={representation} />
        </div>
      )}
    </div>
  );
}
