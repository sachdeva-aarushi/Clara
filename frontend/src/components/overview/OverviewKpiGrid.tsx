"use client";

import Link from "next/link";
import type { ComponentType, SVGProps } from "react";
import {
  AlertTriangleIcon,
  BriefcaseIcon,
  CalendarIcon,
  CheckCircleIcon,
  FileCheckIcon,
  UsersIcon,
} from "@/components/shared/icons";
import type { OverviewKPIs } from "@/types/api";

interface OverviewKpiGridProps {
  kpis: OverviewKPIs;
  totalFunnelRecords: number;
}

interface KpiCardItem {
  label: string;
  value: number;
  detail: string;
  href: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  accentClass: string;
}

export function OverviewKpiGrid({
  kpis,
  totalFunnelRecords,
}: OverviewKpiGridProps) {
  const cards: KpiCardItem[] = [
    {
      label: "Active Requisitions",
      value: kpis.active_requisitions,
      detail: "Roles in active hiring review",
      href: "/role-integrity",
      icon: BriefcaseIcon,
      accentClass: "text-[#183B63] bg-[#F8FAFC] border-[#CBD5E1]",
    },
    {
      label: "Open Positions",
      value: kpis.open_positions,
      detail: "Approved headcount slots",
      href: "/role-integrity",
      icon: FileCheckIcon,
      accentClass: "text-[#183B63] bg-[#F8FAFC] border-[#CBD5E1]",
    },
    {
      label: "Total Candidates",
      value: kpis.total_candidates,
      detail: `${totalFunnelRecords} aggregate funnel records`,
      href: "/evaluation-integrity",
      icon: UsersIcon,
      accentClass: "text-[#0F766E] bg-[#F0FDFA] border-[#99F6E4]",
    },
    {
      label: "Scheduled Interviews",
      value: kpis.scheduled_interviews,
      detail: "Awaiting transcript or review",
      href: "/evaluation-integrity",
      icon: CalendarIcon,
      accentClass: "text-[#183B63] bg-[#F8FAFC] border-[#CBD5E1]",
    },
    {
      label: "Completed Interviews",
      value: kpis.completed_interviews,
      detail: "Verified or evidence-analyzed",
      href: "/evaluation-integrity",
      icon: CheckCircleIcon,
      accentClass: "text-[#059669] bg-[#ECFDF5] border-[#A7F3D0]",
    },
    {
      label: "Open Integrity Findings",
      value: kpis.open_integrity_findings,
      detail:
        kpis.open_integrity_findings > 0
          ? "Pending human review"
          : "All flagged items resolved",
      href: "/decision-records",
      icon: AlertTriangleIcon,
      accentClass:
        kpis.open_integrity_findings > 0
          ? "text-[#B45309] bg-[#FFFBEB] border-[#FDE68A]"
          : "text-[#059669] bg-[#ECFDF5] border-[#A7F3D0]",
    },
  ];

  return (
    <section aria-label="Hiring operations key metrics">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              href={card.href}
              className="group rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-4 shadow-xs transition-colors hover:border-[#183B63]"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-medium text-[#526987]">
                  {card.label}
                </span>
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded border ${card.accentClass}`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </span>
              </div>
              <p className="mt-2 font-serif text-2xl font-normal tracking-tight text-[#0F172A]">
                {card.value}
              </p>
              <p className="mt-1 truncate text-[11px] text-[#526987] group-hover:text-[#183B63]">
                {card.detail}
              </p>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
