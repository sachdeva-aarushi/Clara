"use client";

import { useEffect, useState } from "react";
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
} from "@/components/shared";
import { InfoIcon } from "@/components/shared/icons";
import {
  ApiClientError,
  explainWorkforceAnalytics,
  getFullWorkforceIntelligence,
  getWorkforceIntelligence,
  getWorkforcePayGap,
  getWorkforceRepresentation,
} from "@/lib/api/client";
import type {
  FullWorkforceIntelligenceResponse,
  PayGapAnalyticsResponse,
  RepresentationAnalyticsResponse,
  WorkforceAnalyticsRequest,
  WorkforceExplainResponse,
  WorkforceIntelligenceResponse,
} from "@/types/api";
import { WorkforceDataUploadSection } from "@/components/overview/WorkforceDataUploadSection";
import { WorkforceUnifiedDashboard } from "./WorkforceUnifiedDashboard";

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
  const [location, setLocation] = useState<string>("");
  const [minCohortSize, setMinCohortSize] = useState<number>(10);

  const [payGap, setPayGap] = useState<PayGapAnalyticsResponse | null>(null);
  const [representation, setRepresentation] =
    useState<RepresentationAnalyticsResponse | null>(null);
  const [intelligence, setIntelligence] =
    useState<WorkforceIntelligenceResponse | null>(null);
  const [fullIntel, setFullIntel] =
    useState<FullWorkforceIntelligenceResponse | null>(null);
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
      getWorkforceIntelligence({}, controller.signal),
      getFullWorkforceIntelligence({}, controller.signal),
    ])
      .then(([payRes, repRes, intRes, fullRes]) => {
        if (!active) return;
        setPayGap(payRes);
        setRepresentation(repRes);
        setIntelligence(intRes);
        setFullIntel(fullRes);
        setMinCohortSize(payRes.min_cohort_size);
        setLoadError(null);
      })
      .catch((err) => {
        if (!active || controller.signal.aborted) return;
        setLoadError(
          toErrorState(err, "Unable to load workforce equity analytics.")
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  function buildPayload(overrides?: {
    reset?: boolean;
  }): WorkforceAnalyticsRequest {
    if (overrides?.reset) {
      return { min_cohort_size: 10 };
    }
    return {
      period: period || null,
      department: department || null,
      job_family: jobFamily || null,
      level: level || null,
      location: location || null,
      min_cohort_size: minCohortSize,
    };
  }

  async function loadAnalytics(payload: WorkforceAnalyticsRequest) {
    setIsLoading(true);
    setLoadError(null);
    setExplanation(null);
    setExplainError(null);
    try {
      const [payRes, repRes, intRes, fullRes] = await Promise.all([
        getWorkforcePayGap(payload),
        getWorkforceRepresentation(payload),
        getWorkforceIntelligence(payload),
        getFullWorkforceIntelligence(payload),
      ]);
      setPayGap(payRes);
      setRepresentation(repRes);
      setIntelligence(intRes);
      setFullIntel(fullRes);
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

  const hasData =
    payGap !== null &&
    representation !== null &&
    intelligence !== null &&
    (payGap.data_coverage.total_records > 0 ||
      representation.funnel_coverage.total_records > 0);

  return (
    <div className="space-y-6">
      {loadError ? (
        <ErrorBanner
          title="Unable to Load Workforce Analytics"
          code={loadError.code}
          message={loadError.message}
          detail={loadError.detail}
          onRetry={() => void loadAnalytics(buildPayload())}
        />
      ) : null}

      {isLoading && !payGap ? (
        <LoadingState label="Computing deterministic workforce equity metrics..." />
      ) : null}

      {!isLoading && !loadError && !hasData ? (
        <EmptyState
          title="No workforce records match the active filters"
          description="Try resetting filters to view the seeded Northstar Technologies synthetic workforce and hiring-funnel dataset."
          actions={[]}
        />
      ) : null}

      {hasData && payGap && representation && intelligence ? (
        <>
          {explainError ? (
            <ErrorBanner
              title="Unable to Refresh AI Summary"
              code={explainError.code}
              message={explainError.message}
              detail={explainError.detail}
            />
          ) : null}
          <WorkforceUnifiedDashboard
            payGap={payGap}
            representation={representation}
            intelligence={intelligence}
            fullIntel={fullIntel}
            filters={{ period, department, jobFamily, level, location }}
            onFilterChange={(next) => {
              setPeriod(next.period);
              setDepartment(next.department);
              setJobFamily(next.jobFamily);
              setLevel(next.level);
              setLocation(next.location);
              void loadAnalytics({
                period: next.period || null,
                department: next.department || null,
                job_family: next.jobFamily || null,
                level: next.level || null,
                location: next.location || null,
                min_cohort_size: minCohortSize,
              });
            }}
            explanation={explanation}
            isExplaining={isExplaining}
            onExplain={() => void handleExplain()}
          />

          <WorkforceDataUploadSection
            onAnalyzed={() => void loadAnalytics(buildPayload())}
          />

          <div className="flex items-start gap-2 rounded-md border border-[#E7E7E7] bg-[#FFFFFF] px-4 py-3 text-xs text-[#7A7A7A]">
            <InfoIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#141414]" />
            <span>{payGap.descriptive_disclaimer}</span>
          </div>
        </>
      ) : null}
    </div>
  );
}
