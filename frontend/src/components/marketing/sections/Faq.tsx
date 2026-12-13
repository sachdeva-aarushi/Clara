"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { EASE, Label, Shell } from "../shared";

const FAQS = [
  {
    q: "What exactly is Clara?",
    a: "Clara is an AI hiring-integrity agent. It helps organizations examine job requirements, candidate evaluations and workforce outcomes through evidence-led analysis, and it sends what it finds to people for review. It is not a recruitment management platform. It works as an independent accountability layer around hiring decisions.",
  },
  {
    q: "Does Clara make hiring decisions?",
    a: "No. Clara does not hire, reject, rank or recommend candidates. Scores are entered by people, findings are resolved by people, and decision records are signed off by people.",
  },
  {
    q: "How does Clara identify subtle gender bias?",
    a: "Clara extracts evidence from interview transcripts, maps it to the approved competencies, and compares how evaluators characterise comparable evidence. When the same behaviour is described in very different terms, it flags a potential inconsistency and asks for supporting evidence. Where an organization supplies restricted demographic data, patterns can be examined with it. Clara never infers gender from names, voices or appearance.",
  },
  {
    q: "Can Clara audit job descriptions?",
    a: "Yes. Clara identifies vague, inflated or unnecessarily restrictive qualifications and potentially exclusionary wording, separates essential from preferred requirements, and maps requirements to observable competencies. It suggests improved wording and a structured evaluation rubric, and a person approves them before use.",
  },
  {
    q: "How does interview analysis work?",
    a: "Clara works from interview transcripts. It extracts passages of evidence, maps them to the competencies in the approved rubric, highlights judgments that the evidence does not support, and compares evaluation standards between candidates. Every finding links back to the text it came from.",
  },
  {
    q: "Does Clara analyse voices or facial expressions?",
    a: "No. Clara does not evaluate competence from voice characteristics, facial expressions or personality inference. Its analysis is based on transcripts, written feedback and the criteria the organization has approved.",
  },
  {
    q: "What is Workforce Equity Intelligence?",
    a: "It is Clara's analysis of organizational workforce data: gender pay gaps, like-for-like compensation comparisons, representation across departments, women's leadership representation, promotion and progression patterns, and differences in recruitment funnel conversion. All numbers are calculated deterministically from the organization's data.",
  },
  {
    q: "Can Clara identify compensation differences?",
    a: "Yes. Clara shows raw pay gaps and like-for-like comparisons between comparable roles and levels, and highlights potential anomalies to investigate. These are descriptive findings. They do not establish cause, and they are not legal conclusions.",
  },
  {
    q: "Who can use Clara?",
    a: "Clara is built for organizations that want accountability in hiring and workforce decisions: HR and talent teams, hiring managers, reviewers and the people responsible for equity and compliance. Access to restricted demographic data is limited to authorised users.",
  },
  {
    q: "Does Clara replace human HR teams?",
    a: "No. Clara prepares evidence and points out inconsistencies. HR teams and reviewers interpret the findings, decide what to do about them, and remain responsible for every decision.",
  },
];

export function Faq() {
  const [open, setOpen] = useState<number | null>(0);

  return (
    <section id="faq" className="bg-[var(--white)] py-28 md:py-44">
      <Shell className="grid gap-14 md:grid-cols-12 md:gap-10">
        <div className="md:col-span-4">
          <div className="md:sticky md:top-32">
            <Label className="text-[var(--graphite)]">Frequently asked questions</Label>
            <h2 className="display mt-8 text-[clamp(2.75rem,5vw,5rem)]">Questions, answered plainly.</h2>
          </div>
        </div>

        <ul className="border-b border-[var(--ink)] md:col-span-7 md:col-start-6">
          {FAQS.map((f, i) => {
            const isOpen = open === i;
            return (
              <li key={f.q} className="border-t border-[var(--ink)]">
                <h3>
                  <button
                    type="button"
                    id={`faq-q-${i}`}
                    aria-expanded={isOpen}
                    aria-controls={`faq-a-${i}`}
                    onClick={() => setOpen(isOpen ? null : i)}
                    className="flex min-h-[72px] w-full items-center justify-between gap-6 py-5 text-left"
                  >
                    <span className="display text-[1.35rem] leading-[1.15] md:text-[1.75rem]">{f.q}</span>
                    <span aria-hidden="true" className="relative block h-4 w-4 shrink-0">
                      <span className="absolute left-0 top-1/2 h-px w-4 bg-[var(--ink)]" />
                      <motion.span
                        className="absolute left-1/2 top-0 h-4 w-px bg-[var(--orange)]"
                        animate={{ scaleY: isOpen ? 0 : 1 }}
                        transition={{ duration: 0.35, ease: EASE }}
                      />
                    </span>
                  </button>
                </h3>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      id={`faq-a-${i}`}
                      role="region"
                      aria-labelledby={`faq-q-${i}`}
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.5, ease: EASE }}
                      className="overflow-hidden"
                    >
                      <p className="max-w-[40rem] pb-8 text-[1rem] leading-[1.8] text-[var(--graphite)]">{f.a}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </li>
            );
          })}
        </ul>
      </Shell>
    </section>
  );
}
