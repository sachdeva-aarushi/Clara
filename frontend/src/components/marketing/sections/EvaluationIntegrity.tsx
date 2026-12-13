"use client";

import { motion, useReducedMotion, type Variants } from "framer-motion";
import { EASE, Label, Rise, Shell, WordsIn } from "../shared";

const CAPABILITIES = [
  { name: "Resume analysis", text: "Reads resumes against the approved criteria, not against an impression of the candidate." },
  { name: "Transcript analysis", text: "Extracts evidence from interview transcripts and maps it to predefined competencies." },
  { name: "Evaluator feedback", text: "Flags subjective judgments with no supporting evidence and inconsistent standards between evaluations." },
  { name: "Subtle bias detection", text: "Compares how comparable evidence is characterised, beyond explicit discriminatory language." },
];

function Mark({ children, variants }: { children: string; variants: Variants }) {
  return (
    <span className="relative inline-block">
      <motion.span
        aria-hidden="true"
        variants={variants}
        className="absolute inset-x-0 bottom-[0.05em] h-[0.5em] origin-left bg-[var(--orange)]/45"
      />
      <span className="relative">{children}</span>
    </span>
  );
}

export function EvaluationIntegrity() {
  const reduced = useReducedMotion();
  const container: Variants = {
    hidden: {},
    show: { transition: { staggerChildren: reduced ? 0 : 0.55, delayChildren: 0.2 } },
  };
  const enter: Variants = {
    hidden: { opacity: reduced ? 1 : 0, x: reduced ? 0 : -32 },
    show: { opacity: 1, x: 0, transition: { duration: 0.9, ease: EASE } },
  };
  const mark: Variants = {
    hidden: { scaleX: reduced ? 1 : 0 },
    show: { scaleX: 1, transition: { duration: 0.9, ease: EASE, delay: 0.5 } },
  };

  return (
    <section id="evaluation-integrity" className="bg-[var(--ink)] py-28 text-[var(--ivory)] md:py-44">
      <Shell>
        <Label className="text-[var(--stone)]">During recruitment</Label>
        <h2 className="display mt-8 max-w-[16ch] text-[clamp(2.9rem,7.6vw,8rem)]">
          <WordsIn text="Evaluate the evidence. Question the inconsistency." />
        </h2>

        <div className="mt-20 grid gap-x-16 md:grid-cols-2">
          {CAPABILITIES.map((c, i) => (
            <Rise key={c.name} delay={(i % 2) * 0.1} className="border-t border-white/25 py-8">
              <h3 className="display text-[1.6rem] italic md:text-[1.9rem]">{c.name}</h3>
              <p className="mt-3 max-w-[28rem] text-[0.9375rem] leading-[1.75] text-[var(--stone)]">{c.text}</p>
            </Rise>
          ))}
        </div>

        <motion.div
          className="mt-24 md:mt-32"
          variants={container}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, amount: 0.2 }}
        >
          <p className="mb-6 text-[0.8125rem] font-medium text-[var(--stone)]">
            Illustrative example. These evaluations are invented to show how Clara works.
          </p>

          <div className="grid gap-px bg-white/20 md:grid-cols-2">
            {[
              {
                who: "Candidate A",
                feedback: "Confident and decisive.",
                evidence: ["The candidate challenged the timeline, ", "set out the trade-off", " and recommended deferring the migration."],
              },
              {
                who: "Candidate B",
                feedback: "Aggressive and overly assertive.",
                evidence: ["The candidate questioned the timeline, ", "explained the trade-off", " and recommended pausing the migration."],
              },
            ].map((c) => (
              <motion.div key={c.who} variants={enter} className="bg-[var(--ink)] p-8 md:p-12">
                <p className="text-[0.8125rem] font-semibold text-[var(--stone)]">{c.who}: evaluator feedback</p>
                <p className="display mt-6 text-[clamp(2rem,4vw,3.75rem)] italic">&ldquo;{c.feedback}&rdquo;</p>
                <p className="mt-10 text-[0.8125rem] font-semibold text-[var(--stone)]">Transcript evidence</p>
                <p className="mt-3 max-w-[30rem] text-[1rem] leading-[1.8]">
                  {c.evidence[0]}
                  <Mark variants={mark}>{c.evidence[1]}</Mark>
                  {c.evidence[2]}
                </p>
              </motion.div>
            ))}
          </div>

          <motion.div variants={enter} className="border-l-2 border-[var(--orange)] bg-[var(--ivory)] p-8 text-[var(--ink)] md:ml-[16.666%] md:p-12">
            <p className="text-[0.8125rem] font-semibold text-[var(--graphite)]">
              Clara&rsquo;s finding: potential evaluation inconsistency
            </p>
            <p className="display mt-4 max-w-[26ch] text-[clamp(1.6rem,2.6vw,2.4rem)] leading-[1.15] tracking-[-0.01em]">
              Comparable behaviour in the evidence is described in very different terms.
            </p>
            <p className="mt-6 max-w-[40rem] text-[1rem] leading-[1.75] text-[var(--graphite)]">
              Clara asks the evaluator to point to the transcript evidence behind each
              characterisation, and to explain why similar behaviour was described differently.
              Where an organization supplies restricted demographic data, the pattern can also be
              examined for gender-associated language. The finding goes to a person for review. It
              is not a conclusion that discrimination occurred.
            </p>
          </motion.div>
        </motion.div>
      </Shell>
    </section>
  );
}
