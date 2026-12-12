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
  variant: "black" | "orange" | "white";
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
      variant: "black",
    },
    {
      label: "Open Positions",
      value: kpis.open_positions,
      detail: "Approved headcount slots",
      href: "/role-integrity",
      icon: FileCheckIcon,
      variant: "white",
    },
    {
      label: "Total Candidates",
      value: kpis.total_candidates,
      detail: `${totalFunnelRecords} aggregate funnel records`,
      href: "/evaluation-integrity",
      icon: UsersIcon,
      variant: "white",
    },
    {
      label: "Scheduled Interviews",
      value: kpis.scheduled_interviews,
      detail: "Awaiting transcript or review",
      href: "/evaluation-integrity",
      icon: CalendarIcon,
      variant: "white",
    },
    {
      label: "Completed Interviews",
      value: kpis.completed_interviews,
      detail: "Verified or evidence-analyzed",
      href: "/evaluation-integrity",
      icon: CheckCircleIcon,
      variant: "white",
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
      variant: kpis.open_integrity_findings > 0 ? "orange" : "white",
    },
  ];

  return (
    <section aria-label="Hiring operations key metrics">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {cards.map((card) => {
          const Icon = card.icon;
          const isBlack = card.variant === "black";
          const isOrange = card.variant === "orange";

          return (
            <Link
              key={card.label}
              href={card.href}
              className={`group rounded-[18px] border p-4 transition-all duration-200 hover:-translate-y-0.5 ${
                isBlack
                  ? "border-[#141414] bg-[#141414] text-white shadow-[0_14px_32px_-10px_rgba(20,20,20,0.3)]"
                  : isOrange
                    ? "border-[#EF6131] bg-[#EF6131] text-white shadow-[0_14px_32px_-10px_rgba(239,97,49,0.35)]"
                    : "border-[#E7E7E7] bg-[#FFFFFF] text-[#141414] shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08)] hover:border-[#141414] hover:shadow-[0_14px_32px_-10px_rgba(20,20,20,0.12)]"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span
                  className={`text-[11px] font-semibold tracking-wide uppercase ${
                    isBlack
                      ? "text-[#A3A3A3]"
                      : isOrange
                        ? "text-white/85"
                        : "text-[#7A7A7A]"
                  }`}
                >
                  {card.label}
                </span>
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border ${
                    isBlack
                      ? "border-white/15 bg-white/10 text-[#EF6131]"
                      : isOrange
                        ? "border-white/25 bg-white/15 text-white"
                        : "border-[#E7E7E7] bg-[#F6F6F6] text-[#141414]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </span>
              </div>
              <p className="mt-3 text-3xl font-semibold tracking-tight">
                {card.value}
              </p>
              <p
                className={`mt-1.5 truncate text-[11px] ${
                  isBlack
                    ? "text-[#D4D4D4]"
                    : isOrange
                      ? "text-white/90"
                      : "text-[#7A7A7A] group-hover:text-[#141414]"
                }`}
              >
                {card.detail}
              </p>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
