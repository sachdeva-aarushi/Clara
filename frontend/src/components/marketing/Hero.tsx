"use client";

import { motion, useTransform } from "framer-motion";
import { WORKSPACE_URL } from "../../lib/marketing-config";
import { Button, EASE, Shell, WordsIn, useScrollRoot } from "./shared";
import { HeroBackdrop } from "./HeroBackdrop";

export function Hero() {
  const { scrollY } = useScrollRoot();
  const progress = useTransform(scrollY, [0, 900], [0, 1]);
  const textY = useTransform(progress, [0, 1], [0, -140]);
  const textOpacity = useTransform(progress, [0, 0.75], [1, 0]);

  return (
    <section
      id="top"
      className="relative isolate h-[100svh] min-h-[660px] overflow-hidden bg-[var(--ink)] text-[var(--ivory)]"
    >
      <HeroBackdrop progress={progress} />

      <motion.div style={{ y: textY, opacity: textOpacity }} className="relative z-10 h-full">
        <Shell className="flex h-full flex-col justify-between pb-10 pt-32 md:pb-14">
          <h1 className="display max-w-[15ch] text-[clamp(3.4rem,11.2vw,11.5rem)]">
            <WordsIn
              text="Fairness needs more than good intentions."
              immediate
              delay={0.25}
              stagger={0.09}
            />
          </h1>

          <div className="grid items-end gap-10 md:grid-cols-12">
            <motion.p
              className="max-w-[34rem] text-[1rem] leading-[1.75] text-[var(--stone)] md:col-span-6 md:text-[1.0625rem]"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 1, ease: EASE, delay: 1.2 }}
            >
              Clara is an AI hiring-integrity agent that helps organizations examine role
              requirements, candidate evaluations and workforce outcomes through
              evidence-led analysis and human review.
            </motion.p>
            <motion.div
              className="flex flex-col gap-3 sm:flex-row md:col-span-5 md:col-start-8 md:justify-end"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 1, ease: EASE, delay: 1.4 }}
            >
              <Button href="#platform">Explore Clara</Button>
              <Button href={WORKSPACE_URL} variant="secondary">
                Open Workspace
              </Button>
            </motion.div>
          </div>
        </Shell>
      </motion.div>
    </section>
  );
}
