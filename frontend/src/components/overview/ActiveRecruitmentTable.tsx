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
      className="rounded-[18px] border border-[#E7E7E7] bg-[#FFFFFF] p-5 shadow-[0_10px_28px_-10px_rgba(20,20,20,0.08)] transition-all duration-200"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            id="active-recruitment-heading"
            className="font-sans text-lg font-normal text-[#141414]"
          >
            Active Recruitment
          </h2>
          <p className="mt-0.5 text-xs text-[#7A7A7A]">
            Open requisitions, assigned hiring leads, candidate volume, and current workflow stage
          </p>
        </div>
        <Link
          href="/role-integrity"
          className="inline-flex items-center gap-1.5 rounded-md border border-[#E7E7E7] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#141414] transition-colors hover:border-[#141414] hover:bg-[#F6F6F6]"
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
              <tr className="border-b border-[#E7E7E7] bg-[#F6F6F6] text-[11px] font-semibold tracking-wide text-[#7A7A7A] uppercase">
                <th className="px-3 py-2.5">Position</th>
                <th className="px-3 py-2.5">Department</th>
                <th className="px-3 py-2.5">Hiring Manager</th>
                <th className="px-3 py-2.5 text-right">Openings</th>
                <th className="px-3 py-2.5 text-right">Candidates</th>
                <th className="px-3 py-2.5">Stage</th>
                <th className="px-3 py-2.5">Priority</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E7E7]">
              {items.map((row) => (
                <tr
                  key={row.role_id}
                  className="transition-colors hover:bg-[#F6F6F6]"
                >
                  <td className="px-3 py-3">
                    <Link
                      href="/role-integrity"
                      className="font-medium text-[#141414] hover:text-[#141414] hover:underline"
                    >
                      {row.position}
                    </Link>
                    <div className="text-xs text-[#7A7A7A]">{row.seniority}</div>
                  </td>
                  <td className="px-3 py-3 text-xs text-[#141414]">
                    {row.department}
                  </td>
                  <td className="px-3 py-3 text-xs text-[#7A7A7A]">
                    {row.hiring_manager}
                  </td>
                  <td className="px-3 py-3 text-right font-medium text-[#141414]">
                    {row.openings}
                  </td>
                  <td className="px-3 py-3 text-right font-medium text-[#141414]">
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
