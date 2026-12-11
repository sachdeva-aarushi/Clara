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
  badgeVariant = "navy",
  title,
  description,
  details,
  actions,
}: EmptyStateProps) {
  return (
    <section className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-6 shadow-xs">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        {icon ? (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[#CBD5E1] bg-[#F8FAFC] text-[#183B63]">
            {icon}
          </div>
        ) : null}
        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-serif text-lg font-normal text-[#0F172A]">
              {title}
            </h2>
            {badgeLabel ? (
              <StatusBadge variant={badgeVariant} label={badgeLabel} />
            ) : null}
          </div>
          <p className="max-w-3xl text-sm leading-6 text-[#526987]">
            {description}
          </p>
          {details && details.length > 0 ? (
            <ul className="space-y-1.5 rounded-md border border-[#CBD5E1] bg-[#F8FAFC] p-4 text-sm text-[#0F172A]">
              {details.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <span
                    aria-hidden="true"
                    className="mt-2 h-1.5 w-1.5 shrink-0 rounded-sm bg-[#183B63]"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {actions && actions.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              {actions.map((action) =>
                action.variant === "primary" ? (
                  <Link
                    key={action.href + action.label}
                    href={action.href}
                    className="inline-flex items-center rounded-md border border-[#183B63] bg-[#183B63] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#152F4D]"
                  >
                    {action.label}
                  </Link>
                ) : (
                  <Link
                    key={action.href + action.label}
                    href={action.href}
                    className="inline-flex items-center rounded-md border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 py-2 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC]"
                  >
                    {action.label}
                  </Link>
                )
              )}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
