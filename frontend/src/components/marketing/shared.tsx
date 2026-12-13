"use client";

import Link from "next/link";
import {
  createContext,
  useContext,
  useRef,
  type ReactNode,
  type RefObject,
} from "react";
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from "framer-motion";

export const EASE = [0.22, 1, 0.36, 1] as const;

/* ------------------------------------------------------------------ */
/* Scroll root: the marketing page scrolls inside one fixed container, */
/* so every scroll-linked effect reads from this context.              */
/* ------------------------------------------------------------------ */

type RootContextValue = {
  rootRef: RefObject<HTMLDivElement | null>;
  scrollY: MotionValue<number>;
};

export const ScrollRootContext = createContext<RootContextValue | null>(null);

export function useScrollRoot(): RootContextValue {
  const ctx = useContext(ScrollRootContext);
  if (!ctx) throw new Error("useScrollRoot must be used inside <MarketingRoot>");
  return ctx;
}

type ScrollOffset = NonNullable<Parameters<typeof useScroll>[0]>["offset"];

/** 0 to 1 progress of `target` moving through the viewport. */
export function useElementScroll(
  target: RefObject<HTMLElement | null>,
  offset: ScrollOffset,
): MotionValue<number> {
  const { scrollYProgress } = useScroll({
    target: target as RefObject<HTMLElement>,
    offset,
  });
  return scrollYProgress;
}

/* ------------------------------------------------------------------ */
/* Links and buttons                                                   */
/* ------------------------------------------------------------------ */

type SmartLinkProps = {
  href: string;
  children: ReactNode;
  className?: string;
  onClick?: () => void;
  "aria-label"?: string;
};

export function SmartLink({ href, children, ...rest }: SmartLinkProps) {
  if (href.startsWith("#") || /^https?:\/\//.test(href)) {
    return (
      <a href={href} {...rest}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} {...rest}>
      {children}
    </Link>
  );
}

export function Button({
  href,
  children,
  variant = "primary",
  tone = "dark",
  className = "",
}: {
  href: string;
  children: ReactNode;
  variant?: "primary" | "secondary";
  tone?: "dark" | "light";
  className?: string;
}) {
  const base =
    "inline-flex min-h-[52px] items-center justify-center px-8 py-4 text-[0.8125rem] font-semibold tracking-[0.04em] transition-colors duration-300";
  const styles =
    variant === "primary"
      ? tone === "dark"
        ? "bg-[var(--orange)] text-[var(--ink)] hover:bg-[var(--ivory)]"
        : "bg-[var(--orange)] text-[var(--ink)] hover:bg-[var(--ink)] hover:text-[var(--ivory)]"
      : tone === "dark"
        ? "border border-[var(--stone)] text-[var(--ivory)] hover:bg-[var(--ivory)] hover:text-[var(--ink)]"
        : "border border-[var(--ink)] text-[var(--ink)] hover:bg-[var(--ink)] hover:text-[var(--ivory)]";
  return (
    <SmartLink href={href} className={`${base} ${styles} ${className}`}>
      {children}
    </SmartLink>
  );
}

/* ------------------------------------------------------------------ */
/* Small typographic helpers                                           */
/* ------------------------------------------------------------------ */

export function Label({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      className={`flex items-center text-[0.75rem] font-semibold uppercase tracking-[0.22em] ${className}`}
    >
      <span
        aria-hidden="true"
        className="mr-3 inline-block h-[7px] w-[7px] bg-[var(--orange)]"
      />
      {children}
    </p>
  );
}

export function Shell({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`mx-auto w-full max-w-[1600px] px-6 md:px-10 ${className}`}>
      {children}
    </div>
  );
}

/** Words rise out of a mask, one after another. */
export function WordsIn({
  text,
  className = "",
  delay = 0,
  stagger = 0.05,
  immediate = false,
}: {
  text: string;
  className?: string;
  delay?: number;
  stagger?: number;
  immediate?: boolean;
}) {
  const reduced = useReducedMotion();
  if (reduced) return <span className={className}>{text}</span>;
  const words = text.split(" ");
  const trigger = immediate
    ? { animate: "show" }
    : { whileInView: "show", viewport: { once: true, amount: 0.6 } };
  return (
    <span className={className}>
      {words.map((word, i) => (
        <span key={`${word}-${i}`}>
          <span className="inline-block overflow-hidden pb-[0.14em] align-bottom -mb-[0.14em]">
            <motion.span
              className="inline-block"
              initial="hidden"
              variants={{
                hidden: { y: "115%" },
                show: {
                  y: "0%",
                  transition: { duration: 1, ease: EASE, delay: delay + i * stagger },
                },
              }}
              {...trigger}
            >
              {word}
            </motion.span>
          </span>
          {i < words.length - 1 ? " " : ""}
        </span>
      ))}
    </span>
  );
}

function ScrollWord({
  word,
  index,
  total,
  progress,
  reduced,
}: {
  word: string;
  index: number;
  total: number;
  progress: MotionValue<number>;
  reduced: boolean;
}) {
  const start = (index / total) * 0.85;
  const opacity = useTransform(progress, [start, start + 0.15], [0.16, 1]);
  return (
    <>
      <motion.span style={{ opacity: reduced ? 1 : opacity }} className="inline-block">
        {word}
      </motion.span>{" "}
    </>
  );
}

/** Headline whose words light up as the reader scrolls through it. */
export function ScrollWords({
  text,
  className = "",
}: {
  text: string;
  className?: string;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  const reduced = !!useReducedMotion();
  const progress = useElementScroll(ref, ["start 0.85", "end 0.5"]);
  const words = text.split(" ");
  return (
    <h2 ref={ref} className={className}>
      {words.map((w, i) => (
        <ScrollWord
          key={`${w}-${i}`}
          word={w}
          index={i}
          total={words.length}
          progress={progress}
          reduced={reduced}
        />
      ))}
    </h2>
  );
}

/** Gentle fade and rise for supporting copy. */
export function Rise({
  children,
  className = "",
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const reduced = useReducedMotion();
  if (reduced) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.25 }}
      transition={{ duration: 0.9, ease: EASE, delay }}
    >
      {children}
    </motion.div>
  );
}

/** A hairline that draws itself from the left. */
export function DrawRule({
  className = "",
  delay = 0,
}: {
  className?: string;
  delay?: number;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      aria-hidden="true"
      className={`h-px origin-left ${className}`}
      initial={{ scaleX: reduced ? 1 : 0 }}
      whileInView={{ scaleX: 1 }}
      viewport={{ once: true, amount: 1 }}
      transition={{ duration: 1.1, ease: EASE, delay }}
    />
  );
}

/** SVG stroke that draws itself. Pass any motion SVG element via `as`. */
export function useDraw() {
  const reduced = useReducedMotion();
  return (delay = 0, duration = 1.4) => ({
    initial: { pathLength: reduced ? 1 : 0 },
    whileInView: { pathLength: 1 },
    viewport: { once: true, amount: 0.4 },
    transition: { duration: reduced ? 0 : duration, ease: EASE, delay },
  });
}
