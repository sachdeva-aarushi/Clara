import type { ReactNode } from "react";
import { StatusBadge, type StatusVariant } from "@/components/shared/StatusBadge";

interface PageHeaderProps {
  title: string;
  subtitle: string;
  stageLabel?: string;
  stageVariant?: StatusVariant;
  actions?: ReactNode;
}

export function PageHeader({
  title,
  subtitle,
  stageLabel,
  stageVariant = "navy",
  actions,
}: PageHeaderProps) {
  return (
    <header className="flex flex-col gap-3 border-b border-[#CBD5E1] pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-1.5">
        {stageLabel ? (
          <div>
            <StatusBadge variant={stageVariant} label={stageLabel} />
          </div>
        ) : null}
        <h1 className="font-serif text-2xl font-normal tracking-tight text-[#0F172A] sm:text-3xl">
          {title}
        </h1>
        <p className="max-w-3xl text-sm leading-6 text-[#526987]">{subtitle}</p>
      </div>
      {actions ? <div className="shrink-0">{actions}</div> : null}
    </header>
  );
}
