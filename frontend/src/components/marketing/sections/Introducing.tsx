"use client";

import { motion, useReducedMotion } from "framer-motion";
import { WORKSPACE_ROUTES, workspaceHref } from "../../../lib/marketing-config";
import { EASE, Label, Rise, Shell, SmartLink, WordsIn } from "../shared";

const STAGES = [
  {
    name: "Role Integrity",
    when: "Before recruitment",
    text: "Criteria are made explicit and measurable before anyone is interviewed.",
    href: workspaceHref(WORKSPACE_ROUTES.roleIntegrity),
  },
  {
    name: "Evaluation Integrity",
    when: "During recruitment",
    text: "Judgments are checked against the evidence collected in the interview.",
    href: workspaceHref(WORKSPACE_ROUTES.evaluationIntegrity),
  },
  {
    name: "Decision Transparency",
    when: "After evaluation",
    text: "Every outcome carries a record that people can inspect and sign.",
    href: workspaceHref(WORKSPACE_ROUTES.decisionRecords),
  },
];

const PLATES = [120, 270, 420];

function diamond(cy: number, scale = 1) {
  const hw = 220 * scale;
  const hh = 100 * scale;
  return `250,${cy - hh} ${250 + hw},${cy} 250,${cy + hh} ${250 - hw},${cy}`;
}

function Planes() {
  const reduced = useReducedMotion();
  return (
    <svg viewBox="0 0 500 540" role="img" aria-label="Three stacked planes joined by a single line: role integrity, evaluation integrity and decision transparency" className="h-auto w-full">
      {[2, 1, 0].map((i) => (
        <motion.g
          key={i}
          initial={{ opacity: reduced ? 1 : 0, y: reduced ? 0 : 36 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 1, ease: EASE, delay: (2 - i) * 0.2 }}
        >
          <polygon points={diamond(PLATES[i])} fill="#F5F3ED" stroke="#111111" strokeWidth="1.2" />
          <polygon points={diamond(PLATES[i], 0.7)} fill="none" stroke="#B8B5AC" strokeWidth="1" />
          <polygon points={diamond(PLATES[i], 0.4)} fill="none" stroke="#D9D6CE" strokeWidth="1" />
        </motion.g>
      ))}
      <motion.path
        d="M250 120 V420"
        stroke="#C85B32"
        strokeWidth="1.8"
        fill="none"
        initial={{ pathLength: reduced ? 1 : 0 }}
        whileInView={{ pathLength: 1 }}
        viewport={{ once: true, amount: 0.3 }}
        transition={{ duration: reduced ? 0 : 1.6, ease: EASE, delay: 0.9 }}
      />
      {PLATES.map((cy) => (
        <circle key={cy} cx="250" cy={cy} r="5" fill="#C85B32" />
      ))}
    </svg>
  );
}

export function Introducing() {
  return (
    <section id="platform" className="bg-[var(--ivory)] py-28 md:py-44">
      <Shell>
        <div className="grid gap-16 md:grid-cols-12 md:gap-10">
          <div className="md:col-span-6">
            <Label className="text-[var(--graphite)]">Introducing Clara</Label>
            <h2 className="display mt-8 text-[clamp(2.75rem,6.4vw,6.5rem)]">
              <WordsIn text="An integrity layer across the hiring lifecycle." />
            </h2>
            <Rise className="mt-10 max-w-[34rem] text-[1.0625rem] leading-[1.8] text-[var(--graphite)]">
              <p>
                Clara is not another recruitment management platform. It is an independent
                accountability layer that follows a role from its first requirement to its
                final decision record, and then looks at what the workforce data shows.
              </p>
            </Rise>

            <ol className="mt-16 border-t border-[var(--ink)]">
              {STAGES.map((s) => (
                <li key={s.name} className="border-b border-[var(--border)] py-7">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-6">
                    <h3 className="display text-[1.75rem]">{s.name}</h3>
                    <p className="text-[0.8125rem] font-medium text-[var(--graphite)]">{s.when}</p>
                  </div>
                  <p className="mt-3 max-w-[30rem] text-[0.9375rem] leading-[1.7] text-[var(--graphite)]">
                    {s.text}
                  </p>
                  <SmartLink
                    href={s.href}
                    className="mt-4 inline-block text-[0.8125rem] font-semibold underline decoration-[var(--orange)] decoration-2 underline-offset-[6px]"
                  >
                    Open in workspace
                  </SmartLink>
                </li>
              ))}
            </ol>
          </div>

          <div className="md:col-span-5 md:col-start-8 md:self-center">
            <Planes />
          </div>
        </div>
      </Shell>
    </section>
  );
}
