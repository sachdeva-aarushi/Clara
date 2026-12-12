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
  stageVariant = "black",
  actions,
}: PageHeaderProps) {
  return (
    <header className="flex flex-col gap-3 border-b border-[#E7E7E7] pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-1.5">
        {stageLabel ? (
          <div>
            <StatusBadge variant={stageVariant} label={stageLabel} />
          </div>
        ) : null}
        <h1 className="text-2xl font-semibold tracking-tight text-[#141414] sm:text-3xl">
          {title}
        </h1>
        <p className="max-w-3xl text-sm leading-6 text-[#7A7A7A]">{subtitle}</p>
      </div>
      {actions ? <div className="shrink-0">{actions}</div> : null}
    </header>
  );
}
