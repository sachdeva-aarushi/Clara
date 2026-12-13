"use client";

import { DrawRule, Label, Rise, Shell, WordsIn } from "../shared";

const PRINCIPLES = [
  { name: "No automated selection", text: "Clara never chooses a candidate. People make every hiring decision." },
  { name: "No rejection or ranking", text: "Clara does not reject, rank or recommend candidates, and it does not score people." },
  { name: "Evidence-linked findings", text: "Each finding points to the passage, requirement or record that raised it." },
  { name: "Restricted demographic data", text: "Demographic data is used only for authorised analysis. Clara never infers gender from names, voices or appearance." },
  { name: "Human review", text: "Inconsistencies go to reviewers, who accept, dismiss or ask for more evidence, and sign the outcome." },
  { name: "Transparent limitations", text: "Findings are potential inconsistencies. Clara does not decide that discrimination has legally occurred, and it does not judge competence from voice, facial expression or personality." },
];

export function Accountability() {
  return (
    <section id="accountability" className="bg-[var(--ivory)] py-28 md:py-44">
      <Shell>
        <Label className="text-[var(--graphite)]">Human accountability</Label>
        <h2 className="display mt-8 max-w-[20ch] text-[clamp(2.6rem,6.6vw,7rem)]">
          <WordsIn text="AI can examine the process. People remain responsible for the decision." stagger={0.04} />
        </h2>

        <div className="mt-20 grid md:mt-32 md:grid-cols-2 md:gap-x-20">
          {PRINCIPLES.map((p, i) => (
            <div key={p.name}>
              <DrawRule className="bg-[var(--ink)]" delay={(i % 2) * 0.1} />
              <Rise delay={0.1} className="py-8 md:py-10">
                <h3 className="display text-[1.6rem] md:text-[2rem]">{p.name}</h3>
                <p className="mt-3 max-w-[30rem] text-[0.9375rem] leading-[1.75] text-[var(--graphite)]">{p.text}</p>
              </Rise>
            </div>
          ))}
        </div>
      </Shell>
    </section>
  );
}
