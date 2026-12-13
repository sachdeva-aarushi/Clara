"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";
import { EASE, Label, Rise, Shell, WordsIn } from "../shared";

const CAPABILITIES = [
  {
    name: "Job-description auditing",
    text: "Finds vague, inflated or unnecessarily restrictive qualifications, and wording that may exclude capable candidates.",
  },
  {
    name: "Requirement classification",
    text: "Separates what is essential from what is preferred, so nothing optional quietly becomes a filter.",
  },
  {
    name: "Competency mapping",
    text: "Maps each requirement to competencies that can be observed in an interview.",
  },
  {
    name: "Objective rubrics",
    text: "Produces structured evaluation rubrics that people review and approve before interviews begin.",
  },
];

function Flag({ children, n }: { children: ReactNode; n: number }) {
  return (
    <mark className="bg-transparent text-inherit underline decoration-[var(--orange)] decoration-2 underline-offset-[5px]">
      {children}
      <sup className="ml-0.5 text-[0.65em] font-semibold text-[var(--graphite)]">{n}</sup>
    </mark>
  );
}

export function RoleIntegrity() {
  const reduced = useReducedMotion();
  return (
    <section id="role-integrity" className="bg-[var(--white)] py-28 md:py-44">
      <Shell>
        <Label className="text-[var(--graphite)]">Before recruitment</Label>
        <h2 className="display mt-8 max-w-[14ch] text-[clamp(2.9rem,7.6vw,8rem)]">
          <WordsIn text="Start with the right criteria." />
        </h2>

        <div className="mt-20 grid md:grid-cols-2 md:gap-x-16">
          {CAPABILITIES.map((c, i) => (
            <Rise key={c.name} delay={(i % 2) * 0.1} className="border-t border-[var(--ink)] py-8">
              <h3 className="display text-[1.6rem] md:text-[1.9rem]">{c.name}</h3>
              <p className="mt-3 max-w-[28rem] text-[0.9375rem] leading-[1.75] text-[var(--graphite)]">
                {c.text}
              </p>
            </Rise>
          ))}
        </div>

        <div className="mt-24 md:mt-32">
          <p className="mb-6 text-[0.8125rem] font-medium text-[var(--graphite)]">
            Illustrative job-description excerpt. Not drawn from any real posting.
          </p>
          <div className="grid overflow-hidden border border-[var(--ink)] md:grid-cols-2">
            <div className="bg-[var(--ivory)] p-8 md:p-12">
              <h3 className="text-[0.75rem] font-semibold uppercase tracking-[0.22em] text-[var(--graphite)]">
                Source wording
              </h3>
              <p className="display mt-8 text-[1.5rem] leading-[1.45] tracking-[-0.01em] md:text-[1.85rem]">
                We want a <Flag n={1}>rockstar engineer</Flag> who thrives in a{" "}
                <Flag n={2}>high-pressure</Flag> environment, with{" "}
                <Flag n={3}>10+ years</Flag> of experience, a{" "}
                <Flag n={4}>natural leader</Flag> with a competitive drive and strong{" "}
                <Flag n={4}>cultural fit</Flag>.
              </p>
              <ol className="mt-10 space-y-3 text-[0.875rem] leading-[1.6] text-[var(--graphite)]">
                <li><span className="font-semibold text-[var(--ink)]">1.</span> Vague: no observable behaviour to assess.</li>
                <li><span className="font-semibold text-[var(--ink)]">2.</span> Potentially exclusionary: describes conditions, not skills.</li>
                <li><span className="font-semibold text-[var(--ink)]">3.</span> Inflated: years served are not a competency.</li>
                <li><span className="font-semibold text-[var(--ink)]">4.</span> Subjective: cannot be scored against evidence.</li>
              </ol>
            </div>

            <motion.div
              className="bg-[var(--ink)] p-8 text-[var(--ivory)] md:p-12"
              initial={{ clipPath: reduced ? "inset(0 0 0 0)" : "inset(0 100% 0 0)" }}
              whileInView={{ clipPath: "inset(0 0% 0 0)" }}
              viewport={{ once: true, amount: 0.5 }}
              transition={{ duration: 1.3, ease: EASE, delay: 0.3 }}
            >
              <h3 className="text-[0.75rem] font-semibold uppercase tracking-[0.22em] text-[var(--stone)]">
                Clara&rsquo;s suggested wording
              </h3>
              <dl className="mt-8 space-y-7 text-[1rem] leading-[1.7]">
                <div>
                  <dt className="display text-[1.35rem] italic text-[var(--orange)]">Essential</dt>
                  <dd className="mt-1">
                    Designs, builds and operates reliable production services, demonstrated
                    through a system-design exercise.
                  </dd>
                </div>
                <div>
                  <dt className="display text-[1.35rem] italic text-[var(--orange)]">Preferred</dt>
                  <dd className="mt-1">
                    Experience mentoring other engineers, explored through a structured
                    leadership scenario.
                  </dd>
                </div>
                <div>
                  <dt className="display text-[1.35rem] italic text-[var(--orange)]">Assessed against</dt>
                  <dd className="mt-1">
                    A written rubric of observable behaviours, applied to every candidate in
                    the same way.
                  </dd>
                </div>
              </dl>
              <p className="mt-10 text-[0.875rem] text-[var(--stone)]">
                A person reviews and approves the revised brief before it is used.
              </p>
            </motion.div>
          </div>
        </div>
      </Shell>
    </section>
  );
}
