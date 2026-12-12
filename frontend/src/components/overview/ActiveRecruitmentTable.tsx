"use client";

import Link from "next/link";
import { EmptyState, StatusBadge } from "@/components/shared";
import { ArrowRightIcon } from "@/components/shared/icons";
import type { ActiveRequisitionItem } from "@/types/api";

interface ActiveRecruitmentTableProps {
  items: ActiveRequisitionItem[];
}

function getPriorityVariant(priority: ActiveRequisitionItem["priority"]) {
  if (priority === "High") return "critical" as const;
  if (priority === "Medium") return "warning" as const;
  return "neutral" as const;
}

export function ActiveRecruitmentTable({ items }: ActiveRecruitmentTableProps) {
  return (
    <section
      aria-labelledby="active-recruitment-heading"
      className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] p-5 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            id="active-recruitment-heading"
            className="font-serif text-lg font-normal text-[#0F172A]"
          >
            Active Recruitment
          </h2>
          <p className="mt-0.5 text-xs text-[#526987]">
            Open requisitions, assigned hiring leads, candidate volume, and current workflow stage
          </p>
        </div>
        <Link
          href="/role-integrity"
          className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#183B63] transition-colors hover:border-[#183B63] hover:bg-[#F8FAFC]"
        >
          <span>Manage Requisitions</span>
          <ArrowRightIcon className="h-3.5 w-3.5" />
        </Link>
      </div>

      {items.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            title="No matching active requisitions"
            description="Adjust your department or search filter, or audit a new job description in Role Integrity to open a requisition."
            actions={[
              {
                label: "Open Role Integrity",
                href: "/role-integrity",
                variant: "primary",
              },
            ]}
          />
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#CBD5E1] bg-[#F8FAFC] text-[11px] font-semibold tracking-wide text-[#526987] uppercase">
                <th className="px-3 py-2.5">Position</th>
                <th className="px-3 py-2.5">Department</th>
                <th className="px-3 py-2.5">Hiring Manager</th>
                <th className="px-3 py-2.5 text-right">Openings</th>
                <th className="px-3 py-2.5 text-right">Candidates</th>
                <th className="px-3 py-2.5">Stage</th>
                <th className="px-3 py-2.5">Priority</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {items.map((row) => (
                <tr
                  key={row.role_id}
                  className="transition-colors hover:bg-[#F8FAFC]"
                >
                  <td className="px-3 py-3">
                    <Link
                      href="/role-integrity"
                      className="font-medium text-[#0F172A] hover:text-[#183B63] hover:underline"
                    >
                      {row.position}
                    </Link>
                    <div className="text-xs text-[#526987]">{row.seniority}</div>
                  </td>
                  <td className="px-3 py-3 text-xs text-[#0F172A]">
                    {row.department}
                  </td>
                  <td className="px-3 py-3 text-xs text-[#526987]">
                    {row.hiring_manager}
                  </td>
                  <td className="px-3 py-3 text-right font-medium text-[#0F172A]">
                    {row.openings}
                  </td>
                  <td className="px-3 py-3 text-right font-medium text-[#0F172A]">
                    {row.candidates_count}
                  </td>
                  <td className="px-3 py-3">
                    <StatusBadge variant="navy" label={row.stage} />
                  </td>
                  <td className="px-3 py-3">
                    <StatusBadge
                      variant={getPriorityVariant(row.priority)}
                      label={row.priority}
                      showDot
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
