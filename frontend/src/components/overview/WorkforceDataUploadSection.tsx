"use client";

import Link from "next/link";
import { useEffect, useState, type ChangeEvent } from "react";
import {
  analyzeWorkforceImports,
  archiveWorkforceImport,
  commitWorkforceImport,
  listWorkforceImports,
  previewWorkforceImport,
} from "@/lib/api/client";
import { StatusBadge } from "@/components/shared";
import { UploadIcon, XIcon } from "@/components/shared/icons";
import type {
  WorkforceAnalyzeImportsResponse,
  WorkforceDatasetType,
  WorkforceImportListResponse,
  WorkforceImportSummary,
} from "@/types/api";

interface WorkforceDataUploadSectionProps {
  onAnalyzed?: () => void;
}

const DATASET_META: ReadonlyArray<{
  type: WorkforceDatasetType;
  title: string;
  subtitle: string;
  fields: string[];
}> = [
  {
    type: "roster",
    title: "1. Employee Master Roster / Census",
    subtitle: "Core employee identity, gender, level, department, tenure & status",
    fields: [
      "employee_id",
      "gender",
      "job_level",
      "department",
      "job_title",
      "job_family",
      "hire_date",
      "tenure",
      "location",
      "manager_id",
      "employment_status",
    ],
  },
  {
    type: "compensation",
    title: "2. Compensation Ledger",
    subtitle: "Base salary, bonus, equity, band, grade, compa-ratio & currency",
    fields: [
      "employee_id",
      "effective_date",
      "base_salary",
      "bonus",
      "stock_or_equity_compensation",
      "salary_band",
      "salary_grade",
      "compa_ratio",
      "currency",
    ],
  },
  {
    type: "progression",
    title: "3. Promotion & Career Progression History",
    subtitle: "Promotions, level transitions, performance ratings & exit dates",
    fields: [
      "employee_id",
      "event_date",
      "previous_job_level",
      "current_job_level",
      "previous_title",
      "current_title",
      "performance_rating",
      "time_in_role",
      "promotion_status",
      "promotion_application_outcome",
      "exit_date",
    ],
  },
];

