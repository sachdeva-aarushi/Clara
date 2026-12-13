"use client";

import { DrawRule, Rise, ScrollWords, Shell } from "../shared";

const RECORDS = [
  {
    name: "Job requirements",
    text: "Written once, then rarely compared with how candidates are actually judged.",
    offset: "md:ml-0",
  },
  {
    name: "Interviews",
    text: "Captured as notes and recollection rather than evidence tied to a criterion.",
    offset: "md:ml-[10%]",
  },
  {
    name: "Evaluator feedback",
    text: "Free-form language that is seldom checked against what was said in the room.",
    offset: "md:ml-[20%]",
  },
  {
    name: "Workforce records",
    text: "Analysed apart from the decisions that produced them.",
    offset: "md:ml-[30%]",
  },
];

export function Problem() {
  return (
    <section
      id="problem"
      className="border-t border-white/10 bg-[var(--ink)] py-28 text-[var(--ivory)] md:py-44"
    >
      <Shell>
        <ScrollWords
          text="Unfairness is not always obvious. Sometimes, it is embedded in the process."
          className="display max-w-[17ch] text-[clamp(2.9rem,8.4vw,9rem)]"
        />

        <Rise className="mt-16 max-w-[34rem] text-[1.0625rem] leading-[1.8] text-[var(--stone)] md:ml-[41.666%] md:mt-24">
          <p>
            When job requirements, interviews, evaluator feedback and workforce records
            sit in separate places, unequal evaluation has nowhere to show itself. Each
            step can look reasonable on its own. The pattern only appears when the
            records are read together.
          </p>
        </Rise>

        <div className="mt-24 md:mt-36">
          {RECORDS.map((r, i) => (
            <div key={r.name} className={r.offset}>
              <DrawRule className="bg-[var(--stone)]/40" delay={i * 0.08} />
              <Rise delay={0.1} className="grid gap-3 py-8 md:grid-cols-[minmax(0,18rem)_1fr] md:gap-10 md:py-10">
                <h3 className="display text-[1.75rem] italic md:text-[2.25rem]">{r.name}</h3>
                <p className="max-w-[30rem] text-[1rem] leading-[1.7] text-[var(--stone)]">
                  {r.text}
                </p>
              </Rise>
            </div>
          ))}
          <DrawRule className="bg-[var(--stone)]/40 md:ml-[30%]" delay={0.3} />
        </div>
      </Shell>
    </section>
  );
}
