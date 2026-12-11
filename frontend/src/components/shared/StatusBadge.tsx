import type { ReactNode } from "react";

export type StatusVariant =
  | "ok"
  | "teal"
  | "warning"
  | "critical"
  | "navy"
  | "neutral";

const VARIANT_CLASSES: Record<StatusVariant, string> = {
  ok: "border-[#059669]/30 bg-[#059669]/10 text-[#059669]",
  teal: "border-[#0F766E]/30 bg-[#0F766E]/10 text-[#0F766E]",
  warning: "border-[#B45309]/30 bg-[#B45309]/10 text-[#B45309]",
  critical: "border-[#BE123C]/30 bg-[#BE123C]/10 text-[#BE123C]",
  navy: "border-[#183B63]/25 bg-[#183B63]/8 text-[#183B63]",
  neutral: "border-[#CBD5E1] bg-[#F8FAFC] text-[#526987]",
};

const DOT_CLASSES: Record<StatusVariant, string> = {
  ok: "bg-[#059669]",
  teal: "bg-[#0F766E]",
  warning: "bg-[#B45309]",
  critical: "bg-[#BE123C]",
  navy: "bg-[#183B63]",
  neutral: "bg-[#526987]",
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
      className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-xs font-medium leading-5 ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {showDot ? (
        <span
          aria-hidden="true"
          className={`h-1.5 w-1.5 rounded-sm ${DOT_CLASSES[variant]}`}
        />
      ) : null}
      <span>{label}</span>
    </span>
  );
}
