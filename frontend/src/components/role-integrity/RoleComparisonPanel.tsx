"use client";

import type { FindingResponse } from "@/types/api";

interface RoleComparisonPanelProps {
  originalDescription: string;
  revisedDescription: string;
  onRevisedChange: (value: string) => void;
  highlightedFinding: FindingResponse | null;
}

function renderHighlightedOriginal(
  text: string,
  finding: FindingResponse | null
) {
  if (!finding) {
    return <span>{text}</span>;
  }

  const start = Math.max(0, Math.min(finding.char_start, text.length));
  const end = Math.max(start, Math.min(finding.char_end, text.length));
  if (start >= end) {
    return <span>{text}</span>;
  }

  const before = text.slice(0, start);
  const match = text.slice(start, end);
  const after = text.slice(end);

  return (
    <>
      <span>{before}</span>
      <mark className="rounded-xs border border-[#B45309]/40 bg-[#B45309]/15 px-0.5 text-[#0F172A]">
        {match}
      </mark>
      <span>{after}</span>
    </>
  );
}

export function RoleComparisonPanel({
  originalDescription,
  revisedDescription,
  onRevisedChange,
  highlightedFinding,
}: RoleComparisonPanelProps) {
  return (
    <section
      aria-labelledby="comparison-heading"
      className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-5 shadow-xs space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#CBD5E1] pb-3">
        <div>
          <h2
            id="comparison-heading"
            className="font-serif text-lg font-normal text-[#0F172A]"
          >
            Original vs. Revised Role Brief
          </h2>
          <p className="mt-0.5 text-xs text-[#526987]">
            Original wording remains immutable for traceability. Edit the
            revised brief before approving.
          </p>
        </div>
        {highlightedFinding ? (
          <span className="rounded border border-[#B45309]/30 bg-[#B45309]/10 px-2 py-1 text-xs font-medium text-[#B45309]">
            Highlighting span chars {highlightedFinding.char_start}–
            {highlightedFinding.char_end}
          </span>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="flex flex-col space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-[#526987]">
              Original Job Description (Read-Only)
            </span>
            <span className="text-xs text-[#526987]">
              {originalDescription.length} chars
            </span>
          </div>
          <div className="min-h-[300px] max-h-[460px] overflow-y-auto whitespace-pre-wrap rounded-md border border-[#CBD5E1] bg-[#F8FAFC] p-3.5 text-sm leading-6 text-[#0F172A]">
            {renderHighlightedOriginal(originalDescription, highlightedFinding)}
          </div>
        </div>

        <div className="flex flex-col space-y-2">
          <div className="flex items-center justify-between">
            <label
              htmlFor="revised-role-brief"
              className="text-xs font-semibold uppercase tracking-wide text-[#183B63]"
            >
              Proposed / Approved Revised Brief (Editable)
            </label>
            <span className="text-xs text-[#526987]">
              {revisedDescription.length} chars
            </span>
          </div>
          <textarea
            id="revised-role-brief"
            value={revisedDescription}
            onChange={(e) => onRevisedChange(e.target.value)}
            rows={14}
            className="min-h-[300px] w-full flex-1 rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-3.5 text-sm leading-6 text-[#0F172A] focus:border-[#183B63] focus:outline-none"
          />
        </div>
      </div>
    </section>
  );
}
