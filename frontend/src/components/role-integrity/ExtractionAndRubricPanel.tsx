"use client";

import { StatusBadge, type StatusVariant } from "@/components/shared";
import type {
  CompetencyMapping,
  RoleExtractionData,
  RoleRubric,
  SeniorityAlignment,
} from "@/types/api";

interface ExtractionAndRubricPanelProps {
  extractedData: RoleExtractionData;
  competencies: CompetencyMapping[];
  rubric: RoleRubric;
}

const ALIGNMENT_VARIANTS: Record<SeniorityAlignment, StatusVariant> = {
  aligned: "ok",
  inflated: "critical",
  under_specified: "warning",
  mixed: "warning",
};

export function ExtractionAndRubricPanel({
  extractedData,
  competencies,
  rubric,
}: ExtractionAndRubricPanelProps) {
  const essentialReqs = extractedData.requirements.filter(
    (item) => item.classification === "essential"
  );
  const preferredReqs = extractedData.requirements.filter(
    (item) => item.classification === "preferred"
  );

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="extraction-heading"
        className="rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08)] transition-all duration-200 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E7E7] pb-3">
          <div>
            <h2
              id="extraction-heading"
              className="font-sans text-lg font-normal text-[#141414]"
            >
              Structured Criteria &amp; Seniority Alignment
            </h2>
            <p className="mt-0.5 text-xs text-[#7A7A7A]">
              Essential vs. preferred requirements, skills, responsibilities,
              and ambiguous wording grounded in source quotes.
            </p>
          </div>
          <StatusBadge
            variant={ALIGNMENT_VARIANTS[extractedData.seniority_assessment.alignment]}
            label={`Seniority: ${extractedData.seniority_assessment.alignment.replace(/_/g, " ")}`}
            showDot
          />
        </div>

        <div className="rounded-md border border-[#E7E7E7] bg-[#F6F6F6] p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-[#7A7A7A]">
              Seniority Assessment ({extractedData.seniority_assessment.stated_seniority})
            </span>
          </div>
          <p className="text-sm text-[#141414]">
            {extractedData.seniority_assessment.summary}
          </p>
          {extractedData.seniority_assessment.observed_signals.length > 0 ? (
            <div className="flex flex-wrap gap-2 pt-1">
              {extractedData.seniority_assessment.observed_signals.map(
                (signal, index) => (
                  <span
                    key={`${signal}-${index}`}
                    className="rounded border border-[#E7E7E7] bg-[#FFFFFF] px-2 py-0.5 text-xs text-[#7A7A7A]"
                  >
                    {signal}
                  </span>
                )
              )}
            </div>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[#141414]">
                Essential Requirements ({essentialReqs.length})
              </h3>
            </div>
            {essentialReqs.length === 0 ? (
              <p className="rounded border border-[#E7E7E7] bg-[#F6F6F6] p-3 text-xs text-[#7A7A7A]">
                No essential requirements extracted.
              </p>
            ) : (
              <ul className="space-y-2">
                {essentialReqs.map((req, idx) => (
                  <li
                    key={`${req.char_start}-${idx}`}
                    className="rounded border border-[#E7E7E7] bg-[#FFFFFF] p-3 text-sm"
                  >
                    <p className="font-medium text-[#141414]">{req.text}</p>
                    <p className="mt-1 text-xs text-[#7A7A7A]">
                      {req.justification_note}
                    </p>
                    <p className="mt-1.5 font-mono text-[11px] text-[#7A7A7A]">
                      Source ({req.char_start}–{req.char_end}): &ldquo;
                      {req.excerpt}&rdquo;
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[#EF6131]">
                Preferred Qualifications ({preferredReqs.length})
              </h3>
            </div>
            {preferredReqs.length === 0 ? (
              <p className="rounded border border-[#E7E7E7] bg-[#F6F6F6] p-3 text-xs text-[#7A7A7A]">
                No preferred qualifications extracted.
              </p>
            ) : (
              <ul className="space-y-2">
                {preferredReqs.map((req, idx) => (
                  <li
                    key={`${req.char_start}-${idx}`}
                    className="rounded border border-[#E7E7E7] bg-[#FFFFFF] p-3 text-sm"
                  >
                    <p className="font-medium text-[#141414]">{req.text}</p>
                    <p className="mt-1 text-xs text-[#7A7A7A]">
                      {req.justification_note}
                    </p>
                    <p className="mt-1.5 font-mono text-[11px] text-[#7A7A7A]">
                      Source ({req.char_start}–{req.char_end}): &ldquo;
                      {req.excerpt}&rdquo;
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#7A7A7A]">
              Core Responsibilities ({extractedData.responsibilities.length})
            </h3>
            <ul className="space-y-2">
              {extractedData.responsibilities.map((item, idx) => (
                <li
                  key={`${item.char_start}-${idx}`}
                  className="rounded border border-[#E7E7E7] bg-[#F6F6F6] p-3 text-sm text-[#141414]"
                >
                  <p>{item.text}</p>
                  <p className="mt-1 font-mono text-[11px] text-[#7A7A7A]">
                    chars {item.char_start}–{item.char_end}: &ldquo;
                    {item.excerpt}&rdquo;
                  </p>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#7A7A7A]">
              Extracted Skills ({extractedData.skills.length})
            </h3>
            <div className="overflow-x-auto rounded border border-[#E7E7E7]">
              <table className="min-w-full divide-y divide-[#E7E7E7] text-left text-xs">
                <thead className="bg-[#F6F6F6] text-[#7A7A7A]">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Skill</th>
                    <th className="px-3 py-2 font-semibold">Category</th>
                    <th className="px-3 py-2 font-semibold">Tier</th>
                    <th className="px-3 py-2 font-semibold">Span</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E7E7] bg-[#FFFFFF]">
                  {extractedData.skills.map((skill, idx) => (
                    <tr key={`${skill.name}-${idx}`}>
                      <td className="px-3 py-2 font-medium text-[#141414]">
                        {skill.name}
                      </td>
                      <td className="px-3 py-2 text-[#7A7A7A]">
                        {skill.category}
                      </td>
                      <td className="px-3 py-2">
                        <StatusBadge
                          variant={
                            skill.classification === "essential"
                              ? "navy"
                              : "teal"
                          }
                          label={skill.classification}
                        />
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px] text-[#7A7A7A]">
                        {skill.char_start}–{skill.char_end}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {extractedData.ambiguous_wording.length > 0 ? (
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#EF6131]">
              Ambiguous Wording Detected ({extractedData.ambiguous_wording.length})
            </h3>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {extractedData.ambiguous_wording.map((phrase, idx) => (
                <div
                  key={`${phrase.char_start}-${idx}`}
                  className="rounded border border-[#E7E7E7] bg-[#F6F6F6] p-3 text-xs space-y-1"
                >
                  <p className="font-semibold text-[#141414]">
                    &ldquo;{phrase.phrase}&rdquo;{" "}
                    <span className="font-mono font-normal text-[#7A7A7A]">
                      ({phrase.char_start}–{phrase.char_end})
                    </span>
                  </p>
                  <p className="text-[#7A7A7A]">{phrase.reason}</p>
                  <p className="text-[#EF6131]">
                    Clarification: {phrase.suggested_clarification}
                  </p>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      <section
        aria-labelledby="rubric-heading"
        className="rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08)] transition-all duration-200 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E7E7] pb-3">
          <div>
            <h2
              id="rubric-heading"
              className="font-sans text-lg font-normal text-[#141414]"
            >
              Observable Competencies &amp; Structured Interview Rubric
            </h2>
            <p className="mt-0.5 text-xs text-[#7A7A7A]">{rubric.summary}</p>
          </div>
          <StatusBadge variant="navy" label={`Rubric v${rubric.version}`} />
        </div>

        {competencies.length > 0 ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {competencies.map((comp) => (
              <div
                key={comp.key}
                className="rounded border border-[#E7E7E7] bg-[#F6F6F6] p-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#141414]">
                    {comp.name}
                  </h3>
                  <code className="font-mono text-[11px] text-[#7A7A7A]">
                    {comp.key}
                  </code>
                </div>
                <p className="text-xs text-[#7A7A7A]">{comp.description}</p>
                {comp.observable_signals.length > 0 ? (
                  <ul className="list-disc space-y-0.5 pl-4 pt-1 text-xs text-[#141414]">
                    {comp.observable_signals.map((sig, i) => (
                      <li key={i}>{sig}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ))}
          </div>
        ) : null}

        <div className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[#7A7A7A]">
            Structured Interview Rubric ({rubric.criteria.length} criteria)
          </h3>
          {rubric.criteria.map((criterion, idx) => (
            <div
              key={`${criterion.competency_key}-${idx}`}
              className="rounded-md border border-[#E7E7E7] bg-[#FFFFFF] p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-[#141414]">
                  {criterion.competency_name}
                </h4>
                <span className="font-mono text-[11px] text-[#7A7A7A]">
                  {criterion.competency_key}
                </span>
              </div>
              <p className="rounded border border-[#E7E7E7] bg-[#F6F6F6] p-2.5 text-sm text-[#141414]">
                <span className="font-semibold text-[#7A7A7A]">Prompt: </span>
                {criterion.question_prompt}
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded border border-[#E7E7E7] p-2.5 text-xs">
                  <p className="font-semibold text-[#EF6131]">1 — Below Bar</p>
                  <p className="mt-1 text-[#141414]">
                    {criterion.scoring_anchors.level_1_below_bar}
                  </p>
                </div>
                <div className="rounded border border-[#E7E7E7] p-2.5 text-xs">
                  <p className="font-semibold text-[#EF6131]">2 — Developing</p>
                  <p className="mt-1 text-[#141414]">
                    {criterion.scoring_anchors.level_2_developing}
                  </p>
                </div>
                <div className="rounded border border-[#E7E7E7] p-2.5 text-xs">
                  <p className="font-semibold text-[#EF6131]">3 — Meets Bar</p>
                  <p className="mt-1 text-[#141414]">
                    {criterion.scoring_anchors.level_3_meets_bar}
                  </p>
                </div>
                <div className="rounded border border-[#E7E7E7] p-2.5 text-xs">
                  <p className="font-semibold text-[#141414]">4 — Exceeds Bar</p>
                  <p className="mt-1 text-[#141414]">
                    {criterion.scoring_anchors.level_4_exceeds_bar}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
