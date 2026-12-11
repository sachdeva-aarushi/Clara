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
        className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-5 shadow-xs space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#CBD5E1] pb-3">
          <div>
            <h2
              id="extraction-heading"
              className="font-serif text-lg font-normal text-[#0F172A]"
            >
              Structured Criteria &amp; Seniority Alignment
            </h2>
            <p className="mt-0.5 text-xs text-[#526987]">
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

        <div className="rounded-md border border-[#CBD5E1] bg-[#F8FAFC] p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-[#526987]">
              Seniority Assessment ({extractedData.seniority_assessment.stated_seniority})
            </span>
          </div>
          <p className="text-sm text-[#0F172A]">
            {extractedData.seniority_assessment.summary}
          </p>
          {extractedData.seniority_assessment.observed_signals.length > 0 ? (
            <div className="flex flex-wrap gap-2 pt-1">
              {extractedData.seniority_assessment.observed_signals.map(
                (signal, index) => (
                  <span
                    key={`${signal}-${index}`}
                    className="rounded border border-[#CBD5E1] bg-[#FFFFFF] px-2 py-0.5 text-xs text-[#526987]"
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
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[#183B63]">
                Essential Requirements ({essentialReqs.length})
              </h3>
            </div>
            {essentialReqs.length === 0 ? (
              <p className="rounded border border-[#CBD5E1] bg-[#F8FAFC] p-3 text-xs text-[#526987]">
                No essential requirements extracted.
              </p>
            ) : (
              <ul className="space-y-2">
                {essentialReqs.map((req, idx) => (
                  <li
                    key={`${req.char_start}-${idx}`}
                    className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-3 text-sm"
                  >
                    <p className="font-medium text-[#0F172A]">{req.text}</p>
                    <p className="mt-1 text-xs text-[#526987]">
                      {req.justification_note}
                    </p>
                    <p className="mt-1.5 font-mono text-[11px] text-[#526987]">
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
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[#0F766E]">
                Preferred Qualifications ({preferredReqs.length})
              </h3>
            </div>
            {preferredReqs.length === 0 ? (
              <p className="rounded border border-[#CBD5E1] bg-[#F8FAFC] p-3 text-xs text-[#526987]">
                No preferred qualifications extracted.
              </p>
            ) : (
              <ul className="space-y-2">
                {preferredReqs.map((req, idx) => (
                  <li
                    key={`${req.char_start}-${idx}`}
                    className="rounded border border-[#CBD5E1] bg-[#FFFFFF] p-3 text-sm"
                  >
                    <p className="font-medium text-[#0F172A]">{req.text}</p>
                    <p className="mt-1 text-xs text-[#526987]">
                      {req.justification_note}
                    </p>
                    <p className="mt-1.5 font-mono text-[11px] text-[#526987]">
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
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#526987]">
              Core Responsibilities ({extractedData.responsibilities.length})
            </h3>
            <ul className="space-y-2">
              {extractedData.responsibilities.map((item, idx) => (
                <li
                  key={`${item.char_start}-${idx}`}
                  className="rounded border border-[#CBD5E1] bg-[#F8FAFC] p-3 text-sm text-[#0F172A]"
                >
                  <p>{item.text}</p>
                  <p className="mt-1 font-mono text-[11px] text-[#526987]">
                    chars {item.char_start}–{item.char_end}: &ldquo;
                    {item.excerpt}&rdquo;
                  </p>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#526987]">
              Extracted Skills ({extractedData.skills.length})
            </h3>
            <div className="overflow-x-auto rounded border border-[#CBD5E1]">
              <table className="min-w-full divide-y divide-[#CBD5E1] text-left text-xs">
                <thead className="bg-[#F8FAFC] text-[#526987]">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Skill</th>
                    <th className="px-3 py-2 font-semibold">Category</th>
                    <th className="px-3 py-2 font-semibold">Tier</th>
                    <th className="px-3 py-2 font-semibold">Span</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#CBD5E1] bg-[#FFFFFF]">
                  {extractedData.skills.map((skill, idx) => (
                    <tr key={`${skill.name}-${idx}`}>
                      <td className="px-3 py-2 font-medium text-[#0F172A]">
                        {skill.name}
                      </td>
                      <td className="px-3 py-2 text-[#526987]">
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
                      <td className="px-3 py-2 font-mono text-[11px] text-[#526987]">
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
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#B45309]">
              Ambiguous Wording Detected ({extractedData.ambiguous_wording.length})
            </h3>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {extractedData.ambiguous_wording.map((phrase, idx) => (
                <div
                  key={`${phrase.char_start}-${idx}`}
                  className="rounded border border-[#CBD5E1] bg-[#F8FAFC] p-3 text-xs space-y-1"
                >
                  <p className="font-semibold text-[#0F172A]">
                    &ldquo;{phrase.phrase}&rdquo;{" "}
                    <span className="font-mono font-normal text-[#526987]">
                      ({phrase.char_start}–{phrase.char_end})
                    </span>
                  </p>
                  <p className="text-[#526987]">{phrase.reason}</p>
                  <p className="text-[#0F766E]">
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
        className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-5 shadow-xs space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#CBD5E1] pb-3">
          <div>
            <h2
              id="rubric-heading"
              className="font-serif text-lg font-normal text-[#0F172A]"
            >
              Observable Competencies &amp; Structured Interview Rubric
            </h2>
            <p className="mt-0.5 text-xs text-[#526987]">{rubric.summary}</p>
          </div>
          <StatusBadge variant="navy" label={`Rubric v${rubric.version}`} />
        </div>

        {competencies.length > 0 ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {competencies.map((comp) => (
              <div
                key={comp.key}
                className="rounded border border-[#CBD5E1] bg-[#F8FAFC] p-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#0F172A]">
                    {comp.name}
                  </h3>
                  <code className="font-mono text-[11px] text-[#526987]">
                    {comp.key}
                  </code>
                </div>
                <p className="text-xs text-[#526987]">{comp.description}</p>
                {comp.observable_signals.length > 0 ? (
                  <ul className="list-disc space-y-0.5 pl-4 pt-1 text-xs text-[#0F172A]">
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
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[#526987]">
            Structured Interview Rubric ({rubric.criteria.length} criteria)
          </h3>
          {rubric.criteria.map((criterion, idx) => (
            <div
              key={`${criterion.competency_key}-${idx}`}
              className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-[#183B63]">
                  {criterion.competency_name}
                </h4>
                <span className="font-mono text-[11px] text-[#526987]">
                  {criterion.competency_key}
                </span>
              </div>
              <p className="rounded border border-[#CBD5E1] bg-[#F8FAFC] p-2.5 text-sm text-[#0F172A]">
                <span className="font-semibold text-[#526987]">Prompt: </span>
                {criterion.question_prompt}
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded border border-[#CBD5E1] p-2.5 text-xs">
                  <p className="font-semibold text-[#BE123C]">1 — Below Bar</p>
                  <p className="mt-1 text-[#0F172A]">
                    {criterion.scoring_anchors.level_1_below_bar}
                  </p>
                </div>
                <div className="rounded border border-[#CBD5E1] p-2.5 text-xs">
                  <p className="font-semibold text-[#B45309]">2 — Developing</p>
                  <p className="mt-1 text-[#0F172A]">
                    {criterion.scoring_anchors.level_2_developing}
                  </p>
                </div>
                <div className="rounded border border-[#CBD5E1] p-2.5 text-xs">
                  <p className="font-semibold text-[#0F766E]">3 — Meets Bar</p>
                  <p className="mt-1 text-[#0F172A]">
                    {criterion.scoring_anchors.level_3_meets_bar}
                  </p>
                </div>
                <div className="rounded border border-[#CBD5E1] p-2.5 text-xs">
                  <p className="font-semibold text-[#059669]">4 — Exceeds Bar</p>
                  <p className="mt-1 text-[#0F172A]">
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