export function WorkforceDataUploadSection({
  onAnalyzed,
}: WorkforceDataUploadSectionProps) {
  const [importsData, setImportsData] =
    useState<WorkforceImportListResponse | null>(null);
  const [previewItem, setPreviewItem] = useState<WorkforceImportSummary | null>(
    null
  );
  const [mappingDraft, setMappingDraft] = useState<Record<string, string>>({});
  const [showHistory, setShowHistory] = useState(false);

  const [uploadingType, setUploadingType] =
    useState<WorkforceDatasetType | null>(null);
  const [committing, setCommitting] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analyzeResult, setAnalyzeResult] =
    useState<WorkforceAnalyzeImportsResponse | null>(null);

  async function refreshImports() {
    try {
      const res = await listWorkforceImports();
      setImportsData(res);
    } catch {
      // ignore initial load error
    }
  }

  useEffect(() => {
    let active = true;
    listWorkforceImports()
      .then((res) => {
        if (active) setImportsData(res);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  async function handleFileUpload(
    type: WorkforceDatasetType,
    e: ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    setUploadingType(type);
    try {
      const preview = await previewWorkforceImport(type, file);
      setPreviewItem(preview);
      setMappingDraft(preview.column_mapping);
      await refreshImports();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to preview CSV file."
      );
    } finally {
      setUploadingType(null);
    }
  }

  async function handleCommitPreview() {
    if (!previewItem) return;
    setError(null);
    setCommitting(true);
    try {
      await commitWorkforceImport(previewItem.id, {
        column_mapping: mappingDraft,
        replace_active: true,
      });
      setPreviewItem(null);
      await refreshImports();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to import dataset."
      );
    } finally {
      setCommitting(false);
    }
  }

  async function handleRemoveActive(importId: string) {
    setError(null);
    try {
      await archiveWorkforceImport(importId);
      await refreshImports();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to remove dataset."
      );
    }
  }

  async function handleAnalyzeWorkforce() {
    setError(null);
    setAnalyzing(true);
    try {
      const res = await analyzeWorkforceImports();
      setAnalyzeResult(res);
      onAnalyzed?.();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to analyze workforce datasets."
      );
    } finally {
      setAnalyzing(false);
    }
  }

  const activeByType = importsData?.active_by_type ?? {};
  const hasRoster = Boolean(activeByType.roster);

  return (
    <section
      aria-labelledby="workforce-intake-heading"
      className="space-y-5 rounded-[20px] border border-[#E7E7E7] bg-[#FFFFFF] p-6 shadow-[0_12px_30px_-10px_rgba(20,20,20,0.08)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E7E7] pb-4">
        <div>
          <h2
            id="workforce-intake-heading"
            className="text-base font-bold text-[#141414]"
          >
            Workforce Data Upload &amp; Pipeline
          </h2>
          <p className="mt-0.5 text-xs text-[#7A7A7A]">
            Connect Employee Roster, Compensation Ledger, and Career Progression CSVs via employee_id with column mapping and version history
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowHistory((prev) => !prev)}
            className="rounded-full border border-[#E7E7E7] bg-[#F6F6F6] px-3.5 py-2 text-xs font-semibold text-[#141414] hover:border-[#141414]"
          >
            {showHistory
              ? "Hide Import History"
              : `Import History (${importsData?.items.length ?? 0})`}
          </button>
          <button
            type="button"
            disabled={analyzing || !hasRoster}
            onClick={() => void handleAnalyzeWorkforce()}
            className="rounded-full bg-[#141414] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#333333] disabled:opacity-50"
          >
            {analyzing ? "Analysing Workforce Data..." : "Analyse Workforce Data"}
          </button>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-[#141414] bg-[#F6F6F6] px-4 py-3 text-xs font-medium text-[#141414]"
        >
          {error}
        </div>
      ) : null}

      {analyzeResult ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#141414] bg-[#141414] px-5 py-4 text-xs text-white">
          <div>
            <p className="font-bold">{analyzeResult.message}</p>
            <p className="mt-0.5 text-[#D4D4D4]">
              Snapshot: {analyzeResult.snapshot_period} · Unmatched compensation:{" "}
              {analyzeResult.unmatched_compensation_ids.length} · Unmatched progression:{" "}
              {analyzeResult.unmatched_progression_ids.length}
            </p>
          </div>
          <Link
            href="/workforce-equity"
            className="rounded-full bg-white px-4 py-1.5 font-semibold text-[#141414] hover:bg-[#E7E7E7]"
          >
            Open Workforce Equity →
          </Link>
        </div>
      ) : null}

      {/* 3 Individual Upload Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {DATASET_META.map((meta) => {
          const active = activeByType[meta.type] ?? null;
          const isUploading = uploadingType === meta.type;

          return (
            <article
              key={meta.type}
              className="flex flex-col justify-between rounded-2xl border border-[#E7E7E7] bg-[#F6F6F6] p-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-[#141414]">
                      {meta.title}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-[#7A7A7A]">
                      {meta.subtitle}
                    </p>
                  </div>
                  <StatusBadge
                    variant={active ? "black" : "neutral"}
                    label={active ? `v${active.dataset_version} Imported` : "Not Uploaded"}
                  />
                </div>

                {active ? (
                  <div className="space-y-1.5 rounded-xl border border-[#E7E7E7] bg-[#FFFFFF] p-3 text-[11px]">
                    <div className="flex items-center justify-between font-semibold text-[#141414]">
                      <span className="truncate pr-2">{active.file_name}</span>
                      <span>{active.record_count} rows</span>
                    </div>
                    <p className="text-[#7A7A7A]">
                      {active.detected_columns.length} columns detected ·{" "}
                      {active.validation_summary.warnings.length === 0
                        ? "Validation clean"
                        : `${active.validation_summary.warnings.length} warning(s)`}
                    </p>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-[#D4D4D4] bg-[#FFFFFF] p-3 text-[11px] text-[#7A7A7A]">
                    Expected key: <code className="font-mono text-[#141414]">employee_id</code> ·{" "}
                    {meta.fields.length} mappable fields
                  </div>
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E7E7] pt-3">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#141414] px-3.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#333333]">
                  <UploadIcon className="h-3 w-3" />
                  <span>
                    {isUploading
                      ? "Validating..."
                      : active
                        ? "Replace CSV"
                        : "Upload CSV"}
                  </span>
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    disabled={isUploading}
                    onChange={(e) => void handleFileUpload(meta.type, e)}
                    className="sr-only"
                  />
                </label>

                {active ? (
                  <button
                    type="button"
                    onClick={() => void handleRemoveActive(active.id)}
                    className="rounded-full border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-1.5 text-[11px] font-semibold text-[#141414] hover:border-[#141414]"
                  >
                    Remove
                  </button>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>

      {/* Collapsible Import History */}
      {showHistory && importsData ? (
        <div className="overflow-x-auto rounded-xl border border-[#E7E7E7]">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F6F6F6] text-[10px] font-semibold uppercase text-[#7A7A7A]">
              <tr>
                <th className="px-3 py-2">Dataset</th>
                <th className="px-3 py-2">Version</th>
                <th className="px-3 py-2">File</th>
                <th className="px-3 py-2">Rows</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Uploaded</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E7E7]">
              {importsData.items.map((item) => (
                <tr key={item.id}>
                  <td className="px-3 py-2 font-semibold capitalize text-[#141414]">
                    {item.dataset_type}
                  </td>
                  <td className="px-3 py-2 text-[#7A7A7A]">
                    v{item.dataset_version}
                  </td>
                  <td className="px-3 py-2 text-[#141414]">{item.file_name}</td>
                  <td className="px-3 py-2 text-[#7A7A7A]">
                    {item.record_count}
                  </td>
                  <td className="px-3 py-2">
                    <StatusBadge
                      variant={item.is_active ? "black" : "neutral"}
                      label={item.is_active ? "Active" : item.status}
                    />
                  </td>
                  <td className="px-3 py-2 text-[#7A7A7A]">
                    {new Date(item.created_at).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {/* Column Mapping & Preview Modal */}
      {previewItem ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="csv-mapping-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-[20px] border border-[#E7E7E7] bg-[#FFFFFF] shadow-[0_24px_60px_-16px_rgba(20,20,20,0.3)]">
            <div className="flex items-center justify-between bg-[#141414] px-6 py-4 text-white">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D4D4D4]">
                  Column Mapping &amp; Validation Preview
                </p>
                <h3
                  id="csv-mapping-modal-title"
                  className="text-base font-bold"
                >
                  {previewItem.file_name} ({previewItem.record_count} rows)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                aria-label="Close mapping preview"
                className="rounded-full border border-white/20 p-1.5 text-white"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-5 p-6 text-xs">
              {previewItem.validation_summary.warnings.length > 0 ? (
                <div className="rounded-xl border border-[#141414] bg-[#F6F6F6] p-3.5">
                  <p className="font-bold text-[#141414]">
                    Validation Warnings
                  </p>
                  <ul className="mt-1 list-disc pl-4 text-[#141414]">
                    {previewItem.validation_summary.warnings.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="rounded-xl border border-[#E7E7E7] bg-[#F6F6F6] p-3 font-medium text-[#141414]">
                  All required columns and employee_id checks passed.
                </div>
              )}

              <div>
                <p className="mb-2 font-bold text-[#141414]">
                  Map CSV Columns to Clara Schema
                </p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {(
                    DATASET_META.find((m) => m.type === previewItem.dataset_type)
                      ?.fields ?? []
                  ).map((targetField) => (
                    <label
                      key={targetField}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#E7E7E7] bg-[#F6F6F6] px-3 py-2"
                    >
                      <span className="font-mono text-[11px] font-semibold text-[#141414]">
                        {targetField}
                      </span>
                      <select
                        value={mappingDraft[targetField] ?? ""}
                        onChange={(e) =>
                          setMappingDraft((prev) => ({
                            ...prev,
                            [targetField]: e.target.value,
                          }))
                        }
                        className="rounded-lg border border-[#E7E7E7] bg-[#FFFFFF] px-2 py-1 text-[11px] text-[#141414]"
                      >
                        <option value="">— Unmapped —</option>
                        {previewItem.detected_columns.map((col) => (
                          <option key={col} value={col}>
                            {col}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              </div>

              {previewItem.preview_rows.length > 0 ? (
                <div>
                  <p className="mb-2 font-bold text-[#141414]">
                    Preview (First {previewItem.preview_rows.length} Rows)
                  </p>
                  <div className="overflow-x-auto rounded-xl border border-[#E7E7E7]">
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-[#F6F6F6] text-[#7A7A7A]">
                        <tr>
                          {Object.keys(previewItem.preview_rows[0]).map((k) => (
                            <th key={k} className="px-2.5 py-2 font-semibold">
                              {k}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E7E7E7]">
                        {previewItem.preview_rows.map((row, rIdx) => (
                          <tr key={rIdx}>
                            {Object.keys(previewItem.preview_rows[0]).map(
                              (k) => (
                                <td
                                  key={k}
                                  className="px-2.5 py-1.5 text-[#141414]"
                                >
                                  {String(row[k] ?? "")}
                                </td>
                              )
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}

              <div className="flex items-center justify-end gap-2 border-t border-[#E7E7E7] pt-4">
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  className="rounded-full border border-[#E7E7E7] px-4 py-2 font-semibold text-[#141414]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={committing}
                  onClick={() => void handleCommitPreview()}
                  className="rounded-full bg-[#141414] px-5 py-2 font-semibold text-white hover:bg-[#333333] disabled:opacity-50"
                >
                  {committing ? "Importing..." : "Confirm & Import Dataset"}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
