"use client";

import { useEffect, useState } from "react";
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  StatusBadge,
} from "@/components/shared";
import { InfoIcon, ShieldCheckIcon } from "@/components/shared/icons";
import {
  ApiClientError,
  explainWorkforceAnalytics,
  getWorkforceIntelligence,
  getWorkforcePayGap,
  getWorkforceRepresentation,
} from "@/lib/api/client";
import type {
  PayGapAnalyticsResponse,
  RepresentationAnalyticsResponse,
  WorkforceAnalyticsRequest,
  WorkforceExplainResponse,
  WorkforceIntelligenceResponse,
  WorkforceSectionTab,
} from "@/types/api";
import { WorkforceCompensationTab } from "./WorkforceCompensationTab";
import { WorkforceFilterBar } from "./WorkforceFilterBar";
import { WorkforceFindingsTab } from "./WorkforceFindingsTab";
import { WorkforceHiringTab } from "./WorkforceHiringTab";
import { WorkforceLeadershipTab } from "./WorkforceLeadershipTab";
import { WorkforceOverviewTab } from "./WorkforceOverviewTab";
import { WorkforceRepresentationTab } from "./WorkforceRepresentationTab";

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

const SECTION_TABS: ReadonlyArray<{
  id: WorkforceSectionTab;
  label: string;
}> = [
  { id: "overview", label: "Overview" },
  { id: "compensation", label: "Compensation Analysis" },
  { id: "representation", label: "Gender Representation" },
  { id: "leadership", label: "Leadership & Progression" },
  { id: "hiring", label: "Hiring Analytics" },
  { id: "findings", label: "Anomalies & Findings" },
];

export function WorkforceEquityWorkspace() {
  const [activeTab, setActiveTab] = useState<WorkforceSectionTab>("overview");
  const [period, setPeriod] = useState<string>("");
  const [department, setDepartment] = useState<string>("");
  const [jobFamily, setJobFamily] = useState<string>("");
  const [level, setLevel] = useState<string>("");
  const [minCohortSize, setMinCohortSize] = useState<number>(10);

  const [payGap, setPayGap] = useState<PayGapAnalyticsResponse | null>(null);
  const [representation, setRepresentation] =
    useState<RepresentationAnalyticsResponse | null>(null);
  const [intelligence, setIntelligence] =
    useState<WorkforceIntelligenceResponse | null>(null);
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
    ])
      .then(([payRes, repRes, intRes]) => {
        if (!active) return;
        setPayGap(payRes);
        setRepresentation(repRes);
        setIntelligence(intRes);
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
      min_cohort_size: minCohortSize,
    };
  }

  async function loadAnalytics(payload: WorkforceAnalyticsRequest) {
    setIsLoading(true);
    setLoadError(null);
    setExplanation(null);
    setExplainError(null);
    try {
      const [payRes, repRes, intRes] = await Promise.all([
        getWorkforcePayGap(payload),
        getWorkforceRepresentation(payload),
        getWorkforceIntelligence(payload),
      ]);
      setPayGap(payRes);
      setRepresentation(repRes);
      setIntelligence(intRes);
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

  function handleResetFilters() {
    setPeriod("");
    setDepartment("");
    setJobFamily("");
    setLevel("");
    setMinCohortSize(10);
    void loadAnalytics(buildPayload({ reset: true }));
  }

  const availableFilters = payGap?.available_filters ?? {
    periods: [],
    departments: [],
    job_families: [],
    levels: [],
    demographic_groups: [],
  };

  const hasData =
    payGap !== null &&
    representation !== null &&
    intelligence !== null &&
    (payGap.data_coverage.total_records > 0 ||
      representation.funnel_coverage.total_records > 0);

  const findingCount = intelligence?.findings.length ?? 0;
  const highFindingCount = intelligence?.finding_counts_by_severity.high ?? 0;

  return (
    <div className="space-y-6">
      {/* Guardrail & Synthetic Disclosure Strip */}
      <div className="rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-4 shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08)] transition-all duration-200">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <ShieldCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#EF6131]" />
            <p className="text-xs leading-5 text-[#7A7A7A]">
              {payGap?.synthetic_notice ??
                "Synthetic demo data only (Northstar Technologies). All compensation, representation, progression, and funnel metrics are computed deterministically in Python/Pandas from aggregate records."}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <StatusBadge variant="teal" label="Synthetic demo data" showDot />
            <StatusBadge
              variant="navy"
              label={`Min cohort ${payGap?.min_cohort_size ?? minCohortSize}`}
            />
          </div>
        </div>
      </div>

      {/* Filters */}
      <WorkforceFilterBar
        available={availableFilters}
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
        onReset={handleResetFilters}
      />

      {/* 6-Section Navigation Bar */}
      <nav
        aria-label="Workforce Equity sections"
        className="flex gap-1.5 overflow-x-auto rounded-md border border-[#E7E7E7] bg-[#FFFFFF] p-1.5 shadow-xs"
      >
        {SECTION_TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex shrink-0 items-center gap-2 rounded px-3.5 py-2 text-xs font-medium transition-colors ${
                isActive
                  ? "bg-[#141414] text-white"
                  : "text-[#141414] hover:bg-[#F6F6F6] hover:text-[#141414]"
              }`}
            >
              <span>{tab.label}</span>
              {tab.id === "findings" && findingCount > 0 ? (
                <span
                  className={`inline-flex items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                    isActive
                      ? "bg-white text-[#141414]"
                      : highFindingCount > 0
                        ? "bg-[#EF6131] text-white"
                        : "bg-[#EF6131] text-white"
                  }`}
                >
                  {findingCount}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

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
          {activeTab === "overview" ? (
            <WorkforceOverviewTab
              payGap={payGap}
              representation={representation}
              intelligence={intelligence}
              onSelectTab={setActiveTab}
            />
          ) : null}

          {activeTab === "compensation" ? (
            <WorkforceCompensationTab
              payGap={payGap}
              baseVsBonus={intelligence.base_vs_bonus}
              compensationFindings={intelligence.findings.filter(
                (f) => f.category === "compensation_difference"
              )}
              onInspectFindings={() => setActiveTab("findings")}
            />
          ) : null}

          {activeTab === "representation" ? (
            <WorkforceRepresentationTab
              representation={representation}
              departmentRepresentation={intelligence.department_representation}
              jobFamilyRepresentation={intelligence.job_family_representation}
            />
          ) : null}

          {activeTab === "leadership" ? (
            <WorkforceLeadershipTab
              representation={representation}
              managementVsExecutive={intelligence.management_vs_executive}
            />
          ) : null}

          {activeTab === "hiring" ? (
            <WorkforceHiringTab representation={representation} />
          ) : null}

          {activeTab === "findings" ? (
            <WorkforceFindingsTab
              findings={intelligence.findings}
              explanation={explanation}
              isExplaining={isExplaining}
              explainError={explainError}
              onExplain={() => void handleExplain()}
              onJumpToSection={(tab) => setActiveTab(tab)}
            />
          ) : null}

          <div className="flex items-start gap-2 rounded-md border border-[#E7E7E7] bg-[#F6F6F6] px-4 py-3 text-xs text-[#7A7A7A]">
            <InfoIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#141414]" />
            <span>{payGap.descriptive_disclaimer}</span>
          </div>
        </>
      ) : null}
    </div>
  );
}
