import type { ReactNode } from "react";

export type StatusVariant =
  | "ok"
  | "teal"
  | "warning"
  | "critical"
  | "navy"
  | "neutral"
  | "orange"
  | "black";

const VARIANT_CLASSES: Record<StatusVariant, string> = {
  ok: "border-[#141414]/20 bg-[#F6F6F6] text-[#141414]",
  teal: "border-[#E7E7E7] bg-[#F6F6F6] text-[#141414]",
  warning: "border-[#EF6131]/35 bg-[#EF6131]/10 text-[#EF6131]",
  critical: "border-[#EF6131] bg-[#EF6131] text-white",
  navy: "border-[#141414] bg-[#141414] text-white",
  black: "border-[#141414] bg-[#141414] text-white",
  orange: "border-[#EF6131]/35 bg-[#EF6131]/10 text-[#EF6131]",
  neutral: "border-[#E7E7E7] bg-[#F6F6F6] text-[#7A7A7A]",
};

const DOT_CLASSES: Record<StatusVariant, string> = {
  ok: "bg-[#141414]",
  teal: "bg-[#EF6131]",
  warning: "bg-[#EF6131]",
  critical: "bg-white",
  navy: "bg-[#EF6131]",
  black: "bg-[#EF6131]",
  orange: "bg-[#EF6131]",
  neutral: "bg-[#7A7A7A]",
};

interface StatusBadgeProps {
  variant?: StatusVariant;
  label: ReactNode;
  showDot?: boolean;
  className?: string;
}

export function StatusBadge({
  variant = "neutral",
  label,
  showDot = false,
  className = "",
}: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium leading-5 ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {showDot ? (
        <span
          aria-hidden="true"
          className={`h-1.5 w-1.5 rounded-full ${DOT_CLASSES[variant]}`}
        />
      ) : null}
      <span>{label}</span>
    </span>
  );
}
