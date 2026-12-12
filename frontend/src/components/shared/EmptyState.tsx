import Link from "next/link";
import type { ReactNode } from "react";
import { StatusBadge, type StatusVariant } from "@/components/shared/StatusBadge";

interface EmptyStateAction {
  label: string;
  href: string;
  variant?: "primary" | "secondary";
}

interface EmptyStateProps {
  icon?: ReactNode;
  badgeLabel?: string;
  badgeVariant?: StatusVariant;
  title: string;
  description: string;
  details?: ReadonlyArray<string>;
  actions?: ReadonlyArray<EmptyStateAction>;
}

export function EmptyState({
  icon,
  badgeLabel,
  badgeVariant = "black",
  title,
  description,
  details,
  actions,
}: EmptyStateProps) {
  return (
    <section className="rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-6 shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08)]">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        {icon ? (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[#E7E7E7] bg-[#F6F6F6] text-[#141414]">
            {icon}
          </div>
        ) : null}
        <div className="min-w-0 flex-1 space-y-2">
          {badgeLabel ? (
            <div>
              <StatusBadge variant={badgeVariant} label={badgeLabel} />
            </div>
          ) : null}
          <h2 className="text-lg font-semibold text-[#141414]">{title}</h2>
          <p className="max-w-2xl text-sm leading-6 text-[#7A7A7A]">
            {description}
          </p>

          {details && details.length > 0 ? (
            <ul className="mt-3 space-y-1.5 border-t border-[#E7E7E7] pt-3 text-xs text-[#7A7A7A]">
              {details.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <span
                    aria-hidden="true"
                    className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#EF6131]"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          ) : null}

          {actions && actions.length > 0 ? (
            <div className="flex flex-wrap gap-2 pt-2">
              {actions.map((action) => (
                <Link
                  key={action.href}
                  href={action.href}
                  className={
                    action.variant === "primary"
                      ? "inline-flex items-center rounded-full bg-[#141414] px-4 py-2 text-xs font-medium text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#EF6131]"
                      : "inline-flex items-center rounded-full border border-[#E7E7E7] bg-[#FFFFFF] px-4 py-2 text-xs font-medium text-[#141414] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#141414]"
                  }
                >
                  {action.label}
                </Link>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
