"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useInView } from "framer-motion";
import { EASE, Label, Shell } from "../shared";

const STEPS = [
  { stage: "Role Integrity", text: "HR supplies job descriptions." },
  { stage: "Role Integrity", text: "Clara audits role requirements." },
  { stage: "Role Integrity", text: "Approved criteria become the evaluation reference." },
  { stage: "Evaluation Integrity", text: "Interview evidence and evaluator feedback are examined." },
  { stage: "Evaluation Integrity", text: "Inconsistencies are sent for human review." },
  { stage: "Decision Transparency", text: "Evidence-backed decision records are generated." },
  { stage: "Workforce Equity", text: "Workforce patterns can be investigated." },
];

function Step({ index, onActive, active }: { index: number; onActive: (i: number) => void; active: boolean }) {
  const ref = useRef<HTMLLIElement>(null);
  const inView = useInView(ref, { margin: "-45% 0px -45% 0px" });
  useEffect(() => {
    if (inView) onActive(index);
  }, [inView, index, onActive]);
  return (
    <li ref={ref} className="flex min-h-[60vh] items-center md:min-h-[85vh]">
      <div className={`transition-opacity duration-700 ${active ? "opacity-100" : "opacity-25"}`}>
        <p className="text-[0.8125rem] font-semibold text-[var(--stone)]">Step {index + 1}</p>
        <p className="display mt-4 max-w-[16ch] text-[clamp(2rem,4.4vw,4.25rem)] leading-[1.02]">{STEPS[index].text}</p>
      </div>
    </li>
  );
}


export function Workflow() {
  const [active, setActive] = useState(0);
  const current = STEPS[active];

  return (
    <section id="how-it-works" className="bg-[var(--ink)] text-[var(--ivory)]">
      <Shell className="md:grid md:grid-cols-12 md:gap-10">
        <div className="py-24 md:col-span-5 md:flex md:h-screen md:flex-col md:justify-center md:self-start md:py-0 md:sticky md:top-0">
          <Label className="text-[var(--stone)]">How organizations use Clara</Label>
          <h2 className="display mt-8 max-w-[12ch] text-[clamp(2.75rem,5.4vw,5.5rem)]">
            Built around the way organizations work.
          </h2>
          <div className="mt-12 hidden md:block" aria-hidden="true">
            <div className="h-px w-full bg-white/20">
              <motion.div
                className="h-px origin-left bg-[var(--orange)]"
                animate={{ scaleX: (active + 1) / STEPS.length }}
                transition={{ duration: 0.8, ease: EASE }}
              />
            </div>
            <div className="relative mt-5 h-[3.5rem] overflow-hidden">
              <AnimatePresence mode="wait">
                <motion.p
                  key={current.stage}
                  className="display absolute inset-0 text-[2.25rem] italic text-[var(--stone)]"
                  initial={{ y: "100%" }}
                  animate={{ y: "0%" }}
                  exit={{ y: "-100%" }}
                  transition={{ duration: 0.5, ease: EASE }}
                >
                  {current.stage}
                </motion.p>
              </AnimatePresence>
            </div>
          </div>
        </div>

        <ol className="pb-24 md:col-span-6 md:col-start-7 md:pb-[10vh]" aria-label="Clara workflow">
          {STEPS.map((_, i) => (
            <Step key={i} index={i} active={active === i} onActive={setActive} />
          ))}
        </ol>
      </Shell>
    </section>
  );
}
