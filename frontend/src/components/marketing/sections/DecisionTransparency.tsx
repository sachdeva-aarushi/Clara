"use client";

import { useRef } from "react";
import { motion, useReducedMotion, useTransform, type MotionValue } from "framer-motion";
import { EASE, Label, Rise, Shell, WordsIn, useElementScroll, useDraw } from "../shared";

const SHEETS = [
  {
    title: "Criteria",
    rows: [
      ["Approved job requirements", "The reference every evaluation is held to."],
      ["Competency rubric", "Observable behaviours, agreed in advance."],
    ],
  },
  {
    title: "Evidence",
    rows: [
      ["Interview evidence", "Passages linked to the competency they support."],
      ["Human-entered scores", "Entered by evaluators, never by Clara."],
      ["Evaluator comments", "Kept alongside the evidence they cite."],
    ],
  },
  {
    title: "Review",
    rows: [
      ["Identified inconsistencies", "Each one tied to the text that raised it."],
      ["Reviewer resolutions", "Accepted, dismissed or sent back for more evidence."],
      ["Unresolved findings", "Shown on the record, never hidden."],
    ],
  },
  {
    title: "Sign-off",
    rows: [
      ["Evidence-backed rationale", "Why the decision was made, in plain language."],
      ["Human sign-off", "A named reviewer approves the record."],
      ["Audit history", "Every action, in order."],
    ],
  },
];

function SheetBody({ index }: { index: number }) {
  const draw = useDraw();
  const sheet = SHEETS[index];
  return (
    <>
      <p className="display text-[1.5rem] italic">{sheet.title}</p>
      <ul className="mt-3">
        {sheet.rows.map(([name, text], r) => (
          <motion.li
            key={name}
            className="border-t border-[var(--border)] py-2.5"
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true, amount: 0.5 }}
            transition={{ duration: 0.7, delay: 0.3 + r * 0.25 }}
          >
            <p className="text-[0.875rem] font-semibold leading-tight">{name}</p>
            <p className="text-[0.8125rem] leading-snug text-[var(--graphite)]">{text}</p>
          </motion.li>
        ))}
      </ul>
      {index === SHEETS.length - 1 && (
        <svg viewBox="0 0 300 60" className="mt-4 h-10 w-full" aria-hidden="true">
          <motion.path d="M10 40 C 40 8, 60 56, 90 28 S 140 30, 170 36" fill="none" stroke="#C85B32" strokeWidth="1.6" {...draw(0.8)} />
          <line x1="10" y1="52" x2="290" y2="52" stroke="#111111" strokeWidth="1" />
        </svg>
      )}
    </>
  );
}

function FanSheet({ index, progress }: { index: number; progress: MotionValue<number> }) {
  const reduced = useReducedMotion();
  const x = useTransform(progress, [0, 0.55], [index * 8, index * 62]);
  const y = useTransform(progress, [0, 0.55], [index * 8, index * 124]);
  const rotate = useTransform(progress, [0, 0.55], [index * -1.2, 0]);
  return (
    <motion.div
      style={reduced ? { x: index * 62, y: index * 124 } : { x, y, rotate, zIndex: index }}
      className="absolute left-0 top-0 h-[300px] w-[360px] border border-[var(--ink)] bg-[var(--white)] p-6"
    >
      <SheetBody index={index} />
    </motion.div>
  );
}

export function DecisionTransparency() {
  const ref = useRef<HTMLDivElement>(null);
  const progress = useElementScroll(ref, ["start 0.8", "center 0.45"]);

  return (
    <section id="decision-transparency" className="bg-[var(--ivory)] py-28 md:py-44">
      <Shell>
        <div className="grid gap-16 md:grid-cols-12 md:gap-10">
          <div className="md:col-span-5">
            <Label className="text-[var(--graphite)]">After evaluation</Label>
            <h2 className="display mt-8 text-[clamp(2.9rem,6.4vw,6.75rem)]">
              <WordsIn text="Every decision deserves an explanation." />
            </h2>
            <Rise className="mt-10 max-w-[30rem] space-y-5 text-[1.0625rem] leading-[1.8] text-[var(--graphite)]">
              <p>
                Clara assembles a traceable record for each decision: the approved criteria, the
                interview evidence, the scores people entered and the inconsistencies that were
                raised.
              </p>
              <p>
                Reviewers resolve each finding with a stated reason. Anything left unresolved
                stays visible, and the record is signed by a person before it is final.
              </p>
            </Rise>
          </div>

          <div ref={ref} className="md:col-span-6 md:col-start-7">
            <div className="relative hidden h-[680px] md:block" role="group" aria-label="A decision record unfolding into four layers: criteria, evidence, review and sign-off">
              {SHEETS.map((_, i) => (
                <FanSheet key={i} index={i} progress={progress} />
              ))}
            </div>

            <div className="space-y-4 md:hidden">
              {SHEETS.map((_, i) => (
                <motion.div
                  key={i}
                  className="border border-[var(--ink)] bg-[var(--white)] p-6"
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.8, ease: EASE }}
                >
                  <SheetBody index={i} />
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </Shell>
    </section>
  );
}
