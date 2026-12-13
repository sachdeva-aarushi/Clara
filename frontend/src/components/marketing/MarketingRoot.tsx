"use client";

import { useMemo, useRef, type ReactNode } from "react";
import { MotionConfig, useScroll } from "framer-motion";
import { ScrollRootContext } from "./shared";

/**
 * The marketing page renders outside the workspace shell and uses normal window scrolling.
 */
export function MarketingRoot({ children }: { children: ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const { scrollY } = useScroll();
  const value = useMemo(() => ({ rootRef, scrollY }), [scrollY]);

  return (
    <ScrollRootContext.Provider value={value}>
      <MotionConfig reducedMotion="user">
        <div
          ref={rootRef}
          id="clara-site"
          className="clara-site min-h-screen overflow-x-clip bg-[var(--ivory)] text-[var(--ink)]"
        >
          {children}
        </div>
      </MotionConfig>
    </ScrollRootContext.Provider>
  );
}
