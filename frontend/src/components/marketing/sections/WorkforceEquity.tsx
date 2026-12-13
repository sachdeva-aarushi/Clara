"use client";

import { motion } from "framer-motion";
import { Label, Rise, Shell, WordsIn, useDraw } from "../shared";

type Draw = ReturnType<typeof useDraw>;

function Compensation({ draw }: { draw: Draw }) {
  const rows = [
    [260, 230],
    [300, 262],
    [220, 214],
  ];
  return (
    <svg viewBox="0 0 400 220" className="h-auto w-full" role="img" aria-label="Schematic of paired lines comparing like-for-like compensation cells">
      {rows.map(([a, b], i) => (
        <g key={i}>
          <motion.path d={`M30 ${40 + i * 62} H${30 + a}`} stroke="#111111" strokeWidth="2" fill="none" {...draw(i * 0.2)} />
          <motion.path d={`M30 ${58 + i * 62} H${30 + b}`} stroke="#C85B32" strokeWidth="2" fill="none" {...draw(i * 0.2 + 0.15)} />
        </g>
      ))}
      <motion.path d="M20 20 V205" stroke="#B8B5AC" strokeWidth="1" fill="none" {...draw(0)} />
    </svg>
  );
}

function Representation({ draw }: { draw: Draw }) {
  const splits = [150, 210, 120, 180, 240];
  return (
    <svg viewBox="0 0 400 220" className="h-auto w-full" role="img" aria-label="Schematic of department bands divided by representation markers">
      {splits.map((s, i) => (
        <g key={i}>
          <motion.rect x="20" y={16 + i * 40} width="360" height="26" fill="none" stroke="#111111" strokeWidth="1.2" {...draw(i * 0.12)} />
          <motion.path d={`M${20 + s} ${16 + i * 40} V${42 + i * 40}`} stroke="#C85B32" strokeWidth="2.2" fill="none" {...draw(0.5 + i * 0.12, 0.6)} />
        </g>
      ))}
    </svg>
  );
}

function Leadership({ draw }: { draw: Draw }) {
  const levels = [330, 270, 210, 150, 90];
  return (
    <svg viewBox="0 0 400 220" className="h-auto w-full" role="img" aria-label="Schematic of narrowing organizational levels with a progression path">
      {levels.map((w, i) => (
        <motion.path key={i} d={`M${200 - w / 2} ${190 - i * 38} H${200 + w / 2}`} stroke="#111111" strokeWidth="1.4" fill="none" {...draw(i * 0.15)} />
      ))}
      <motion.path d="M70 190 L110 152 L150 152 L190 114 L230 114 L270 76 L310 38" stroke="#C85B32" strokeWidth="2.2" fill="none" {...draw(0.8, 1.6)} />
    </svg>
  );
}

function Funnel({ draw }: { draw: Draw }) {
  const widths = [340, 270, 200, 140, 90];
  return (
    <svg viewBox="0 0 400 220" className="h-auto w-full" role="img" aria-label="Schematic of a recruitment funnel narrowing through stages">
      {widths.map((w, i) => (
        <motion.rect key={i} x={200 - w / 2} y={14 + i * 41} width={w} height="28" fill="none" stroke={i === 3 ? "#C85B32" : "#111111"} strokeWidth="1.3" {...draw(i * 0.18)} />
      ))}
    </svg>
  );
}

const INSTRUMENTS = [
  { name: "Compensation", text: "Raw pay-gap analysis and like-for-like comparisons between comparable roles and levels.", span: "md:col-span-7", offset: "", Art: Compensation },
  { name: "Representation", text: "Gender representation across departments, read alongside the size of each group.", span: "md:col-span-5", offset: "md:mt-24", Art: Representation },
  { name: "Leadership progression", text: "Women's leadership representation, and promotion and progression patterns over time.", span: "md:col-span-5", offset: "", Art: Leadership },
  { name: "Recruitment funnel", text: "Conversion differences at each stage between application and offer.", span: "md:col-span-7", offset: "md:mt-24", Art: Funnel },
];

export function WorkforceEquity() {
  const draw = useDraw();
  return (
    <section id="workforce-equity" className="bg-[var(--white)] py-28 md:py-44">
      <Shell>
        <Label className="text-[var(--graphite)]">Workforce Equity Intelligence</Label>
        <h2 className="display mt-8 max-w-[14ch] text-[clamp(2.9rem,7.6vw,8rem)]">
          <WordsIn text="Look beyond the hiring decision." />
        </h2>
        <Rise className="mt-10 max-w-[38rem] text-[1.0625rem] leading-[1.8] text-[var(--graphite)]">
          <p>
            Clara also reads an organization&rsquo;s workforce data. Every figure is calculated
            deterministically from that data, never estimated by a language model, and groups too
            small to report responsibly are suppressed. Differences are shown as patterns to
            investigate, not as causes.
          </p>
        </Rise>

        <div className="mt-20 grid gap-x-12 gap-y-16 md:mt-28 md:grid-cols-12">
          {INSTRUMENTS.map(({ name, text, span, offset, Art }) => (
            <div key={name} className={`${span} ${offset}`}>
              <div className="border-t border-[var(--ink)] pt-6">
                <h3 className="display text-[1.9rem] md:text-[2.25rem]">{name}</h3>
                <p className="mt-2 max-w-[28rem] text-[0.9375rem] leading-[1.7] text-[var(--graphite)]">{text}</p>
              </div>
              <div className="mt-8 bg-[var(--ivory)] p-6 md:p-10">
                <Art draw={draw} />
                <p className="mt-4 text-[0.75rem] text-[var(--graphite)]">
                  Schematic of the analysis. No data is shown.
                </p>
              </div>
            </div>
          ))}
        </div>
      </Shell>
    </section>
  );
}
