"use client";

import type { WorkforceAvailableFilters } from "@/types/api";

interface WorkforceFilterBarProps {
  available: WorkforceAvailableFilters;
  period: string;
  department: string;
  jobFamily: string;
  level: string;
  minCohortSize: number;
  isLoading: boolean;
  onPeriodChange: (value: string) => void;
  onDepartmentChange: (value: string) => void;
  onJobFamilyChange: (value: string) => void;
  onLevelChange: (value: string) => void;
  onMinCohortSizeChange: (value: number) => void;
  onApply: () => void;
  onReset: () => void;
}

export function WorkforceFilterBar({
  available,
  period,
  department,
  jobFamily,
  level,
  minCohortSize,
  isLoading,
  onPeriodChange,
  onDepartmentChange,
  onJobFamilyChange,
  onLevelChange,
  onMinCohortSizeChange,
  onApply,
  onReset,
}: WorkforceFilterBarProps) {
  return (
    <section
      aria-label="Workforce analytics filters"
      className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-4 shadow-xs space-y-3"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6 lg:items-end">
        <div>
          <label
            htmlFor="wf-period"
            className="block text-xs font-semibold uppercase tracking-wide text-[#526987]"
          >
            Period
          </label>
          <select
            id="wf-period"
            value={period}
            onChange={(e) => onPeriodChange(e.target.value)}
            disabled={isLoading}
            className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 py-2 text-sm text-[#0F172A]"
          >
            <option value="">All Periods</option>
            {available.periods.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="wf-department"
            className="block text-xs font-semibold uppercase tracking-wide text-[#526987]"
          >
            Department
          </label>
          <select
            id="wf-department"
            value={department}
            onChange={(e) => onDepartmentChange(e.target.value)}
            disabled={isLoading}
            className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 py-2 text-sm text-[#0F172A]"
          >
            <option value="">All Departments</option>
            {available.departments.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="wf-job-family"
            className="block text-xs font-semibold uppercase tracking-wide text-[#526987]"
          >
            Job Family
          </label>
          <select
            id="wf-job-family"
            value={jobFamily}
            onChange={(e) => onJobFamilyChange(e.target.value)}
            disabled={isLoading}
            className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 py-2 text-sm text-[#0F172A]"
          >
            <option value="">All Job Families</option>
            {available.job_families.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="wf-level"
            className="block text-xs font-semibold uppercase tracking-wide text-[#526987]"
          >
            Level
          </label>
          <select
            id="wf-level"
            value={level}
            onChange={(e) => onLevelChange(e.target.value)}
            disabled={isLoading}
            className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 py-2 text-sm text-[#0F172A]"
          >
            <option value="">All Levels</option>
            {available.levels.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="wf-min-cohort"
            className="block text-xs font-semibold uppercase tracking-wide text-[#526987]"
          >
            Min Cohort Size
          </label>
          <input
            id="wf-min-cohort"
            type="number"
            min={1}
            max={100}
            value={minCohortSize}
            onChange={(e) => {
              const parsed = Number.parseInt(e.target.value, 10);
              onMinCohortSizeChange(
                Number.isNaN(parsed) ? 10 : Math.min(100, Math.max(1, parsed))
              );
            }}
            disabled={isLoading}
            className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-[#FFFFFF] px-2.5 py-2 text-sm text-[#0F172A]"
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onApply}
            disabled={isLoading}
            className="flex-1 rounded-md border border-[#183B63] bg-[#183B63] px-3 py-2 text-xs font-medium text-white hover:bg-[#152F4D] disabled:opacity-50"
          >
            Apply
          </button>
          <button
            type="button"
            onClick={onReset}
            disabled={isLoading}
            className="rounded-md border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#0F172A] hover:border-[#183B63] disabled:opacity-50"
          >
            Reset
          </button>
        </div>
      </div>
    </section>
  );
}
