"use client";

import { WORKSPACE_URL } from "../../../lib/marketing-config";
import { Button, DrawRule, Rise, Shell, WordsIn } from "../shared";

const PROPOSITIONS = [
  "Make hiring criteria explicit.",
  "Make evaluations evidence-based.",
  "Make workforce inequality visible.",
];

export function FinalCta() {
  return (
    <section id="start" className="bg-[var(--ink)] py-28 text-[var(--ivory)] md:py-44">
      <Shell>
        <h2 className="display max-w-[16ch] text-[clamp(3rem,9vw,9.5rem)]">
          <WordsIn text="Build a hiring process that can answer for itself." stagger={0.06} />
        </h2>

        <div className="mt-16 grid gap-12 md:grid-cols-12">
          <Rise className="max-w-[30rem] text-[1.0625rem] leading-[1.8] text-[var(--stone)] md:col-span-5">
            <p>
              Bring clarity to role design, evidence to candidate evaluation and accountability to
              workforce decisions.
            </p>
          </Rise>
          <Rise delay={0.1} className="flex flex-col gap-3 sm:flex-row md:col-span-6 md:col-start-7 md:justify-end">
            <Button href={WORKSPACE_URL}>Open Clara Workspace</Button>
            <Button href="#platform" variant="secondary">
              Explore the Platform
            </Button>
          </Rise>
        </div>

        <div className="mt-28 md:mt-40">
          {PROPOSITIONS.map((p, i) => (
            <div key={p}>
              <DrawRule className={i === 1 ? "bg-[var(--orange)]" : "bg-[var(--stone)]/40"} delay={i * 0.12} />
              <p
                className="display py-6 text-[clamp(1.75rem,4.6vw,4.75rem)] italic text-[var(--stone)] md:py-8"
                style={{ marginLeft: `${i * 8}%` }}
              >
                {p}
              </p>
            </div>
          ))}
          <DrawRule className="bg-[var(--stone)]/40" delay={0.4} />
        </div>
      </Shell>
    </section>
  );
}
