"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ErrorBanner,
  LoadingState,
} from "@/components/shared";
import {
  ArrowRightIcon,
  RefreshCwIcon,
  SearchIcon,
} from "@/components/shared/icons";
import { ApiClientError, getOverview } from "@/lib/api/client";
import type { HiringOperationsOverviewResponse } from "@/types/api";
import { ActiveRecruitmentTable } from "./ActiveRecruitmentTable";
import { CandidateInterviewIntakeSection } from "./CandidateInterviewIntakeSection";
import { OverviewChartsSection } from "./OverviewChartsSection";
import { OverviewKpiGrid } from "./OverviewKpiGrid";
import { WorkforceDataUploadSection } from "./WorkforceDataUploadSection";

export function HiringOperationsDashboard() {
  const [selectedDepartment, setSelectedDepartment] = useState<string>("");
  const [selectedStage, setSelectedStage] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const [data, setData] = useState<HiringOperationsOverviewResponse | null>(
    null
  );
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [refreshNonce, setRefreshNonce] = useState<number>(0);

  const triggerReload = useCallback((department: string) => {
    setLoading(true);
    setError(null);
    setSelectedDepartment(department);
    setRefreshNonce((prev) => prev + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    getOverview(
      { department: selectedDepartment || null },
      controller.signal
    )
      .then((result) => {
        if (!active) return;
        setData(result);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        if (err instanceof ApiClientError) {
          setError(err.message);
        } else {
          setError("Unable to load hiring operations data.");
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [selectedDepartment, refreshNonce]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredRecruitment = useMemo(() => {
    if (!data) return [];
    return data.active_recruitment.filter((item) => {
      if (selectedStage && item.stage !== selectedStage) return false;
      if (!normalizedQuery) return true;
      return (
        item.position.toLowerCase().includes(normalizedQuery) ||
        item.department.toLowerCase().includes(normalizedQuery) ||
        item.hiring_manager.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [data, normalizedQuery, selectedStage]);

  const filteredCandidates = useMemo(() => {
    if (!data) return [];
    return data.candidate_activity.filter((item) => {
      if (!normalizedQuery) return true;
      return (
        item.display_name.toLowerCase().includes(normalizedQuery) ||
        item.applied_position.toLowerCase().includes(normalizedQuery) ||
        item.application_stage.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [data, normalizedQuery]);

  const filteredInterviews = useMemo(() => {
    if (!data) return [];
    return data.interviews.filter((item) => {
      if (!normalizedQuery) return true;
      return (
        item.candidate_name.toLowerCase().includes(normalizedQuery) ||
        item.position.toLowerCase().includes(normalizedQuery) ||
        item.interviewer.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [data, normalizedQuery]);

  const filteredFindings = useMemo(() => {
    if (!data) return [];
    return data.integrity_monitoring.filter((item) => {
      if (!normalizedQuery) return true;
      return (
        item.description.toLowerCase().includes(normalizedQuery) ||
        item.category.toLowerCase().includes(normalizedQuery) ||
        item.stage_label.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [data, normalizedQuery]);

  const hasActiveFilters =
    Boolean(selectedDepartment) ||
    Boolean(selectedStage) ||
    Boolean(normalizedQuery);

  return (
    <div className="space-y-6">
      {/* Filter & Operations Action Bar */}
      <section
        aria-label="Dashboard filters and quick actions"
        className="rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-4 shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08)] transition-all duration-200"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#7A7A7A]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search roles, candidates, findings..."
                aria-label="Search hiring operations"
                className="w-56 rounded-md border border-[#E7E7E7] bg-[#FFFFFF] py-1.5 pr-3 pl-8 text-xs text-[#141414] placeholder:text-[#7A7A7A] focus:border-[#141414] focus:outline-none sm:w-64"
              />
            </div>

            <select
              value={selectedDepartment}
              onChange={(e) => triggerReload(e.target.value)}
              aria-label="Filter by department"
              className="rounded-md border border-[#E7E7E7] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#141414] focus:border-[#141414] focus:outline-none"
            >
              <option value="">All Departments</option>
              {(data?.departments ?? []).map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>

            <select
              value={selectedStage}
              onChange={(e) => setSelectedStage(e.target.value)}
              aria-label="Filter by recruitment stage"
              className="rounded-md border border-[#E7E7E7] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#141414] focus:border-[#141414] focus:outline-none"
            >
              <option value="">All Stages</option>
              {(data?.stages ?? []).map((stage) => (
                <option key={stage} value={stage}>
                  {stage}
                </option>
              ))}
            </select>

            {hasActiveFilters ? (
              <button
                type="button"
                onClick={() => {
                  setSelectedStage("");
                  setSearchQuery("");
                  triggerReload("");
                }}
                className="rounded-md border border-[#E7E7E7] bg-[#F6F6F6] px-2.5 py-1.5 text-xs font-medium text-[#141414] hover:border-[#141414]"
              >
                Reset
              </button>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => triggerReload(selectedDepartment)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#141414] hover:border-[#141414] disabled:opacity-60"
            >
              <RefreshCwIcon
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
              <span>Refresh</span>
            </button>

            <Link
              href="/role-integrity"
              className="inline-flex items-center gap-1.5 rounded-md bg-[#141414] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#141414]"
            >
              <span>Audit Role</span>
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </section>

      {error ? (
        <ErrorBanner
          title="Unable to load hiring operations"
          message={error}
          onRetry={() => triggerReload(selectedDepartment)}
        />
      ) : null}

      {loading && !data ? (
        <LoadingState label="Loading Northstar Technologies hiring operations..." />
      ) : null}

      {data ? (
        <>
          <OverviewKpiGrid
            kpis={data.kpis}
            totalFunnelRecords={data.aggregate_composition.total_funnel_records}
          />

          {/* Workforce Headcount & Leadership Representation Summary */}
          {data.workforce_summary ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-[18px] border border-[#141414] bg-[#141414] p-4 text-white shadow-[0_14px_32px_-10px_rgba(20,20,20,0.3)]">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#A3A3A3]">
                  Workforce Headcount
                </p>
                <p className="mt-2 text-3xl font-semibold">
                  {data.workforce_summary.workforce_headcount}
                </p>
                <p className="mt-1 text-[11px] text-[#D4D4D4]">
                  Persisted employee records
                </p>
              </div>
              <div className="rounded-[18px] border border-[#141414] bg-[#141414] p-4 text-white shadow-[0_14px_32px_-10px_rgba(20,20,20,0.3)]">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#A3A3A3]">
                  Leadership Representation
                </p>
                <p className="mt-2 text-3xl font-semibold">
                  {data.workforce_summary.leadership_representation_pct.toFixed(1)}%
                </p>
                <p className="mt-1 text-[11px] text-[#D4D4D4]">
                  Share of total workforce
                </p>
              </div>
              <div className="rounded-[18px] border border-[#141414] bg-[#141414] p-4 text-white shadow-[0_14px_32px_-10px_rgba(20,20,20,0.3)]">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#A3A3A3]">
                  Active CSV Datasets
                </p>
                <p className="mt-2 text-3xl font-semibold">
                  {data.workforce_summary.active_datasets_count} / 3
                </p>
                <p className="mt-1 text-[11px] text-[#D4D4D4]">
                  Connected via employee_id
                </p>
              </div>
            </div>
          ) : null}

          <OverviewChartsSection composition={data.aggregate_composition} />

          <ActiveRecruitmentTable items={filteredRecruitment} />

          <WorkforceDataUploadSection
            onAnalyzed={() => triggerReload(selectedDepartment)}
          />

          <CandidateInterviewIntakeSection
            onInterviewCreated={() => triggerReload(selectedDepartment)}
          />
        </>
      ) : null}
    </div>
  );
}
